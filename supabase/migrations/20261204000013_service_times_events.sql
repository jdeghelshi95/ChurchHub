-- What the Home screen shows: the church's weekly service times and its upcoming events.
create table service_times (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null default 'Service',
  day_of_week int not null check (day_of_week between 0 and 6),   -- 0 is Sunday
  start_time time not null,
  end_time time,
  language text not null default '',
  location text not null default '',
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_times_church on service_times (church_id, day_of_week, start_time);

-- `events` holds one service per date for schedules and attendance; these are the church's calendar events.
create table church_events (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text not null default '',
  description text not null default '',
  image_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index church_events_church on church_events (church_id, starts_at);

alter table service_times enable row level security;
alter table church_events enable row level security;
create policy service_times_read on service_times for select using (church_id in (select my_church_ids()));
create policy service_times_staff on service_times for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy church_events_read on church_events for select using (church_id in (select my_church_ids()));
create policy church_events_staff on church_events for all using (is_staff(church_id)) with check (is_staff(church_id));
