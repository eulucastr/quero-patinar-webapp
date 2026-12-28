# Testes do banco (pgTAP)

Cada arquivo `*.test.sql` roda numa transação desfeita no fim (`rollback`), cria as próprias contas e
troca de papel como a API do Supabase faz a cada requisição (`role` + `request.jwt.claims`).

- Local: `npm run test:db` (cria um banco `tests` só com as migrations e roda `pg_prove`).
- Supabase: `supabase test db` roda os mesmos arquivos.

Cada arquivo define no começo as funções `pg_temp.login(uuid)` e `pg_temp.logout()`: elas somem no fim
da sessão e não dependem de nada que só exista no ambiente local.
