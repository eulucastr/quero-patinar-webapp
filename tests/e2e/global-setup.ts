import { execSync } from 'node:child_process';

/** Cada execução começa do zero: banco "e2e" recriado com as migrations e os dados de exemplo. */
export default function globalSetup() {
  execSync('scripts/db.sh reset', { env: { ...process.env, DB_NAME: 'e2e' }, stdio: 'ignore' });
}
