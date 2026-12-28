import postgres from 'postgres';

// Banco local criado por scripts/db.sh.
export const sql = postgres({
  host: 'localhost',
  port: Number(process.env.DB_PORT ?? 54322),
  user: 'postgres',
  // Os testes E2E usam um banco separado (DB_NAME=e2e), para não mexer nos dados do dia a dia.
  database: process.env.DB_NAME ?? 'postgres',
  max: 10,
  onnotice: () => {},
});

export type Role = 'anon' | 'authenticated';

/** Claims do JWT de quem fez a requisição, como o PostgREST coloca em request.jwt.claims. */
export type Claims = {
  role: Role;
  sub?: string;
  email?: string;
  session_id?: string;
  [key: string]: unknown;
};

export type Tx = postgres.TransactionSql;

/**
 * Roda `fn` numa transação com o papel e as claims de quem fez a requisição,
 * igual ao PostgREST: as regras de acesso (RLS) e os grants das migrations valem de verdade.
 */
export function asRole<T>(claims: Claims, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`
      select set_config('role', ${claims.role}, true),
             set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)
    `;
    return fn(tx);
  }) as Promise<T>;
}
