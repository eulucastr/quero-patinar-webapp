import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'dist-e2e', 'coverage', 'playwright-report', 'test-results', 'src/routeTree.gen.ts'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        // Hooks e helpers que ficam junto do componente ou provider que os usa.
        { allowExportNames: ['buttonClass', 'useAuth', 'useDialogs', 'useGoBack', 'usePageTitle', 'useToast'] },
      ],
    },
  },
  // O plugin do TanStack Router já separa os componentes das rotas.
  { files: ['src/routes/**'], rules: { 'react-refresh/only-export-components': 'off' } },
  // Testes E2E não são React: o `use` das fixtures do Playwright não é o hook.
  { files: ['tests/e2e/**', 'playwright.config.ts'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
);
