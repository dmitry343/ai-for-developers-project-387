#!/bin/sh
# Entrypoint of the Docker image (docs/adr/0004-spa-frontend-single-frankenphp-process.md).
# On every start: APP_KEY, migrations, demo meeting types, Laravel caches; then FrankenPHP in the foreground.
set -eu

cd /app

# APP_KEY from the environment, otherwise generated once into /data/app-key and reused on later starts,
# so the container starts without secrets and a mounted volume keeps the same key.
if [ -z "${APP_KEY:-}" ]; then
	key_file=/data/app-key
	if [ ! -s "$key_file" ]; then
		(umask 077 && php -r 'echo "base64:", base64_encode(random_bytes(32)), PHP_EOL;' > "$key_file.tmp")
		mv "$key_file.tmp" "$key_file"
		echo "Generated APP_KEY into $key_file"
	fi
	APP_KEY="$(cat "$key_file")"
	export APP_KEY
fi

# The database file is created by migrate when missing.
php artisan migrate --force --no-interaction
# Inserts the demo meeting types that are missing; never duplicates or overwrites them.
php artisan db:seed --class=DemoMeetingTypesSeeder --force --no-interaction
# Config, routes, events and views cached from the environment of this start.
php artisan optimize --no-interaction

exec "$@"
