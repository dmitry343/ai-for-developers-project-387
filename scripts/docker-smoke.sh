#!/usr/bin/env bash
# Smoke test of the Docker image (docs/adr/0004-spa-frontend-single-frankenphp-process.md): builds it and
# starts it the way Hexlet does, with PORT only, and in a sandbox like Render's: no-new-privileges and
# without NET_BIND_SERVICE, so a file capability left on frankenphp fails the start. Three starts:
#   1. with a fresh volume on /data: routing of the SPA and the API, two demo meeting types, then one more
#      meeting type created through the API;
#   2. again with the same volume: the demo meeting types and the created one, /data/app-key unchanged;
#   3. without a volume: a clean database with two demo meeting types only.
# Not part of `mise run check`: it needs Docker. Run by `mise run docker:smoke` and the CI job `docker`.
#
# Environment: IMAGE (default calendar-calls:smoke), SMOKE_PORT (host port, default 8180),
# SKIP_BUILD=1 to test an image that is already built.
set -euo pipefail

image="${IMAGE:-calendar-calls:smoke}"
port="${SMOKE_PORT:-8180}"
base="http://127.0.0.1:$port"
run_id="calendar-smoke-$$"
volume="$run_id-data"
container=""
body="$(mktemp)"
headers="$(mktemp)"

cleanup() {
	if [ -n "$container" ]; then docker rm -f "$container" >/dev/null 2>&1 || true; fi
	docker volume rm -f "$volume" >/dev/null 2>&1 || true
	rm -f "$body" "$headers"
}
trap cleanup EXIT

fail() {
	echo "FAIL: $*" >&2
	if [ -n "$container" ]; then
		echo "--- container logs ---" >&2
		docker logs "$container" >&2 || true
	fi
	exit 1
}

# start <name> [docker run options...]: runs the image with PORT only, in the restricted sandbox,
# and waits until GET / answers.
start() {
	local name="$1"
	shift
	container="$run_id-$name"
	docker run -d --name "$container" -e PORT=8080 -p "127.0.0.1:$port:8080" \
		--security-opt no-new-privileges --cap-drop NET_BIND_SERVICE "$@" "$image" >/dev/null
	for _ in $(seq 1 60); do
		if curl -fsS -o /dev/null "$base/" 2>/dev/null; then return 0; fi
		if [ "$(docker inspect -f '{{.State.Running}}' "$container")" != "true" ]; then
			fail "$name: the container exited"
		fi
		sleep 1
	done
	fail "$name: no answer on $base/ within 60 s"
}

stop() {
	docker rm -f "$container" >/dev/null
	container=""
}

# request <method> <path> [json]: sets $status; the body is in $body, the headers in $headers.
request() {
	if [ $# -ge 3 ]; then
		status="$(curl -sS -X "$1" -o "$body" -D "$headers" -w '%{http_code}' \
			-H 'Content-Type: application/json' --data "$3" "$base$2")"
	else
		status="$(curl -sS -X "$1" -o "$body" -D "$headers" -w '%{http_code}' "$base$2")"
	fi
}

header() {
	grep -i "^$1:" "$headers" | head -n 1 | cut -d: -f2- | tr -d '\r' | sed 's/^ *//'
}

expect_html() {
	request GET "$1"
	[ "$status" = 200 ] || fail "GET $1: status $status, expected 200"
	case "$(header content-type)" in
	text/html*) ;;
	*) fail "GET $1: content-type '$(header content-type)', expected text/html" ;;
	esac
	grep -qi '<!doctype html>' "$body" || fail "GET $1: the body is not the SPA's HTML"
	echo "ok   GET $1 -> 200 HTML"
}

# expect_spa_index <path>: the path gets the SPA's root index.html (the same body as GET /), no-cache.
expect_spa_index() {
	request GET /
	local index
	index="$(cat "$body")"
	request GET "$1"
	[ "$status" = 200 ] || fail "GET $1: status $status, expected 200"
	[ "$(cat "$body")" = "$index" ] || fail "GET $1: the body is not the root index.html"
	[ "$(header cache-control)" = no-cache ] || fail "GET $1: Cache-Control '$(header cache-control)', expected no-cache"
	echo "ok   GET $1 -> 200 root index.html, no-cache"
}

# JSON field by a JavaScript expression over `j`, e.g. `j.code`.
json() {
	node -e 'const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(eval(process.argv[2]))' "$body" "$1"
}

# expect_meeting_types <ids>: the catalog lists exactly these ids, comma-separated, in this order.
expect_meeting_types() {
	request GET /api/meeting-types
	[ "$status" = 200 ] || fail "GET /api/meeting-types: status $status"
	local ids
	ids="$(json 'j.items.map((t) => t.id).join(",")')"
	[ "$ids" = "$1" ] || fail "GET /api/meeting-types: ids '$ids', expected exactly $1"
	echo "ok   GET /api/meeting-types -> exactly $1"
}

created_type=smoke-persisted

app_key() {
	docker exec "$container" cat /data/app-key
}

if [ "${SKIP_BUILD:-}" != 1 ]; then
	echo "Building $image"
	docker build -t "$image" "$(dirname "$0")/.."
fi

echo "== 1. First start with a fresh volume"
docker volume create "$volume" >/dev/null
start first -v "$volume:/data"
expect_html /
expect_html /book
expect_html /book/intro
expect_html /owner/meetings
# A directory of the build is not a file: it gets the root index.html, as in frontend/scripts/e2e-server.mjs,
# also /owner/, which has an index.html of its own in the build.
expect_spa_index /_nuxt/
expect_spa_index /owner/
expect_spa_index /_nuxt/no-such-file.js

request GET /api/no-such-route
[ "$status" = 404 ] || fail "GET /api/no-such-route: status $status, expected 404"
[ "$(json j.code)" = not_found ] || fail "GET /api/no-such-route: code '$(json j.code)', expected not_found"
echo "ok   GET /api/no-such-route -> 404 not_found"

request DELETE /api/meeting-types
[ "$status" = 405 ] || fail "DELETE /api/meeting-types: status $status, expected 405"
allow="$(header allow)"
case ",${allow// /}," in
*,GET,*) ;;
*) fail "DELETE /api/meeting-types: Allow '$allow' has no GET" ;;
esac
echo "ok   DELETE /api/meeting-types -> 405, Allow: $allow"

request GET /api/health
[ "$status" = 200 ] || fail "GET /api/health: status $status, expected 200"
echo "ok   GET /api/health -> 200"

request GET /api/meetings
[ "$status" = 200 ] || fail "GET /api/meetings: status $status, expected 200"
echo "ok   GET /api/meetings -> 200"

expect_meeting_types intro,consultation
request POST /api/meeting-types "{\"id\":\"$created_type\",\"name\":\"Проверка тома\",\"durationMinutes\":45}"
[ "$status" = 201 ] || fail "POST /api/meeting-types: status $status, expected 201: $(cat "$body")"
echo "ok   POST /api/meeting-types -> 201 $created_type"
expect_meeting_types "intro,consultation,$created_type"
key="$(app_key)"
[ -n "$key" ] || fail "/data/app-key is empty"
echo "ok   /data/app-key generated"
stop

echo "== 2. Restart with the same volume"
start second -v "$volume:/data"
expect_meeting_types "intro,consultation,$created_type"
request GET "/api/meeting-types/$created_type"
[ "$(json j.name)" = "Проверка тома" ] || fail "GET /api/meeting-types/$created_type: name '$(json j.name)'"
echo "ok   the created meeting type survived the restart"
[ "$(app_key)" = "$key" ] || fail "/data/app-key changed between starts"
echo "ok   /data/app-key unchanged"
stop

echo "== 3. Start without a volume"
start fresh
expect_meeting_types intro,consultation
stop

echo "Docker smoke test passed"
