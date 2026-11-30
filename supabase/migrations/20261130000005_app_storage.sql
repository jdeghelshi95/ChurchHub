-- What the app needs to keep everything it does today in these tables, now that Supabase is its only database.

-- Churches: a stamp open pages watch, so they reload only when something changed.
alter table churches add column version bigint not null default 0;

-- Members: list order, the old member number (shown on People), and a key their sign-in is made with
-- (changed when their sign-in is unlinked, which signs them out).
alter table members add column number text not null default '';
alter table members add column position int not null default 0;
alter table members add column session_salt text not null default md5(random()::text || clock_timestamp()::text);

-- Someone taken off a team keeps their past schedule; they just stop being offered for it.
alter table team_members add column active boolean not null default true;

-- The same person can't be put in two slots of one team at one service is checked by the app, not here.
drop index if exists serving_once_per_service;

-- Services: one per date per church. main_schedule marks the dates on the monthly volunteer schedule,
-- kids_planned the dates the Kids Team has planned.
alter table events add column service_date date;
update events e set service_date = (e.starts_at at time zone c.timezone)::date from churches c where c.id = e.church_id;
alter table events alter column service_date set not null;
-- A service added with only a start time gets its date from it, in the church's time zone.
create or replace function set_service_date() returns trigger language plpgsql as $$
begin
  if new.service_date is null then
    new.service_date := (new.starts_at at time zone coalesce((select timezone from churches where id = new.church_id), 'America/New_York'))::date;
  end if;
  return new;
end $$;
create trigger events_service_date before insert on events for each row execute function set_service_date();
alter table events add constraint events_one_per_day unique (church_id, service_date);
alter table events add column main_schedule boolean not null default false;
alter table events add column kids_planned boolean not null default false;

-- Each month of the volunteer schedule, and whether it's posted.
create table schedule_months (
  church_id uuid not null references churches (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  live boolean not null default false,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (church_id, month)
);
create trigger schedule_months_updated before update on schedule_months for each row execute function set_updated_at();
alter table schedule_months enable row level security;
create policy months_read on schedule_months for select using (church_id in (select my_church_ids()));
create policy months_staff on schedule_months for all using (is_staff(church_id)) with check (is_staff(church_id));
update events set main_schedule = true where exists (select 1 from serving_schedules s join teams t on t.id = s.team_id where s.event_id = events.id and t.ministry in ('Production', 'Diaconado'));
insert into schedule_months (church_id, month, live, posted_at)
  select church_id, to_char(service_date, 'YYYY-MM'), bool_or(published), max(published_at) from events where main_schedule group by 1, 2
  on conflict do nothing;

-- The app's own ids for these records, so links between them keep working.
alter table kids_rooms add column legacy_id text;
alter table guardians add column legacy_id text;
alter table training_guides add column legacy_id text;
alter table songs add column legacy_id text;
alter table songs add column chart_file_id text;
alter table setlists add column legacy_id text;
alter table kids_materials add column legacy_id text;
update kids_rooms set legacy_id = lower(regexp_replace(name, '\W', '', 'g')) where legacy_id is null;

-- Families: the parent's number, colour theme, who added them at the desk, and their sign-in key.
alter table families add column phone text not null default '';
alter table families add column theme text not null default '';
alter table families add column made_by text not null default '';
alter table families add column session_salt text not null default md5(random()::text || clock_timestamp()::text);
update families f set phone = coalesce((select g.phone from guardians g where g.family_id = f.id and g.relationship = 'parent' and g.phone is not null limit 1), '');
create index families_church_phone on families (church_id, phone);

-- Children: what they drink from a bottle, kept apart from food.
alter table children add column bottle text not null default '';

-- "Your child is ready" reminders sent to a family at a service.
create table pickup_reminders (
  church_id uuid not null references churches (id) on delete cascade,
  event_id uuid not null,
  family_id uuid not null,
  sent_at timestamptz not null default now(),
  sent_by_name text not null default '',
  primary key (event_id, family_id),
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  foreign key (church_id, family_id) references families (church_id, id) on delete cascade
);
alter table pickup_reminders enable row level security;
create policy reminders_team on pickup_reminders for all using (has_role(church_id, 'admin', 'staff', 'volunteer')) with check (has_role(church_id, 'admin', 'staff', 'volunteer'));
create policy reminders_parent on pickup_reminders for select using (family_id in (select my_family_ids()));

-- Joining a church: what someone asked to join as, and when. A declined request is kept so it isn't asked again.
alter type membership_status add value if not exists 'declined';
alter table memberships add column requested_as text not null default 'volunteer' check (requested_as in ('volunteer', 'parent'));
alter table memberships add column family_id uuid;
alter table memberships add foreign key (church_id, family_id) references families (church_id, id) on delete set null (family_id);

-- A person's name as they gave it when signing up.
create table profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on profiles for each row execute function set_updated_at();
alter table profiles enable row level security;
create policy profiles_own on profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The family a member signs in for counts as theirs.
create or replace function my_family_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select family_id from members where user_id = auth.uid() and family_id is not null
  union select family_id from guardians where member_id in (select id from members where user_id = auth.uid())
  union select family_id from memberships where user_id = auth.uid() and status = 'active' and family_id is not null
$$;

-- Check-ins: when the child's label printed, and a request for their parent (a diaper change, say) and its history.
alter table checkins add column printed_at timestamptz;
alter table checkins add column care jsonb;
alter table checkins add column care_log jsonb not null default '[]'::jsonb;
