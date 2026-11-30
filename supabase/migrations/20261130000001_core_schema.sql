-- Church Hub on Supabase: the core schema.
-- One shared database; every church's data carries church_id and is fenced off by Row-Level Security.
-- DRAFT for review: not applied to any database yet.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

-- Keeps updated_at current on every table that has it.
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create type church_role as enum ('admin', 'staff', 'volunteer', 'member');
create type team_role as enum ('leader', 'member');
create type church_status as enum ('pending', 'active', 'paused');
create type membership_status as enum ('pending', 'active');
create type schedule_status as enum ('scheduled', 'confirmed', 'declined');
create type checkin_status as enum ('active', 'picked_up', 'expired');
create type donation_status as enum ('pending', 'succeeded', 'failed', 'refunded');
create type pay_method as enum ('card', 'ach');

-- ---------------------------------------------------------------------------
-- Churches (was: organizations)
-- ---------------------------------------------------------------------------
create table churches (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                       -- the old id, e.g. org_medes, kept for the one-time copy
  name text not null,
  address text not null default '',
  city text not null default '',
  state text not null default '',
  zip text not null default '',
  listed boolean not null default true,        -- shows in church search
  -- Church Hub subscription (tracked, not charged through Stripe yet)
  tier text not null default 'base',
  requested_tier text not null default '',
  status church_status not null default 'pending',
  contact_name text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  -- Stripe Connect: giving goes straight to the church's own Stripe account
  stripe_account_id text unique,
  stripe_onboarding_complete boolean not null default false,
  giving_fee_card_bps int not null default 0,  -- platform fee on cards, in basis points (0 = pass Stripe's fees through)
  giving_fee_ach_cents int not null default 0, -- flat platform fee on bank payments
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index churches_zip on churches (zip);
create index churches_city_state on churches (lower(city), state);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table families (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null,
  primary_contact_id uuid,                     -- a member; foreign key added below
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);
create index families_church on families (church_id);

create table members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  first_name text not null,
  last_name text not null default '',
  email text,
  phone text,
  family_id uuid,
  stripe_customer_id text,                     -- on the church's connected Stripe account
  theme text,
  extra jsonb not null default '{}'::jsonb,    -- small per-person settings carried over (shirt size and so on)
  legacy_id text,                              -- old person id (p12), for the one-time copy
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, family_id) references families (church_id, id) on delete set null (family_id)
);
create index members_church on members (church_id);
create index members_user on members (user_id);
create unique index members_church_user on members (church_id, user_id) where user_id is not null;
create unique index members_church_email on members (church_id, lower(email)) where email is not null;
create index members_church_family on members (church_id, family_id);

alter table families add foreign key (church_id, primary_contact_id) references members (church_id, id) on delete set null (primary_contact_id);

-- App access. One church per person for now: dropping memberships_one_church is all multi-church needs.
create table memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid,
  role church_role not null default 'member',
  status membership_status not null default 'pending', -- a leader approves people who ask to join
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memberships_one_church unique (user_id),
  unique (user_id, church_id),
  foreign key (church_id, member_id) references members (church_id, id) on delete set null (member_id)
);
create index memberships_church_role on memberships (church_id, role);

create table children (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  family_id uuid not null,
  first_name text not null,
  last_name text not null default '',
  birthdate date,
  allergies text not null default '',
  medical text not null default '',
  food text not null default '',               -- food restrictions / bottle
  pickup_notes text not null default '',
  notes text not null default '',
  extra jsonb not null default '{}'::jsonb,    -- diapers and the like
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, family_id) references families (church_id, id) on delete cascade
);
create index children_church_family on children (church_id, family_id);

-- Adults linked to a family: parents with accounts, and others allowed to pick the kids up.
create table guardians (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  family_id uuid not null,
  member_id uuid,                              -- null for a pickup adult who isn't a member (a grandparent, say)
  name text not null,
  phone text,
  relationship text not null default 'parent',
  can_pick_up boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, family_id) references families (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index guardians_church_family on guardians (church_id, family_id);
create index guardians_church_member on guardians (church_id, member_id);

-- ---------------------------------------------------------------------------
-- Serving teams
-- ---------------------------------------------------------------------------
create table teams (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null,
  description text not null default '',
  positions text[] not null default '{}',      -- slots filled each service (FOH, Camera, Greeter...)
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  unique (church_id, name)
);

create table team_members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  team_id uuid not null,
  member_id uuid not null,
  team_role team_role not null default 'member',
  positions text[] not null default '{}',      -- which slots this person can fill
  available_days text not null default '',     -- the existing "which Sundays" setting
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, member_id),
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index team_members_church_member on team_members (church_id, member_id);

create table events (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null default 'Sunday service',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  published boolean not null default false,    -- the month's schedule is posted for volunteers
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  check (ends_at > starts_at)
);
create index events_church_start on events (church_id, starts_at);

create table serving_schedules (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  team_id uuid not null,
  event_id uuid not null,
  member_id uuid not null,
  position text not null default '',
  status schedule_status not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, team_id, position),
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  -- Only people on the team can be scheduled for it.
  foreign key (team_id, member_id) references team_members (team_id, member_id) on delete cascade
);
create index serving_church_event on serving_schedules (church_id, event_id);
create index serving_church_member on serving_schedules (church_id, member_id);

-- ---------------------------------------------------------------------------
-- Kids check-in
-- ---------------------------------------------------------------------------
create table kids_rooms (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null,
  min_age_months int,
  max_age_months int,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);

create table checkins (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  child_id uuid not null,
  event_id uuid not null,
  room_id uuid,
  checked_in_by uuid references auth.users (id) on delete set null,
  checked_in_by_name text not null default '',  -- "Self check-in", a station name or a volunteer
  checked_in_at timestamptz not null default now(),
  pickup_code text not null check (pickup_code ~ '^[2-9A-HJKMNP-Z]{4}$'), -- no 0 O 1 I L
  status checkin_status not null default 'active',
  checked_out_by uuid references auth.users (id) on delete set null,
  checked_out_by_name text not null default '',
  checked_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, child_id) references children (church_id, id) on delete cascade,
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  foreign key (church_id, room_id) references kids_rooms (church_id, id) on delete set null (room_id),
  check ((status = 'picked_up') = (checked_out_at is not null))
);
-- A code is only ever live once per church at a time; a fresh one is drawn on collision.
create unique index checkins_active_code on checkins (church_id, pickup_code) where status = 'active';
-- A child can't be checked in twice to the same service.
create unique index checkins_active_child on checkins (event_id, child_id) where status = 'active';
create index checkins_church_event on checkins (church_id, event_id);

-- Draws a fresh code from the safe alphabet with a secure random generator.
create or replace function new_pickup_code() returns text language sql volatile as $$
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', (get_byte(b, i) % 31) + 1, 1), '')
  from (select gen_random_bytes(4) b) r, generate_series(0, 3) i
$$;

-- Checks a child in with a new code, retrying if that code is live elsewhere in the church.
create or replace function check_in_child(p_child uuid, p_event uuid, p_room uuid, p_by_name text)
returns checkins language plpgsql security invoker as $$
declare
  c checkins;
  ch uuid;
begin
  select church_id into ch from children where id = p_child;
  for i in 1..20 loop
    begin
      insert into checkins (church_id, child_id, event_id, room_id, checked_in_by, checked_in_by_name, pickup_code)
      values (ch, p_child, p_event, p_room, auth.uid(), coalesce(p_by_name, ''), new_pickup_code())
      returning * into c;
      return c;
    exception when unique_violation then
      if exists (select 1 from checkins where event_id = p_event and child_id = p_child and status = 'active') then
        raise exception 'already checked in';
      end if;
    end;
  end loop;
  raise exception 'could not find a free pickup code';
end $$;

-- Ends every check-in whose service is over. Run on a schedule; pickup also refuses codes past the end.
create or replace function expire_checkins() returns int language sql security definer set search_path = public as $$
  with done as (
    update checkins c set status = 'expired'
    from events e
    where c.event_id = e.id and c.status = 'active'
      and now() > greatest(e.ends_at, date_trunc('day', e.starts_at) + interval '1 day')
    returning 1
  ) select count(*)::int from done
$$;

-- ---------------------------------------------------------------------------
-- Giving
-- ---------------------------------------------------------------------------
create table donations (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid,
  amount_cents int not null check (amount_cents > 0),
  currency text not null default 'usd',
  fund text not null default 'General',
  payment_method_type pay_method not null,
  stripe_payment_intent_id text unique,
  stripe_subscription_id text,
  status donation_status not null default 'pending',
  recurring boolean not null default false,
  application_fee_cents int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, member_id) references members (church_id, id) on delete set null (member_id)
);
create index donations_church_created on donations (church_id, created_at desc);
create index donations_church_member on donations (church_id, member_id);

-- Stripe events already handled, so a repeated webhook does nothing the second time.
create table stripe_events (
  id text primary key,
  type text not null,
  church_id uuid references churches (id) on delete set null,
  processed_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Invites: an admin invites an existing member; signing in with that email links them.
-- ---------------------------------------------------------------------------
create table invites (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  email text not null,
  role church_role not null default 'member',
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index invites_email on invites (lower(email)) where accepted_at is null;
create index invites_church on invites (church_id);

-- ---------------------------------------------------------------------------
-- Everything not yet in its own table (band songs and sets, guides, availability answers, swaps,
-- attendance, kids chat and materials). Same shape as today's org_docs, fenced by church_id.
-- ---------------------------------------------------------------------------
create table church_docs (
  church_id uuid not null references churches (id) on delete cascade,
  path text not null,
  data jsonb not null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (church_id, path)
);

-- updated_at on every table
do $$
declare t text;
begin
  foreach t in array array['churches','families','members','memberships','children','guardians','teams','team_members',
    'events','serving_schedules','kids_rooms','checkins','donations','invites','church_docs'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Who is signed in (used by the policies). Security definer so the policies don't recurse.
-- ---------------------------------------------------------------------------
create or replace function my_church_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select church_id from memberships where user_id = auth.uid() and status = 'active'
$$;
create or replace function has_role(p_church uuid, variadic p_roles church_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where user_id = auth.uid() and church_id = p_church
                   and status = 'active' and role = any (p_roles))
$$;
create or replace function is_staff(p_church uuid) returns boolean language sql stable as $$
  select has_role(p_church, 'admin', 'staff')
$$;
create or replace function my_member_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from members where user_id = auth.uid()
$$;
create or replace function my_family_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select family_id from members where user_id = auth.uid() and family_id is not null
  union select family_id from guardians where member_id in (select id from members where user_id = auth.uid())
$$;
create or replace function leads_team(p_team uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = p_team and team_role = 'leader'
                   and member_id in (select id from members where user_id = auth.uid()))
$$;

-- ---------------------------------------------------------------------------
-- Row-Level Security: nobody ever sees another church's rows.
-- ---------------------------------------------------------------------------
alter table churches enable row level security;
alter table families enable row level security;
alter table members enable row level security;
alter table memberships enable row level security;
alter table children enable row level security;
alter table guardians enable row level security;
alter table teams enable row level security;
alter table team_members enable row level security;
alter table events enable row level security;
alter table serving_schedules enable row level security;
alter table kids_rooms enable row level security;
alter table checkins enable row level security;
alter table donations enable row level security;
alter table stripe_events enable row level security;  -- no policies: the server's service key only
alter table invites enable row level security;
alter table church_docs enable row level security;

-- Churches: members read their own; admins edit it. Church search goes through the server.
create policy churches_read on churches for select using (id in (select my_church_ids()));
create policy churches_admin on churches for update using (has_role(id, 'admin')) with check (has_role(id, 'admin'));

-- Members: anyone in the church sees the directory (names for schedules); staff manage; you edit yourself.
create policy members_read on members for select using (church_id in (select my_church_ids()));
create policy members_staff on members for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy members_self on members for update using (user_id = auth.uid()) with check (user_id = auth.uid() and church_id in (select my_church_ids()));

-- Memberships: you see your own; admins see and manage the church's (approving joins, roles).
create policy memberships_self on memberships for select using (user_id = auth.uid());
create policy memberships_admin on memberships for all using (has_role(church_id, 'admin')) with check (has_role(church_id, 'admin'));

-- Families, children, guardians: staff and volunteers (check-in) see all; parents see their own family.
create policy families_read on families for select using (has_role(church_id, 'admin', 'staff', 'volunteer') or id in (select my_family_ids()));
create policy families_staff on families for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy families_own on families for update using (id in (select my_family_ids())) with check (id in (select my_family_ids()));
create policy children_read on children for select using (has_role(church_id, 'admin', 'staff', 'volunteer') or family_id in (select my_family_ids()));
create policy children_staff on children for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy children_own on children for all using (family_id in (select my_family_ids())) with check (family_id in (select my_family_ids()) and church_id in (select my_church_ids()));
create policy guardians_read on guardians for select using (has_role(church_id, 'admin', 'staff', 'volunteer') or family_id in (select my_family_ids()));
create policy guardians_staff on guardians for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy guardians_own on guardians for all using (family_id in (select my_family_ids())) with check (family_id in (select my_family_ids()) and church_id in (select my_church_ids()));

-- Teams: everyone in the church sees teams; staff manage them; leaders manage their own roster.
create policy teams_read on teams for select using (church_id in (select my_church_ids()));
create policy teams_staff on teams for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy team_members_read on team_members for select using (church_id in (select my_church_ids()));
create policy team_members_manage on team_members for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));

-- Services: everyone in the church sees them; staff manage them.
create policy events_read on events for select using (church_id in (select my_church_ids()));
create policy events_staff on events for all using (is_staff(church_id)) with check (is_staff(church_id));

-- Schedules: the church sees who serves when; staff and team leaders schedule; you confirm or decline your own.
create policy serving_read on serving_schedules for select using (church_id in (select my_church_ids()));
create policy serving_manage on serving_schedules for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));
create policy serving_own on serving_schedules for update using (member_id in (select my_member_ids())) with check (member_id in (select my_member_ids()));

-- Kids rooms and check-ins: staff and volunteers run check-in; parents see their own kids' check-ins.
create policy rooms_read on kids_rooms for select using (church_id in (select my_church_ids()));
create policy rooms_staff on kids_rooms for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy checkins_team on checkins for all using (has_role(church_id, 'admin', 'staff', 'volunteer')) with check (has_role(church_id, 'admin', 'staff', 'volunteer'));
create policy checkins_parent_read on checkins for select using (child_id in (select id from children where family_id in (select my_family_ids())));
create policy checkins_parent_in on checkins for insert with check (status = 'active' and church_id in (select my_church_ids()) and child_id in (select id from children where family_id in (select my_family_ids())));

-- Giving: you see your own gifts; admins see the church's. Only the server (webhooks) writes them.
create policy donations_own on donations for select using (member_id in (select my_member_ids()));
create policy donations_admin on donations for select using (has_role(church_id, 'admin'));

-- Invites and other church data.
create policy invites_admin on invites for all using (has_role(church_id, 'admin')) with check (has_role(church_id, 'admin'));
create policy docs_read on church_docs for select using (church_id in (select my_church_ids()));
create policy docs_write on church_docs for all using (has_role(church_id, 'admin', 'staff', 'volunteer')) with check (has_role(church_id, 'admin', 'staff', 'volunteer'));

-- ---------------------------------------------------------------------------
-- New sign-ins: someone invited by email is linked to their existing member record (no duplicate).
-- Anyone else signs up, finds their church and asks to join; a leader approves on the People page.
-- ---------------------------------------------------------------------------
create or replace function link_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare inv invites;
begin
  if new.email is null then return new; end if;
  select * into inv from invites
   where lower(email) = lower(new.email) and accepted_at is null and expires_at > now()
   order by created_at desc limit 1;
  if found then
    update members set user_id = new.id where id = inv.member_id and user_id is null;
    insert into memberships (user_id, church_id, member_id, role, status)
    values (new.id, inv.church_id, inv.member_id, inv.role, 'active')
    on conflict (user_id) do nothing;
    update invites set accepted_at = now() where id = inv.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function link_new_user();
