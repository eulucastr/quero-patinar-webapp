This is the web version of Quero Patinar: a mobile-first React app (Vite, TypeScript, Tailwind CSS v4, TanStack Router and Query) on top of Supabase. The interface is in Brazilian Portuguese; code comments are in Portuguese too.

## Commands

```bash
npm run dev:local     # everything for offline work: Postgres, local-supabase and the app
npm run dev           # only the app (Vite) on http://localhost:5173
npm run db:reset      # recreate the local database: shim + migrations + seed
npm run lint
npm run typecheck
npm test              # unit + component tests (Vitest; contract tests need local-supabase on 54321)
npm run test:db       # pgTAP tests of the database rules
npm run test:e2e      # Playwright, isolated environment (database e2e, ports 54331/5174)
npm run test:all      # everything
npm run build
```

Only run the full suite (`npm run test:all`) when the user asks for it. Before declaring a task done, run `npm run lint`, `npm run typecheck` and only the tests related to what changed (e.g. `npx vitest run <path>`, `npx playwright test <spec>`).

## Testing rules

- New database rule (policy, grant, trigger, function): add a pgTAP case in `supabase/tests/database`.
- New pure logic: unit test next to it (`*.test.ts`). New interactive component: component test (`*.test.tsx`, real browser).
- New user journey: Playwright spec in `tests/e2e`, using roles and labels (never CSS classes), `createUser`/`member`/`admin` fixtures for data, and `@smoke` in the title if it is critical.
- Tests must not depend on seed data that other tests change, on the internet, or on timing (`waitForTimeout`).

## Backend rules

- Production is Supabase. Every schema change is a new file in `supabase/migrations/` (run it in the Supabase SQL Editor too). Never edit a migration that was already applied.
- `supabase/local/supabase-shim.sql` only imitates what Supabase already has (auth, storage, roles). Never run it on Supabase, and never make migrations depend on the `dev` schema.
- `local-supabase/` is a development stand-in for Supabase Auth, PostgREST and Storage. Requests run with the caller's role and JWT claims, so the RLS policies from the migrations are enforced. If the app needs a supabase-js feature it doesn't support yet, extend it and add a case to `local-supabase/contract.test.ts`.
- The app only talks to the backend through `@supabase/supabase-js` (`src/lib`). No direct database access, no secret keys in the app.

## Frontend rules

- Routes live in `src/routes` (TanStack Router file routes; `routeTree.gen.ts` is generated, don't edit it). Access rules are in `src/routes/__root.tsx`.
- Data fetching goes through TanStack Query (`src/lib/queries.ts`); call `refreshAll()` after changing data.
- Follow `docs/design.md`. Product scope is in `docs/escopo.md`.
- Maps: `src/components/map/map-style.ts` picks the style (OpenFreeMap first; if it can't be reached, the local `.local-map` PMTiles in development; then the built-in Natural Earth map). `vite-plugins/local-map.ts` serves `.local-map` only in dev.
