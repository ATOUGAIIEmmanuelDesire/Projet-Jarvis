# syntax=docker/dockerfile:1
# Image du web : fichiers statiques de la PWA servis par Caddy, qui relaie /api et /health vers l'API.
FROM node:26-alpine AS build
# Node 25 et suivants ne livrent plus corepack : on l'installe avant de l'activer.
RUN npm install --global corepack@latest && corepack enable
WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @jarvis/web...
COPY apps/web apps/web
COPY packages/shared packages/shared
RUN pnpm --filter @jarvis/web build

# Caddy 2.11.9 embarque compress 1.20.1 (CVE-2026-116591).
# Reconstruire le binaire avec la version corrigée en attendant une image officielle à jour.
FROM golang:1.27-alpine AS caddy-build
RUN apk add --no-cache git \
    && git clone --depth 1 --branch v2.11.9 https://github.com/caddyserver/caddy.git /src
WORKDIR /src
RUN go mod edit -require=github.com/klauspost/compress@v1.20.2 \
    && go mod tidy \
    && CGO_ENABLED=0 go build -trimpath -o /usr/bin/caddy ./cmd/caddy

FROM caddy:2.11.9-alpine
COPY --from=caddy-build /usr/bin/caddy /usr/bin/caddy
# Caddy tourne sans être root : il garde seulement le droit d'écouter sur les ports 80 et 443.
# Les correctifs Alpine publiés après l'image de base (busybox, openssl…) sont appliqués à la construction.
RUN apk upgrade --no-cache \
    && apk add --no-cache libcap \
    && setcap cap_net_bind_service=+ep /usr/bin/caddy \
    && addgroup -S app && adduser -S -G app app \
    && mkdir -p /data /config && chown -R app:app /data /config
COPY infra/docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv
USER app
EXPOSE 80 443
