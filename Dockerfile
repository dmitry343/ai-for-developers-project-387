# One image, one process: FrankenPHP serves the SPA and the Laravel API from one origin
# (docs/adr/0004-spa-frontend-single-frankenphp-process.md). Build: `docker build -t calendar-calls .`;
# run: `docker run -e PORT=8080 -p 8080:8080 -v calendar-data:/data calendar-calls` (README, «Запуск в Docker»).
#
# Versions match mise.toml (node in [tools], php and composer in [vars]); update them together,
# `mise run check` fails when they differ (scripts/check-docker-versions.sh).
ARG NODE_VERSION=24.14.0
ARG PHP_VERSION=8.5.12
ARG COMPOSER_VERSION=2.11.3
ARG FRANKENPHP_VERSION=1.13.5

FROM composer:${COMPOSER_VERSION} AS composer

# --- SPA: `nuxt generate` emits static files into .output/public. ---
FROM node:${NODE_VERSION}-trixie-slim AS spa
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
# --ignore-scripts: postinstall (`nuxt prepare`) needs the sources, `nuxt generate` runs it anyway.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- PHP dependencies, on the same PHP as the final image. ---
FROM dunglas/frankenphp:${FRANKENPHP_VERSION}-php${PHP_VERSION}-trixie AS vendor
COPY --from=composer /usr/bin/composer /usr/bin/composer
# Composer unpacks dist archives with unzip; the PHP images have no zip extension.
# hadolint ignore=DL3008
RUN apt-get update \
	&& apt-get install -y --no-install-recommends unzip \
	&& rm -rf /var/lib/apt/lists/*
ENV COMPOSER_ALLOW_SUPERUSER=1
WORKDIR /app
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --no-progress --prefer-dist
COPY backend/ ./
# The autoloader and package discovery (post-autoload-dump) need the application sources.
RUN composer dump-autoload --no-dev --optimize --classmap-authoritative --no-interaction \
	&& composer check-platform-reqs --no-dev

# --- Final image. ---
FROM dunglas/frankenphp:${FRANKENPHP_VERSION}-php${PHP_VERSION}-trixie

ENV PORT=8080 \
	APP_ENV=production \
	APP_DEBUG=false \
	LOG_CHANNEL=stderr \
	DB_CONNECTION=sqlite \
	DB_DATABASE=/data/database.sqlite \
	# Caddy state stays out of /data, which holds only the application's data.
	XDG_CONFIG_HOME=/tmp/caddy/config \
	XDG_DATA_HOME=/tmp/caddy/data

# setcap -r: the base image gives frankenphp the file capability cap_net_bind_service (ports 80/443 without root).
# $PORT is never below 1024 here, and a sandbox without that capability (Render, no-new-privileges) refuses
# to exec such a binary: "exec: frankenphp: Operation not permitted".
RUN setcap -r /usr/local/bin/frankenphp \
	&& cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
	&& groupadd --system --gid 10001 app \
	&& useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app \
	&& rm -rf /data/caddy /config/caddy \
	&& mkdir -p /data \
	&& chown app:app /data

WORKDIR /app
# The code belongs to root; the app user writes only storage/, bootstrap/cache/ (optimize) and /data.
COPY --from=vendor /app /app
RUN chown -R app:app storage bootstrap/cache
COPY --from=spa /build/frontend/.output/public /srv/spa
COPY docker/Caddyfile /etc/frankenphp/Caddyfile
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/docker-entrypoint

# The base image checks Caddy's admin endpoint, which is off here; the project has no healthcheck.
HEALTHCHECK NONE

USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["docker-entrypoint"]
CMD ["frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile"]
