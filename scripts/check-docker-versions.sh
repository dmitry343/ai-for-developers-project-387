#!/usr/bin/env bash
# The Dockerfile's version ARGs must equal the pins in mise.toml: node in [tools], php and composer in [vars].
# FRANKENPHP_VERSION has no counterpart in mise.toml and is not compared.
set -euo pipefail

cd "$(dirname "$0")/.."

dockerfile_arg() {
	sed -nE "s/^ARG $1=(.+)$/\1/p" Dockerfile | head -n 1
}

status=0
compare() {
	local name="$1" arg="$2" pinned="$3" found
	found="$(dockerfile_arg "$arg")"
	if [ "$found" != "$pinned" ]; then
		echo "Dockerfile ARG $arg=${found:-<missing>} differs from $name $pinned in mise.toml"
		status=1
	fi
}

compare node NODE_VERSION "$(mise config get -f mise.toml tools.node)"
compare php PHP_VERSION "$(mise config get -f mise.toml vars.php)"
compare composer COMPOSER_VERSION "$(mise config get -f mise.toml vars.composer)"

if [ "$status" = 0 ]; then echo "Dockerfile versions match mise.toml"; fi
exit "$status"
