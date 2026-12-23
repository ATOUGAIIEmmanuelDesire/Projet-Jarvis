# syntax=docker/dockerfile:1
# Image unique pour Railway : Caddy (PWA + relais /api), API et tâches planifiées dans un seul conteneur.
FROM node:26-alpine AS build
RUN npm install --global corepack@latest && corepack enable
WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
RUN pnpm install --frozen-lockfile --filter @jarvis/api... --filter @jarvis/web...
COPY apps/api apps/api
COPY apps/web apps/web
COPY packages/shared packages/shared
COPY packages/db packages/db
RUN pnpm --filter @jarvis/api build && pnpm --filter @jarvis/web build

# Même correctif que web.Dockerfile (CVE-2026-116591).
FROM golang:1.27-alpine AS caddy-build
RUN apk add --no-cache git \
    && git clone --depth 1 --branch v2.11.9 https://github.com/caddyserver/caddy.git /src
WORKDIR /src
RUN go mod edit -require=github.com/klauspost/compress@v1.20.2 \
    && go mod tidy \
    && CGO_ENABLED=0 go build -trimpath -o /usr/bin/caddy ./cmd/caddy

FROM node:26-alpine
ENV NODE_ENV=production API_UPSTREAM=127.0.0.1:3000 XDG_DATA_HOME=/tmp/caddy XDG_CONFIG_HOME=/tmp/caddy
WORKDIR /app
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn*
COPY --from=caddy-build /usr/bin/caddy /usr/bin/caddy
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/packages/db/migrations ./migrations
COPY --from=build /repo/apps/web/dist /srv
COPY infra/docker/Caddyfile /etc/caddy/Caddyfile
COPY infra/docker/railway-start.sh ./start.sh
USER node
EXPOSE 8080
CMD ["sh", "start.sh"]
