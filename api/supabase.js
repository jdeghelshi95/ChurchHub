// Church Hub's move to Supabase.
//  /api/supabase          applies any new migrations (supabase/migrations/*.sql, each once, in order) and reports
//                         the tables, any without Row-Level Security, and which sign-in methods are turned on.
//  /api/supabase?copy=1   also copies every church from the old database (Neon) into the Supabase tables and
//                         returns the counts from both sides. Safe to run again until someone has signed in to a
//                         church on Supabase; after that the church is left alone.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { copyChurch } from './_lib/supabaseCopy.js';
import { neonOrgs } from './_lib/neonSource.js';
import { userForEmail, setPassword, cleanEmail } from './_lib/emailAuth.js';
import { accountFor, ensureOwnerAdmin } from './_lib/accounts.js';

const DIR = join(process.cwd(), 'supabase', 'migrations');
const SUPABASE_URL = () => process.env.POSTGRES_DATA_SUPABASE_URL;

async function migrate(client) {
  // Kept out of the public schema, so Supabase's API never exposes it.
  await client.query(`create schema if not exists ops`);
  await client.query(`create table if not exists ops.migrations (name text primary key, applied_at timestamptz not null default now())`);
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
      throw new Error(`Migration ${name} failed: ${e.message}`);
    }
  }
  return { applied, migrations: [...done, ...applied].sort() };
}

// Which sign-in methods Supabase has turned on (Google, email).
async function signIn() {
  try {
    const r = await fetch(`${SUPABASE_URL()}/auth/v1/settings`, { headers: { apikey: process.env.POSTGRES_DATA_SUPABASE_ANON_KEY } });
    const s = await r.json();
    return { google: !!s.external?.google, email: !!s.external?.email, emailNeedsConfirming: !s.mailer_autoconfirm };
  } catch (e) {
    return { error: e.message };
  }
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const url = process.env.POSTGRES_DATA_POSTGRES_URL_NON_POOLING;
  if (!url) return res.status(503).json({ error: 'Supabase isn’t connected to this project yet.' });

  const client = new pg.Client({ connectionString: url.replace(/[?&]sslmode=[^&]*/, ''), ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    // One request at a time changes the database.
    await client.query(`select pg_advisory_lock(7310071)`);
    const out = await migrate(client);
    if (req.query?.copy === '1') {
      // The copy writes through the app's own connection, so this one lets go of its lock first.
      await client.query(`select pg_advisory_unlock(7310071)`);
      out.copies = [];
      for (const org of await neonOrgs()) out.copies.push(await copyChurch(org));
    }
    // The owner's own sign-in: the OWNER_ADMIN_EMAIL user, with the password in OWNER_ADMIN_PASSWORD (a setting
    // used once, then deleted), made an admin at the first church. Runs after the copy so the copy can't undo it.
    const ownerEmail = cleanEmail(process.env.OWNER_ADMIN_EMAIL);
    if (ownerEmail && process.env.OWNER_ADMIN_PASSWORD) {
      const userId = await userForEmail(ownerEmail);
      await setPassword(userId, process.env.OWNER_ADMIN_PASSWORD);
      await ensureOwnerAdmin(await accountFor(userId, ownerEmail));
      out.ownerAdmin = 'ready';
    }
    const tables = (await client.query(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows;
    return res.json({
      ...out,
      tables: tables.length,
      withoutRowSecurity: tables.filter((t) => !t.relrowsecurity).map((t) => t.relname),
      signIn: await signIn(),
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  } finally {
    await client.query(`select pg_advisory_unlock(7310071)`).catch(() => {});
    await client.end();
  }
}
