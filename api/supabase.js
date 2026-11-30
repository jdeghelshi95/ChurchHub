// Applies the Supabase migrations (supabase/migrations/*.sql) to the Supabase database, each once, in order.
// Visiting /api/supabase runs any that are new and reports what's there. It only ever runs the reviewed
// files shipped with this deployment, so it is safe to call more than once.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const DIR = join(process.cwd(), 'supabase', 'migrations');

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const url = process.env.POSTGRES_DATA_POSTGRES_URL_NON_POOLING;
  if (!url) return res.status(503).json({ error: 'Supabase isn’t connected to this project yet.' });

  const client = new pg.Client({ connectionString: url.replace(/[?&]sslmode=[^&]*/, ''), ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    // Kept out of the public schema, so Supabase's API never exposes it.
    await client.query(`create schema if not exists ops`);
    await client.query(`create table if not exists ops.migrations (name text primary key, applied_at timestamptz not null default now())`);
    // One deployment at a time applies migrations.
    await client.query(`select pg_advisory_lock(7310071)`);
    const done = new Set((await client.query(`select name from ops.migrations`)).rows.map((r) => r.name));
    const applied = [];
    for (const name of readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await client.query('begin');
      try {
        await client.query(readFileSync(join(DIR, name), 'utf8'));
        await client.query(`insert into ops.migrations (name) values ($1)`, [name]);
        await client.query('commit');
        applied.push(name);
      } catch (e) {
        await client.query('rollback');
        return res.status(500).json({ error: `Migration ${name} failed: ${e.message}`, applied });
      }
    }
    const tables = (await client.query(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows;
    return res.json({
      applied,
      migrations: [...done, ...applied].sort(),
      tables: tables.length,
      withoutRowSecurity: tables.filter((t) => !t.relrowsecurity).map((t) => t.relname),
    });
  } finally {
    await client.query(`select pg_advisory_unlock(7310071)`).catch(() => {});
    await client.end();
  }
}
