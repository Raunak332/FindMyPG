#!/bin/sh
# Runs once, when the Postgres volume is first created. POSTGRES_DB (auth)
# already exists; create the other three service databases.
set -eu
for db in users media pg; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname auth \
    -c "CREATE DATABASE \"$db\" OWNER \"$POSTGRES_USER\";"
done
