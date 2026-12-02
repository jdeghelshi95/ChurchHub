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

// Whether Church Hub sends sign-in emails itself, and whether the mail server accepts its sign-in (nothing is sent).
async function mailCheck() {
  const out = { sender: process.env.SMTP_PASS ? 'church mailbox' : 'supabase', host: process.env.SMTP_HOST || '', port: process.env.SMTP_PORT || '', user: process.env.SMTP_USER || '', passwordSet: !!process.env.SMTP_PASS };
  if (!process.env.SMTP_PASS) return out;
  try {
    const { createTransport } = await import('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);
    await createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 8000 }).verify();
    out.login = 'accepted';
  } catch (e) {
    out.login = `refused: ${e.responseCode || e.code || ''} ${e.response || e.message}`.trim();
  }
  return out;
}

async function ownerCheck(client) {
  const email = String(process.env.OWNER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) return { set: false };
  const [u] = (await client.query(`select id, email_confirmed_at is not null as confirmed, encrypted_password is not null and encrypted_password <> '' as has_password,
      last_sign_in_at, banned_until from auth.users where lower(email) = $1`, [email])).rows;
  if (!u) return { user: false };
  const [m] = (await client.query(`select m.status, m.role, c.legacy_id as church, mb.legacy_id as person, mb.app_role
      from memberships m join churches c on c.id = m.church_id left join members mb on mb.id = m.member_id where m.user_id = $1`, [u.id])).rows;
  const [p] = (await client.query(`select name <> '' as named from profiles where user_id = $1`, [u.id])).rows;
  return { user: true, confirmed: u.confirmed, hasPassword: u.has_password, lastSignIn: u.last_sign_in_at, banned: !!u.banned_until, profile: !!p, named: !!p?.named, membership: m || null };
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
    const tables = (await client.query(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows;
    return res.json({
      ...out,
      tables: tables.length,
      withoutRowSecurity: tables.filter((t) => !t.relrowsecurity).map((t) => t.relname),
      signIn: await signIn(),
      ...(req.query?.check === '1' ? { owner: await ownerCheck(client) } : {}),
      ...(req.query?.check === '1' ? { mail: await mailCheck() } : {}),
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  } finally {
    await client.query(`select pg_advisory_unlock(7310071)`).catch(() => {});
    await client.end();
  }
}
