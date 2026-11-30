// Church Hub's move to Supabase.
//  /api/supabase          applies any new migrations (supabase/migrations/*.sql, each once, in order) and reports
//                         the tables, any without Row-Level Security, and which sign-in methods are turned on.
//  /api/supabase?copy=1   also copies every church from the current database into the Supabase tables and
//                         returns the counts from both sides. A church is replaced each time until someone has
//                         signed in to it on Supabase; after that it is left alone.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { allOrgs } from './_lib/store.js';
import { copyChurch } from './_lib/supabaseCopy.js';

const DIR = join(process.cwd(), 'supabase', 'migrations');
const SUPABASE_URL = () => process.env.POSTGRES_DATA_SUPABASE_URL;
const SERVICE_KEY = () => process.env.POSTGRES_DATA_SUPABASE_SERVICE_ROLE_KEY;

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

// Puts a band chart in the private "charts" bucket, in the church's own folder.
async function uploadChart(churchId, name, file) {
  const path = `${churchId}/${name.replace(/[^\w.\- ]/g, '_')}`;
  const r = await fetch(`${SUPABASE_URL()}/storage/v1/object/charts/${encodeURIComponent(churchId)}/${encodeURIComponent(path.split('/')[1])}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${SERVICE_KEY()}`, apikey: SERVICE_KEY(), 'content-type': file.type || 'application/octet-stream', 'x-upsert': 'true' },
    body: Buffer.from(file.data, 'base64'),
  });
  if (!r.ok) throw new Error(`Chart upload failed (${r.status}): ${await r.text()}`);
  return path;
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
      out.copies = [];
      for (const org of await allOrgs()) out.copies.push(await copyChurch(org, client, { uploadChart }));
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
