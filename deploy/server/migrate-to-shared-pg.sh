#!/usr/bin/env bash
# Operator helper: safely copy openpick (resource_site) and/or cloudtape databases
# into the shared rss-site-postgres-1 instance without stopping source containers.
# Usage (on ECS as root):
#   bash deploy/server/migrate-to-shared-pg.sh openpick
#   bash deploy/server/migrate-to-shared-pg.sh cloudtape
set -euo pipefail

TARGET_PG=${SHARED_PG_CONTAINER:-rss-site-postgres-1}
APP=${1:-}

case "$APP" in
  openpick)
    SRC_PG=openpick-postgres-1
    SRC_ENV=/opt/stacks/openpick/.env
    DB_USER=resource
    DB_NAME=resource_site
    PASS_VAR=POSTGRES_PASSWORD
    SSL_QUERY=""
    ;;
  cloudtape)
    SRC_PG=cloudtape-postgres-1
    SRC_ENV=/opt/stacks/cloudtape/.env
    DB_USER=cloudtape
    DB_NAME=cloudtape
    PASS_VAR=POSTGRES_PASSWORD
    SSL_QUERY="?sslmode=disable"
    ;;
  *)
    echo "Usage: $0 <openpick|cloudtape>" >&2
    exit 2
    ;;
esac

test -s "$SRC_ENV"
DB_PASS=$(sed -n "s/^${PASS_VAR}=//p" "$SRC_ENV" | tail -n 1 | tr -d '\r\n"'\''')
test -n "$DB_PASS" || { echo "Missing ${PASS_VAR} in ${SRC_ENV}" >&2; exit 2; }

docker inspect "$TARGET_PG" >/dev/null
docker inspect "$SRC_PG" >/dev/null

echo "[1/4] Creating role '$DB_USER' and database '$DB_NAME' in $TARGET_PG (if missing)..."
docker exec -i "$TARGET_PG" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -v db_user="$DB_USER" -v db_pass="$DB_PASS" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'db_user', :'db_pass')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'db_user')\gexec
SELECT format('ALTER ROLE %I WITH PASSWORD %L', :'db_user', :'db_pass')\gexec
SQL

DB_EXISTS=$(docker exec "$TARGET_PG" psql -U postgres -d postgres -Atc \
  "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME';")
if [[ "$DB_EXISTS" != "1" ]]; then
  docker exec "$TARGET_PG" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "CREATE DATABASE \"$DB_NAME\" OWNER \"$DB_USER\";"
fi

echo "[2/4] Ensuring common extensions (pg_trgm) in $TARGET_PG/$DB_NAME..."
docker exec "$TARGET_PG" psql -U postgres -d "$DB_NAME" -v ON_ERROR_STOP=1 \
  -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"

echo "[3/4] Streaming pg_dump from $SRC_PG -> $TARGET_PG/$DB_NAME..."
DUMP_FILE=$(mktemp "/tmp/${APP}-shared-pg-dump.XXXXXX.dump")
trap 'rm -f "$DUMP_FILE"' EXIT
docker exec "$SRC_PG" pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom --no-owner --no-acl > "$DUMP_FILE"
docker exec -i "$TARGET_PG" pg_restore -U postgres -d "$DB_NAME" --clean --if-exists --no-owner --no-acl < "$DUMP_FILE"
docker exec "$TARGET_PG" psql -U postgres -d "$DB_NAME" -v ON_ERROR_STOP=1 -c "
DO \$\$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO %I', r.tablename, '$DB_USER');
  END LOOP;
  FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequencename, '$DB_USER');
  END LOOP;
END \$\$;
GRANT ALL PRIVILEGES ON DATABASE \"$DB_NAME\" TO \"$DB_USER\";
GRANT ALL PRIVILEGES ON SCHEMA public TO \"$DB_USER\";
"

echo "[4/4] Verifying public table row counts..."
SRC_COUNTS=$(docker exec "$SRC_PG" psql -U "$DB_USER" -d "$DB_NAME" -Atc \
  "SELECT relname || '=' || n_live_tup FROM pg_stat_user_tables ORDER BY relname;")
DST_COUNTS=$(docker exec "$TARGET_PG" psql -U "$DB_USER" -d "$DB_NAME" -Atc \
  "ANALYZE; SELECT relname || '=' || n_live_tup FROM pg_stat_user_tables ORDER BY relname;")
echo "--- source ($SRC_PG) ---"
echo "$SRC_COUNTS"
echo "--- target ($TARGET_PG/$DB_NAME) ---"
echo "$DST_COUNTS"

echo ""
echo "Migration copy complete. Next step to cut over:"
echo "  1. Add SHARED_DATABASE_URL=postgres://${DB_USER}:<PASSWORD>@shared-postgres:5432/${DB_NAME}${SSL_QUERY} to ${SRC_ENV}"
echo "  2. Trigger a normal deploy (or docker compose up -d --no-deps web/api) and verify health."
echo "  3. After confirming traffic is clean, stop/remove ${SRC_PG} to reclaim RAM."
