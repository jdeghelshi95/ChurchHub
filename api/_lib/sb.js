// The Supabase database: Church Hub's only database. The server connects as the database owner through
// Supabase's connection pooler and keeps every church's data apart itself (each query names its church);
// Row-Level Security also guards the tables for anything that reaches them with a signed-in user's key.
//
// Local tests (SB_PGLITE=1) use PGlite, an in-memory Postgres, with the same migrations and a stand-in for
// Supabase's auth schema.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');
let pool = null;
let lite = null;

const wrap = (raw) => ({ q: async (text, params = []) => (await raw.query(text, params)).rows, raw });

async function litePromise() {
  const { PGlite } = await import('@electric-sql/pglite');
  const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto');
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated;`);
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));
  return db;
}

function connect() {
  if (process.env.SB_PGLITE === '1') return null;
  if (!pool) {
    const url = process.env.POSTGRES_DATA_POSTGRES_URL || process.env.POSTGRES_DATA_POSTGRES_URL_NON_POOLING;
    if (!url) throw Object.assign(new Error('Supabase isn’t connected to this project.'), { status: 503 });
    pool = new pg.Pool({ connectionString: url.replace(/[?&](sslmode|supa|pgbouncer)=[^&]*/g, ''), ssl: { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

/** Runs one query and returns its rows. */
export async function sq(text, params = []) {
  if (process.env.SB_PGLITE === '1') return (await (lite ||= litePromise())).query(text, params).then((r) => r.rows);
  return (await connect().query(text, params)).rows;
}

/** Runs fn inside one transaction; fn gets { q(text, params) → rows }. */
export async function tx(fn) {
  if (process.env.SB_PGLITE === '1') {
    const db = await (lite ||= litePromise());
    return db.transaction((t) => fn(wrap(t)));
  }
  const client = await connect().connect();
  try {
    await client.query('begin');
    const out = await fn(wrap(client));
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** For local tests: the in-memory database itself. */
export const testDb = () => (lite ||= litePromise());
