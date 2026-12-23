#!/usr/bin/env bash
# Restores a trusted .sql.gz dump into an explicitly named, empty test database.
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: RESTORE_DATABASE_URL=... RESTORE_CONFIRM_DATABASE=jarvis_restore_test_<name> $0 backup.sql.gz" >&2
  exit 2
fi

backup_file="$1"
[[ -f "$backup_file" ]] || { echo "Backup not found: $backup_file" >&2; exit 1; }
[[ "$backup_file" == *.sql.gz ]] || { echo "Expected a .sql.gz backup" >&2; exit 1; }
: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL must point to an isolated test database}"
: "${RESTORE_CONFIRM_DATABASE:?Set the exact test database name to confirm the target}"

command -v psql >/dev/null || { echo "psql is required" >&2; exit 1; }
command -v gzip >/dev/null || { echo "gzip is required" >&2; exit 1; }

target="$(psql -X -qAt "$RESTORE_DATABASE_URL" -c "SELECT current_database()")"
[[ "$target" == "$RESTORE_CONFIRM_DATABASE" ]] || {
  echo "Target database does not match RESTORE_CONFIRM_DATABASE" >&2
  exit 1
}
[[ "$target" == jarvis_restore_test_* ]] || {
  echo "Refusing restore outside a jarvis_restore_test_* database" >&2
  exit 1
}

gzip -t "$backup_file"
tables="$(psql -X -qAt "$RESTORE_DATABASE_URL" -c \
  "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')")"
[[ "$tables" == "0" ]] || {
  echo "Refusing restore: target already contains application objects" >&2
  exit 1
}

gzip -dc "$backup_file" | psql -X -v ON_ERROR_STOP=1 "$RESTORE_DATABASE_URL"
restored_tables="$(psql -X -qAt "$RESTORE_DATABASE_URL" -c \
  "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND c.relkind IN ('r', 'p')")"
[[ "$restored_tables" -gt 0 ]] || {
  echo "Restore completed without application tables" >&2
  exit 1
}

echo "Restore completed in isolated database $target ($restored_tables tables)."
