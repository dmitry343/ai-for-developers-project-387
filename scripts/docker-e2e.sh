#!/usr/bin/env bash
# The Playwright suite against a fresh container of the Docker image, without a volume
# (docs/adr/0005-e2e-local-stack-in-check-docker-in-ci.md). Playwright starts no servers of its own:
# E2E_BASE_URL points it at the container. Run by `mise run test:e2e:docker` and the CI job `docker`.
#
# Environment: IMAGE (default calendar-calls:e2e), E2E_DOCKER_PORT (host port, default 3200),
# SKIP_BUILD=1 to test an image that is already built. Extra arguments go to `playwright test`.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image="${IMAGE:-calendar-calls:e2e}"
port="${E2E_DOCKER_PORT:-3200}"
base="http://localhost:$port"
container="calendar-e2e-$$"

cleanup() {
	docker rm -f "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if [ "${SKIP_BUILD:-}" != 1 ]; then
	echo "Building $image"
	docker build -t "$image" "$root"
fi

docker run -d --name "$container" -e PORT=8080 -p "127.0.0.1:$port:8080" "$image" >/dev/null
for _ in $(seq 1 60); do
	if curl -fsS -o /dev/null "$base/up" 2>/dev/null; then break; fi
	if [ "$(docker inspect -f '{{.State.Running}}' "$container")" != "true" ]; then
		docker logs "$container" >&2
		echo "FAIL: the container exited" >&2
		exit 1
	fi
	sleep 1
done
curl -fsS -o /dev/null "$base/up" || {
	docker logs "$container" >&2
	echo "FAIL: no answer on $base/up within 60 s" >&2
	exit 1
}

# The same historical meeting without a topic that e2e:prepare seeds in the local e2e stack.
docker exec "$container" php artisan db:seed --class=E2eHistoricalMeetingSeeder --force --no-interaction >/dev/null

status=0
(cd "$root/frontend" && E2E_BASE_URL="$base" npx playwright test "$@") || status=$?
if [ "$status" != 0 ]; then
	echo "--- container logs ---" >&2
	docker logs "$container" >&2 || true
fi
exit "$status"
