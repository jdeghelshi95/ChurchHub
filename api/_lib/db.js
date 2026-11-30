// The Postgres database. On Vercel it's Neon, reached over HTTPS with the DATABASE_URL the Neon integration
// sets. Local tests use PGlite, a full Postgres that runs in memory, when PGLITE=1.
//
// The tables are created and updated by MIGRATIONS below, in order, once each. To change the database, add a
// new migration at the end; never edit one that has already run.
import { neon } from '@neondatabase/serverless';

export const MIGRATIONS = [
  // 1. Churches, profiles and who belongs where, plus each church's records while they move into tables.
  [
    `create table if not exists organizations (
      id text primary key,
      name text not null,
      city text not null default '',
      state text not null default '',
      zip text not null default '',
      tier text not null default 'base' check (tier in ('base', 'medium', 'large')),
      status text not null default 'pending' check (status in ('pending', 'active', 'paused')),
      legacy boolean not null default false,
      contact_name text not null default '',
      contact_email text not null default '',
      contact_phone text not null default '',
      listed boolean not null default true,
      created_at timestamptz not null default now()
    )`,
    `create index if not exists organizations_zip on organizations (zip)`,
    `create index if not exists organizations_place on organizations (state, lower(city))`,
    `insert into organizations (id, name, tier, status, legacy) values ('org_medes', 'Medes Church', 'base', 'active', true) on conflict (id) do nothing`,
    `create table if not exists accounts (
      id text primary key,
      name text not null,
      phone text not null unique,
      salt text not null,
      hash text not null,
      fails int not null default 0,
      lock_until bigint not null default 0,
      created_at timestamptz not null default now()
    )`,
    `create table if not exists memberships (
      account_id text not null references accounts (id) on delete cascade,
      org_id text not null references organizations (id) on delete cascade,
      kind text not null check (kind in ('volunteer', 'parent')),
      status text not null check (status in ('pending', 'approved', 'declined')),
      person_id text,
      family_id text,
      requested_at timestamptz not null default now(),
      decided_at timestamptz,
      primary key (account_id, org_id)
    )`,
    `create index if not exists memberships_waiting on memberships (org_id) where status = 'pending'`,
    // Each church's records that haven't moved into their own tables yet, one row per record.
    `create table if not exists org_docs (
      org_id text not null,
      path text not null,
      data jsonb not null,
      version int not null default 1,
      updated_at timestamptz not null default now(),
      primary key (org_id, path)
    )`,
    // The one-time copy of a church's files from Vercel Blob.
    `create table if not exists blob_imports (
      org_id text primary key,
      status text not null,
      files int not null default 0,
      started_at timestamptz not null default now(),
      finished_at timestamptz
    )`,
  ],
];

let client = null;
async function connect() {
  if (client) return client;
  if (process.env.DATABASE_URL) {
    const sql = neon(process.env.DATABASE_URL);
    client = {
      query: (text, params = []) => sql.query(text, params),
      tx: (steps) => sql.transaction(steps.map(([text, params]) => sql.query(text, params || []))),
    };
  } else if (process.env.PGLITE === '1') {
    // Only for local tests. The name is built at run time so Vercel doesn't bundle it into the site.
    const name = ['@electric-sql', 'pglite'].join('/');
    const { PGlite } = await import(name);
    const db = new PGlite();
    client = {
      query: async (text, params = []) => (await db.query(text, params)).rows,
      tx: (steps) => db.transaction(async (t) => { const out = []; for (const [text, params] of steps) out.push((await t.query(text, params || [])).rows); return out; }),
    };
  } else {
    throw new Error('No database is set up. Add DATABASE_URL (the Neon integration does this).');
  }
  return client;
}

let ready = null;
/** Connects, and brings the tables up to date once per server start. */
export function db() {
  ready ||= (async () => {
    const c = await connect();
    await c.query('create table if not exists schema_migrations (id int primary key, ran_at timestamptz not null default now())');
    const done = new Set((await c.query('select id from schema_migrations')).map((r) => r.id));
    for (let i = 0; i < MIGRATIONS.length; i++) {
      if (done.has(i + 1)) continue;
      await c.tx([...MIGRATIONS[i].map((s) => [s]), ['insert into schema_migrations (id) values ($1) on conflict do nothing', [i + 1]]]);
    }
    return c;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

/** Runs one query and returns its rows. */
export const q = async (text, params = []) => (await db()).query(text, params);
/** Runs several queries as one: all of them happen, or none do. */
export const tx = async (steps) => (await db()).tx(steps);
/** Whether a database is set up, so the site can move off Blob. */
export const hasDb = () => !!process.env.DATABASE_URL || process.env.PGLITE === '1';
