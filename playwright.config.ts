import { existsSync } from 'node:fs';
import os from 'node:os';

import { defineConfig, devices } from '@playwright/test';

// Ambiente só dos testes: banco "e2e", local-supabase na porta 54331 e o build de produção na 5174.
// Nada disso mexe no banco nem nos servidores do dia a dia (54321 / 5173).
export const E2E_API = 'http://localhost:54331';
const E2E_APP = 'http://localhost:5174';

// WebKit (o motor do Safari do iPhone): usa o instalado pelo Playwright ou o caminho em PW_WEBKIT_PATH.
const webkitPath = process.env.PW_WEBKIT_PATH ?? `${os.homedir()}/.cache/ms-playwright/webkit-2359/pw_run.sh`;
const webkitLaunch = existsSync(webkitPath) && !process.env.CI ? { executablePath: webkitPath } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  globalSetup: './tests/e2e/global-setup.ts',
  expect: { timeout: 7_000 },
  use: {
    baseURL: E2E_APP,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // Copacabana: perto dos lugares e grupos de exemplo.
    geolocation: { latitude: -22.9711, longitude: -43.1822 },
    permissions: ['geolocation'],
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    // O conjunto completo no celular e no computador...
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    // ...e os caminhos principais (@smoke) no Safari do iPhone e no Firefox.
    { name: 'mobile-webkit', grep: /@smoke/, use: { ...devices['iPhone 14'], launchOptions: webkitLaunch } },
    { name: 'desktop-firefox', grep: /@smoke/, use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: 'scripts/db.sh start && DB_NAME=e2e scripts/db.sh reset && DB_NAME=e2e LOCAL_SUPABASE_PORT=54331 npx tsx local-supabase/server.ts',
      url: E2E_API,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Build de produção: é o que as pessoas usam (e evita a lentidão do servidor de desenvolvimento).
      command: 'npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 5174 --strictPort',
      url: E2E_APP,
      env: { VITE_SUPABASE_URL: E2E_API, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_dev' },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
