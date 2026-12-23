#!/bin/sh
# Démarrage sur Railway : migrations, compte initial, puis API, tâches planifiées et Caddy.
set -e

node dist/migrate.js
# Ne crée le compte administrateur que sur une base sans utilisateur.
if [ -n "$ADMIN_PASSWORD" ]; then
  node dist/initialiser.js
fi

PORT=3000 node dist/server.js &
node dist/worker.js &
DOMAIN=":${PORT:-8080}" caddy run --config /etc/caddy/Caddyfile --adapter caddyfile &

# Si un des trois processus s'arrête, le conteneur s'arrête et Railway le relance.
wait -n
exit 1
