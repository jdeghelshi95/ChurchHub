// The Postgres database. On Vercel it's Neon, reached over HTTPS with the DATABASE_URL the Neon integration
// sets. Local tests use PGlite, a full Postgres that runs in memory, when PGLITE=1.
//
// The tables are created and updated by MIGRATIONS below, in order, once each. To change the database, add a
// new migration at the end; never edit one that has already run.
import { neon } from '@neondatabase/serverless';

/**
 * Moves any church's old people list (a record named people.json) into the people tables, and keeps the old
 * list as archive/people.json. Runs in migration 2, and again after a church's files are copied from Blob.
 */
export const PEOPLE_FROM_DOCS = [
  `insert into people (org_id, id, name, number, username, phone, access, account_id, theme, kids_role, band_role, band_part, extra, position)
   select d.org_id, p->>'id', coalesce(p->>'name', ''), coalesce(p->>'number', ''), p->>'username', p->>'phone', p->>'access',
          (select a.id from accounts a where a.id = p->>'accountId'), p->>'theme', p->'kids'->>'role', p->'band'->>'role', p->'band'->>'part',
          p - array['id', 'name', 'number', 'username', 'phone', 'access', 'accountId', 'theme', 'kids', 'band', 'roles'], (e.ord - 1)::int
   from org_docs d cross join lateral jsonb_array_elements(d.data) with ordinality as e(p, ord)
   join organizations o on o.id = d.org_id
   where d.path = 'people.json' and jsonb_typeof(d.data) = 'array' and p ? 'id'
   on conflict (org_id, id) do nothing`,
  `insert into person_teams (org_id, person_id, team, days)
   select d.org_id, p->>'id', r.key, r.value
   from org_docs d cross join lateral jsonb_array_elements(d.data) as e(p)
   cross join lateral jsonb_each_text(case when jsonb_typeof(p->'roles') = 'object' then p->'roles' else '{}'::jsonb end) as r
   join organizations o on o.id = d.org_id
   where d.path = 'people.json' and jsonb_typeof(d.data) = 'array' and p ? 'id'
   on conflict do nothing`,
  `insert into org_docs (org_id, path, data) select org_id, 'archive/people.json', data from org_docs where path = 'people.json'
   on conflict (org_id, path) do update set data = excluded.data`,
  `delete from org_docs where path = 'people.json'`,
];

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
  // 2. People and the teams they serve on, moved out of each church's people list into tables.
  [
    `create table if not exists people (
      org_id text not null references organizations (id) on delete cascade,
      id text not null,
      name text not null,
      number text not null default '',
      username text,
      phone text,
      access text,
      account_id text references accounts (id) on delete set null,
      theme text,
      kids_role text,
      band_role text,
      band_part text,
      extra jsonb not null default '{}'::jsonb,
      position int not null default 0,
      primary key (org_id, id)
    )`,
    `create index if not exists people_number on people (org_id, number)`,
    `create index if not exists people_username on people (org_id, lower(username))`,
    `create index if not exists people_account on people (account_id)`,
    `create table if not exists person_teams (
      org_id text not null,
      person_id text not null,
      team text not null,
      days text not null,
      primary key (org_id, person_id, team),
      foreign key (org_id, person_id) references people (org_id, id) on delete cascade
    )`,
    // Changes to a church's people are checked against this, so two saves at once can't undo each other.
    `alter table organizations add column if not exists people_rev text not null default ''`,
    ...PEOPLE_FROM_DOCS,
  ],
  // 3. A plan an admin asked to move to, for the owner to confirm.
  [
    `alter table organizations add column if not exists requested_tier text not null default ''`,
  ],
  // 4. A street address for each church, and Medes Church's own.
  [
    `alter table organizations add column if not exists address text not null default ''`,
    `update organizations set address = '718 Central Ave', city = 'Plainfield', state = 'NJ', zip = '07060' where id = 'org_medes'`,
  ],
  // 5. Profiles sign in with an email code (Supabase Auth) instead of a phone number and password.
  [
    `alter table accounts add column if not exists email text`,
    `alter table accounts add column if not exists auth_user_id text`,
    `create unique index if not exists accounts_email on accounts (lower(email))`,
    `alter table accounts alter column phone drop not null`,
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
