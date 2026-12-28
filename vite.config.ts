import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import { playwright } from '@vitest/browser-playwright';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

import { localMap } from './vite-plugins/local-map.ts';

export default defineConfig({
  plugins: [
    // Precisa vir antes do plugin do React.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    // Mapa offline completo (pasta .local-map), só no desenvolvimento.
    localMap(fileURLToPath(new URL('./.local-map', import.meta.url))),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // O MapLibre sozinho passa de 1 MB; ele só carrega nas telas com mapa.
  build: { chunkSizeWarningLimit: 1100 },
  test: {
    // Cliente do Supabase apontando para o ambiente local (nenhum teste de unidade chama a rede).
    env: { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_dev' },
    projects: [
      {
        // Lógica pura e o local-supabase: rodam no Node, em milissegundos.
        extends: true,
        test: { name: 'unit', environment: 'node', include: ['src/**/*.test.ts', 'local-supabase/**/*.test.ts'], exclude: ['**/*.browser.test.ts'] },
      },
      {
        // Componentes num Chromium de verdade (dialog, foco, layout), sem simular o DOM.
        extends: true,
        test: {
          name: 'components',
          include: ['src/**/*.test.tsx', 'src/**/*.browser.test.ts'],
          setupFiles: ['src/test/setup-browser.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
            screenshotFailures: false,
          },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // Só o que os testes rápidos devem cobrir. Telas e chamadas ao Supabase são cobertas pelos E2E,
      // e o local-supabase pelos testes de contrato (que rodam num processo separado).
      include: ['src/lib/**', 'src/components/**', 'local-supabase/postgrest/**'],
      exclude: ['**/*.test.*', '**/*.browser.test.*', 'src/lib/supabase.ts'],
    },
  },
});
