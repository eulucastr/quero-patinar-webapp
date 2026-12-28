#!/usr/bin/env bash
# Banco Postgres local que imita o Supabase, para desenvolver sem internet.
# Uso: scripts/db.sh start | stop | status | reset | test | psql [args...]
# DB_NAME=<nome> escolhe outro banco no mesmo servidor (os testes E2E usam "e2e").
#
# reset: apaga o banco e recria do zero com
#   1. supabase/local/supabase-shim.sql  (o que o Supabase já traz pronto: auth, storage, papéis)
#   2. supabase/migrations/*.sql         (em ordem de nome, exatamente como no SQL Editor)
#   3. supabase/seed.sql                 (dados de exemplo)
# e apaga os arquivos enviados para o Storage local (supabase/.local-storage).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="$ROOT/supabase/.local-db"
PORT="${DB_PORT:-54322}"
DB_NAME="${DB_NAME:-postgres}"

export PGHOST="$DATA_DIR" PGPORT="$PORT" PGUSER="postgres"

is_running() { pg_ctl -D "$DATA_DIR" status >/dev/null 2>&1; }

start() {
  if [ ! -f "$DATA_DIR/PG_VERSION" ]; then
    echo "Criando o cluster em $DATA_DIR..."
    initdb -D "$DATA_DIR" -U postgres --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
  fi
  if is_running; then
    echo "Banco já está rodando na porta $PORT."
    return
  fi
  pg_ctl -D "$DATA_DIR" -l "$DATA_DIR/server.log" -w \
    -o "-p $PORT -k $DATA_DIR -c listen_addresses=localhost -c timezone=UTC" start >/dev/null
  echo "Banco rodando: postgresql://postgres@localhost:$PORT/$DB_NAME"
}

run_file() {
  echo "  -> ${1#"$ROOT"/}"
  PGOPTIONS="-c client_min_messages=warning" psql -q -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$1" >/dev/null
}

# Recria o banco $1 com o shim e as migrations; com $2 = seed, também os dados de exemplo.
rebuild() {
  local name="$1"
  PGOPTIONS="-c client_min_messages=warning" psql -q -d template1 -c "drop database if exists $name with (force)" -c "create database $name"
  # Papéis valem para o cluster todo e sobrevivem ao drop database; o shim lida com isso.
  DB_NAME="$name" run_file "$ROOT/supabase/local/supabase-shim.sql"
  for f in "$ROOT"/supabase/migrations/*.sql; do
    DB_NAME="$name" run_file "$f"
  done
  if [ "${2:-}" = seed ] && [ -f "$ROOT/supabase/seed.sql" ]; then
    DB_NAME="$name" run_file "$ROOT/supabase/seed.sql"
  fi
}

reset() {
  start
  echo "Recriando o banco $DB_NAME..."
  rm -rf "$ROOT/supabase/.local-storage$([ "$DB_NAME" = postgres ] || echo "-$DB_NAME")"
  rebuild "$DB_NAME" seed
  echo "Pronto."
}

# Testes do banco (pgTAP), num banco só para eles, sem dados de exemplo.
# Os mesmos arquivos rodam no Supabase com `supabase test db`.
run_tests() {
  start >/dev/null
  echo "Preparando o banco de testes..."
  rebuild tests >/dev/null
  PGDATABASE=tests pg_prove --ext .sql -r "$ROOT/supabase/tests"
}

case "${1:-}" in
  start) start ;;
  stop) is_running && pg_ctl -D "$DATA_DIR" -w stop >/dev/null; echo "Banco parado." ;;
  status) is_running && echo "Rodando na porta $PORT." || echo "Parado." ;;
  reset) reset ;;
  test) run_tests ;;
  psql) shift; start >/dev/null; exec psql -d "$DB_NAME" "$@" ;;
  *) echo "Uso: $0 start | stop | status | reset | test | psql [args...]"; exit 1 ;;
esac
