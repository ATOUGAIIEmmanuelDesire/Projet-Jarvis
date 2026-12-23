#!/usr/bin/env bash
# Sauvegarde PostgreSQL compressée. À planifier chaque nuit (cron).
# DATABASE_URL permet aussi de tester depuis l'hôte sans Docker Compose.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
backup_dir="${BACKUP_DIR:-backups}"
mkdir -p "$backup_dir"
file="$backup_dir/jarvis-$(date +%Y%m%d-%H%M%S).sql.gz"
temporary="$file.tmp"
trap 'rm -f "$temporary"' EXIT

if [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump --no-owner --no-acl "$DATABASE_URL" | gzip -c > "$temporary"
else
  docker compose -f docker-compose.prod.yml exec -T db \
    pg_dump -U "${POSTGRES_USER:-jarvis}" "${POSTGRES_DB:-jarvis}" | gzip -c > "$temporary"
fi

gzip -t "$temporary"
[[ -s "$temporary" ]] || { echo "Sauvegarde vide : $temporary" >&2; exit 1; }
mv "$temporary" "$file"
trap - EXIT
find "$backup_dir" -maxdepth 1 -type f -name 'jarvis-*.sql.gz' -print0 \
  | xargs -0 -r ls -1t \
  | tail -n +15 \
  | xargs -r rm --
echo "Sauvegarde écrite : $file"
