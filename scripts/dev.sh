#!/usr/bin/env bash
# Sobe tudo para desenvolver sem internet: Postgres local, local-supabase e o app (Vite).
# Ctrl+C para o local-supabase e o Vite; o banco continua rodando (npm run db:stop para parar).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

scripts/db.sh start
# Banco recém-criado: aplica shim, migrations e seed.
if ! scripts/db.sh psql -tAc "select 1 from pg_namespace where nspname = 'storage'" | grep -q 1; then
  scripts/db.sh reset
fi

npx tsx watch local-supabase/server.ts &
SUPABASE_PID=$!
trap 'kill $SUPABASE_PID 2>/dev/null' EXIT

npx vite
