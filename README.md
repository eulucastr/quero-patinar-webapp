# Quero Patinar (web)

A free social network for roller skaters in Brazil, for the web. It has the same features and design as the Expo app and uses the same Supabase backend. See [docs/escopo.md](docs/escopo.md) and [docs/design.md](docs/design.md).

**Stack:** React 19 + TypeScript, Vite, React Compiler, Tailwind CSS v4, TanStack Router, TanStack Query, MapLibre GL (OpenFreeMap tiles), Supabase.

## Develop without internet

```bash
npm install
npm run dev:local
```

Open http://localhost:5173 and sign in with a sample account (password `senha123`):

| E-mail | |
|---|---|
| `admin@queropatinar.dev` | admin (sees the Moderação tab) |
| `ana@queropatinar.dev`, `bruno@queropatinar.dev` | regular accounts |
| `novo@queropatinar.dev` | no profile yet, to test sign-up |

`dev:local` starts three things:

1. **Postgres** on port 54322 (`scripts/db.sh`; data in `supabase/.local-db`). `npm run db:reset` recreates it from `supabase/local/supabase-shim.sql` (what Supabase already provides: `auth`, `storage`, roles and grants), then every file in `supabase/migrations/`, then `supabase/seed.sql`.
2. **local-supabase** on port 54321: a development server that answers like Supabase Auth, PostgREST and Storage, for what `supabase-js` uses here. Each request runs as the caller (`anon` or `authenticated` with their JWT claims), so the migrations' RLS policies and grants decide what's allowed, as on Supabase. Uploaded files go to `supabase/.local-storage`.
3. **The app** (Vite). `.env.development` points it to local-supabase.

Things that need internet and fall back locally:

- **Map tiles:** the online map (OpenFreeMap) is always tried first. Without internet the app uses the map in `.local-map/` (see "Full offline map" below), and without that, a simple built-in world map (coastlines and borders).
- **CEP lookup (ViaCEP, BrasilAPI as backup) and the CEP's map point (Nominatim):** without internet, the profile's CEP step can't find the city, so new profiles can't be completed offline. The seed accounts already have a CEP, and the E2E tests answer these services with fixed data (`tests/e2e/fixtures.ts`).
- **City names for group and event pins (Nominatim):** the city field stays editable there.
- **Google login:** it only works with the real Supabase project.

### Full offline map

When the online map can't be reached, in development the app uses the map in `.local-map/` (ignored by git), served by Vite at `/local-map`:

```
.local-map/
  tiles/carcara-RJ.pmtiles      one .pmtiles file (a state's file is preferred over a base file)
  fonts/Noto Sans Regular/…     fonts from protomaps/basemaps-assets (or Carcará's recursos pack)
  sprites/v4/light.json …       icons, same source
```

The tiles come from Carcará (weekly PMTiles of Brazil per state, Protomaps schema v4), styled with `@protomaps/basemaps` with Portuguese labels, light and dark. To use another state, put its `carcara-XX.pmtiles` in `tiles/` instead. Only one file is used at a time, and areas outside it show blank at street zoom. The production build never includes any of this: the live site uses online tiles.

Map data © OpenStreetMap contributors (ODbL); land cover © ESA WorldCover (CC BY 4.0). The app shows these credits in the map's ⓘ button.

To test access rules straight in SQL, `npm run db:psql`, then for example:
`begin; select dev.login('ana@queropatinar.dev'); select * from groups; rollback;`

## Use the real Supabase project

1. Run each file in `supabase/migrations/` once in the Supabase SQL Editor, in name order (skip the ones already applied; the Expo app shares these migrations).
2. To make an account an admin: `insert into public.admins (user_id) select id from auth.users where email = 'email@da.conta';`
3. In Authentication > URL Configuration, add the site URL (and `http://localhost:5173` for development) to the redirect URLs. For Google login, enable the Google provider.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`): in `.env.development.local` to develop against it, or in the hosting settings for production.

## Build and deploy

```bash
npm run build   # static files in dist/
```

Host `dist/` on any static host with a fallback to `index.html` for client-side routes (for example Vercel, Netlify or Cloudflare Pages). Optionally set `VITE_MAP_STYLE_LIGHT` / `VITE_MAP_STYLE_DARK` to use other MapLibre styles.

## Tests

```bash
npm run test:all   # lint, types, database, unit + components, E2E
```

| Layer | Command | Tool | What it protects |
|---|---|---|---|
| Database | `npm run test:db` | pgTAP (`supabase/tests/database`) | RLS policies, grants, triggers and functions from the migrations. Runs on a throwaway `tests` database; the same files run on Supabase with `supabase test db`. |
| Unit | `npm run test:unit` | Vitest (Node) | Pure logic: dates and age, access rules, search, nearest item, the local-supabase SQL builder. Also the contract tests that drive local-supabase with the real `supabase-js` (skipped if it isn't running on 54321). |
| Components | `npm run test:components` | Vitest Browser Mode (real Chromium) | UI pieces in isolation: keyboard, ARIA, toasts, dialogs, image resizing. |
| End-to-end | `npm run test:e2e` | Playwright Test | User journeys on a production build, plus axe accessibility scans (WCAG 2.1 AA, light and dark) and layout checks. Full suite on phone and desktop Chromium; `@smoke` tests also on iPhone WebKit and Firefox. |

E2E runs in its own environment and never touches your dev data: database `e2e` (recreated each run), local-supabase on port 54331 and the app on 5174. External network is blocked, so results don't depend on the internet. Each test creates its own accounts through the API, so tests run in parallel.

- Debug: `npm run test:e2e:ui`, or open `playwright-report/` (failures keep a trace, screenshot and video).
- Coverage of the fast layers: `npm run test:coverage`.
- Browsers: Playwright is pinned to 1.64.1 (see `overrides` in `package.json`) to match the installed browsers; `PW_WEBKIT_PATH` points to another WebKit build if needed.
