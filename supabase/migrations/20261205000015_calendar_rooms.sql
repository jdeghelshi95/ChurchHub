-- The services calendar: rooms, weekly series with one-date changes, events and retreats, and which teams a date needs.

create table rooms (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null,
  location text not null default '',
  capacity int not null default 0,              -- 0 means no limit
  bookable boolean not null default true,       -- cells can reserve it
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);
create unique index rooms_church_name on rooms (church_id, lower(name));
insert into rooms (church_id, name, bookable, sort_order)
  select c.id, r.name, r.bookable, r.pos from churches c
  cross join (values ('Main Auditorium', false, 0), ('Casterline', true, 1), ('Cuarta, Space 1', true, 2), ('Cuarta, Space 2', true, 3)) as r (name, bookable, pos);

-- A weekly service time is a series: it repeats on its weekday from starts_on until `until` (either may be open).
alter table service_times add column kind text not null default 'service' check (kind in ('service', 'event'));
alter table service_times add column room_id uuid references rooms (id) on delete set null;
alter table service_times add column starts_on date;
alter table service_times add column until date;
alter table service_times add column teams text[] not null default '{}';
alter table service_times add column notes text not null default '';

-- One date of a series changed or skipped, without touching the series.
create table service_exceptions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  service_time_id uuid not null references service_times (id) on delete cascade,
  on_date date not null,
  skipped boolean not null default false,
  name text,
  start_time time,
  end_time time,
  notes text,
  teams text[],
  created_at timestamptz not null default now(),
  unique (service_time_id, on_date)
);

alter table church_events add column kind text not null default 'event' check (kind in ('service', 'event', 'retreat'));
alter table church_events add column room_id uuid references rooms (id) on delete set null;
alter table church_events add column teams text[] not null default '{}';
alter table church_events add column notes text not null default '';

-- A team is needed on a date. No headcount: the team's leader decides who serves and says how it's going.
-- key is 's:<series id>:<date>' for one date of a series, or 'e:<event id>'.
create table team_requirements (
  church_id uuid not null references churches (id) on delete cascade,
  key text not null,
  team text not null,
  on_date date not null,
  status text not null default 'needed' check (status in ('needed', 'in_progress', 'filled')),
  updated_by text not null default '',
  updated_at timestamptz not null default now(),
  primary key (church_id, key, team)
);
create index team_requirements_date on team_requirements (church_id, on_date);

-- Which of a day's services someone was marked at.
alter table service_attendance add column service_time_id uuid references service_times (id) on delete set null;

-- The usual week, for churches that haven't entered their service times yet.
insert into service_times (church_id, name, day_of_week, start_time, location, room_id)
  select c.id, s.name, s.day, s.start::time, 'Main Auditorium', (select id from rooms r where r.church_id = c.id and r.name = 'Main Auditorium')
  from churches c cross join (values ('Friday service', 5, '19:30'), ('Saturday service', 6, '19:00'), ('Sunday 8 AM', 0, '08:00'), ('Sunday 11 AM', 0, '11:00'), ('Sunday 2 PM', 0, '14:00'), ('Monday service', 1, '19:30')) as s (name, day, start)
  where not exists (select 1 from service_times t where t.church_id = c.id);

alter table rooms enable row level security;
alter table service_exceptions enable row level security;
alter table team_requirements enable row level security;
create policy rooms_read on rooms for select using (church_id in (select my_church_ids()));
create policy rooms_staff on rooms for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy service_exceptions_read on service_exceptions for select using (church_id in (select my_church_ids()));
create policy service_exceptions_staff on service_exceptions for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy team_requirements_read on team_requirements for select using (church_id in (select my_church_ids()));
create policy team_requirements_staff on team_requirements for all using (is_staff(church_id)) with check (is_staff(church_id));
