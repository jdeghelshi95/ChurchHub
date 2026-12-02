-- Discipleship and care: extra roles, fuller member profiles, cells and weekly reports, sermons, milestones and
-- Encounter retreats, per-service attendance with absence tracking, assigned leaders, follow-up notes,
-- notifications, and an audit trail. Everything carries church_id and Row-Level Security like the rest.

create type milestone_kind as enum ('baptism', 'encounter', 'leadership_class');
create type milestone_status as enum ('registered', 'completed');
create type attendance_status as enum ('present', 'excused');
create type absence_state as enum ('ok', 'watch', 'absent');
create type leader_kind as enum ('cell', 'team', 'pastor');
create type contact_method as enum ('called', 'texted', 'visited', 'other');

-- ----- Roles beyond admin / staff / volunteer / member (a person can hold several) -----
create table member_roles (
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  role text not null check (role in ('pastor', 'finance_admin')),
  created_at timestamptz not null default now(),
  primary key (member_id, role),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index member_roles_church on member_roles (church_id, role);

-- ----- Member profile -----
alter table members add column photo_path text;
alter table members add column birthdate date;
alter table members add column address text not null default '';
alter table members add column city text not null default '';
alter table members add column state text not null default '';
alter table members add column zip text not null default '';
-- Which kinds of service this person is expected at ('sunday_am', 'midweek'...). Empty means every service.
alter table members add column expected_services text[] not null default '{}';

-- ----- Cells -----
create table cells (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null,
  meets text not null default '',              -- "Thursdays 7pm, the Lopez home"
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  unique (church_id, name)
);
create table cell_members (
  church_id uuid not null references churches (id) on delete cascade,
  cell_id uuid not null,
  member_id uuid not null,
  role team_role not null default 'member',    -- leader or member
  created_at timestamptz not null default now(),
  primary key (cell_id, member_id),
  foreign key (church_id, cell_id) references cells (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index cell_members_member on cell_members (church_id, member_id);

-- The cell leader's weekly report: who came, guests, and the offering collected.
create table cell_reports (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  cell_id uuid not null,
  week_of date not null,
  guests int not null default 0 check (guests >= 0),
  offering_cents int not null default 0 check (offering_cents >= 0),
  notes text not null default '',
  submitted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cell_id, week_of),
  unique (church_id, id),
  foreign key (church_id, cell_id) references cells (church_id, id) on delete cascade
);
create table cell_attendance (
  church_id uuid not null references churches (id) on delete cascade,
  report_id uuid not null,
  member_id uuid not null,
  present boolean not null,
  primary key (report_id, member_id),
  foreign key (church_id, report_id) references cell_reports (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index cell_attendance_member on cell_attendance (church_id, member_id);

-- The weekly sermon and its study material, for cell leaders to prepare from.
create table sermons (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  week_of date not null,
  title text not null,
  scripture text not null default '',
  video text not null default '',
  study text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, week_of)
);

-- ----- Growth path: baptism, Encounter, leadership class -----
create table milestones (
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  kind milestone_kind not null,
  status milestone_status not null default 'completed',
  on_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (member_id, kind),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index milestones_church on milestones (church_id, kind, status);

create table encounter_events (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  location text not null default '',
  capacity int not null default 0,             -- 0 means no limit
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  check (ends_on >= starts_on)
);
create table encounter_registrations (
  church_id uuid not null references churches (id) on delete cascade,
  event_id uuid not null,
  member_id uuid not null,
  attended boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (event_id, member_id),
  foreign key (church_id, event_id) references encounter_events (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);

-- ----- Service attendance and absences -----
-- Each service is its own event; its kind says which members are expected ('sunday_am', 'sunday_pm', 'midweek', 'special').
alter table events add column service_kind text not null default 'sunday_am';
alter table events add column takes_attendance boolean not null default false;

create table service_attendance (
  church_id uuid not null references churches (id) on delete cascade,
  event_id uuid not null,
  member_id uuid not null,
  status attendance_status not null default 'present',
  marked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, member_id),
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index service_attendance_member on service_attendance (church_id, member_id);

-- Where each member stands now: their run of missed services and whether they're on watch or absent.
create table absence_status (
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid primary key,
  state absence_state not null default 'ok',
  missed_in_a_row int not null default 0,
  last_attended date,
  since date,                                   -- when the current run of misses began
  updated_at timestamptz not null default now(),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index absence_status_church on absence_status (church_id, state);
-- Past runs, kept after the member returns ("Missed 4 services, returned Dec 1").
create table absence_history (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  missed int not null,
  started_on date,
  returned_on date not null,
  created_at timestamptz not null default now(),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index absence_history_member on absence_history (church_id, member_id, returned_on desc);

-- ----- Assigned leaders, follow-up and notifications -----
create table leader_assignments (
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  leader_id uuid not null,
  kind leader_kind not null,
  created_at timestamptz not null default now(),
  primary key (member_id, leader_id, kind),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade,
  foreign key (church_id, leader_id) references members (church_id, id) on delete cascade
);
create index leader_assignments_leader on leader_assignments (church_id, leader_id);

create table follow_up_notes (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  author_id uuid,
  method contact_method not null,
  note text not null default '',
  on_date date not null default current_date,
  created_at timestamptz not null default now(),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade,
  foreign key (church_id, author_id) references members (church_id, id) on delete set null (author_id)
);
create index follow_up_member on follow_up_notes (church_id, member_id, on_date desc);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  recipient_id uuid not null,
  about_id uuid,
  kind text not null,                           -- 'absent', 'returned', 'team_request'...
  body text not null,
  emailed_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (church_id, recipient_id) references members (church_id, id) on delete cascade,
  foreign key (church_id, about_id) references members (church_id, id) on delete cascade
);
create index notifications_recipient on notifications (church_id, recipient_id, created_at desc);

-- Attendance colours: the rolling window and thresholds, editable by admins.
alter table church_settings add column attendance_weeks int not null default 8;
alter table church_settings add column green_percent int not null default 75;
alter table church_settings add column yellow_percent int not null default 50;

-- Who changed giving, check-in and attendance records, and when.
create table audit_log (
  id bigint generated always as identity primary key,
  church_id uuid not null references churches (id) on delete cascade,
  actor_user uuid references auth.users (id) on delete set null,
  actor_name text not null default '',
  action text not null,
  entity text not null,
  entity_id text not null default '',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_church on audit_log (church_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['cells', 'cell_reports', 'sermons', 'milestones', 'encounter_events', 'service_attendance'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ----- Who can see what -----
create or replace function has_extra_role(p_church uuid, p_role text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from member_roles r join members m on m.id = r.member_id
                 where r.church_id = p_church and r.role = p_role and m.user_id = auth.uid())
$$;
-- Pastors, admins and staff see the whole church.
create or replace function sees_all(p_church uuid) returns boolean language sql stable as $$
  select is_staff(p_church) or has_extra_role(p_church, 'pastor')
$$;
create or replace function leads_cell(p_cell uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cell_members where cell_id = p_cell and role = 'leader' and member_id in (select id from members where user_id = auth.uid()))
$$;
-- The members a leader is responsible for: their cell, their team, or assigned to them.
create or replace function in_my_care(p_member uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cell_members c where c.member_id = p_member and leads_cell(c.cell_id))
      or exists (select 1 from team_members t where t.member_id = p_member and leads_team(t.team_id))
      or exists (select 1 from leader_assignments a where a.member_id = p_member and a.leader_id in (select id from members where user_id = auth.uid()))
$$;

alter table member_roles enable row level security;
alter table cells enable row level security;
alter table cell_members enable row level security;
alter table cell_reports enable row level security;
alter table cell_attendance enable row level security;
alter table sermons enable row level security;
alter table milestones enable row level security;
alter table encounter_events enable row level security;
alter table encounter_registrations enable row level security;
alter table service_attendance enable row level security;
alter table absence_status enable row level security;
alter table absence_history enable row level security;
alter table leader_assignments enable row level security;
alter table follow_up_notes enable row level security;
alter table notifications enable row level security;
alter table audit_log enable row level security;

create policy member_roles_read on member_roles for select using (church_id in (select my_church_ids()));
create policy member_roles_admin on member_roles for all using (has_role(church_id, 'admin')) with check (has_role(church_id, 'admin'));

create policy cells_read on cells for select using (church_id in (select my_church_ids()));
create policy cells_manage on cells for all using (sees_all(church_id)) with check (sees_all(church_id));
create policy cell_members_read on cell_members for select using (sees_all(church_id) or leads_cell(cell_id) or member_id in (select my_member_ids()));
create policy cell_members_manage on cell_members for all using (sees_all(church_id)) with check (sees_all(church_id));
create policy cell_reports_rw on cell_reports for all using (sees_all(church_id) or leads_cell(cell_id)) with check (sees_all(church_id) or leads_cell(cell_id));
create policy cell_attendance_rw on cell_attendance for all
  using (sees_all(church_id) or leads_cell((select cell_id from cell_reports where id = report_id)))
  with check (sees_all(church_id) or leads_cell((select cell_id from cell_reports where id = report_id)));
create policy cell_attendance_own on cell_attendance for select using (member_id in (select my_member_ids()));

create policy sermons_read on sermons for select using (church_id in (select my_church_ids()));
create policy sermons_manage on sermons for all using (sees_all(church_id)) with check (sees_all(church_id));

create policy milestones_read on milestones for select using (sees_all(church_id) or in_my_care(member_id) or member_id in (select my_member_ids()));
create policy milestones_manage on milestones for all using (sees_all(church_id)) with check (sees_all(church_id));
create policy encounter_read on encounter_events for select using (church_id in (select my_church_ids()));
create policy encounter_manage on encounter_events for all using (sees_all(church_id)) with check (sees_all(church_id));
create policy encounter_reg_own on encounter_registrations for all
  using (member_id in (select my_member_ids())) with check (member_id in (select my_member_ids()) and attended = false);
create policy encounter_reg_manage on encounter_registrations for all using (sees_all(church_id)) with check (sees_all(church_id));

create policy service_attendance_read on service_attendance for select using (sees_all(church_id) or in_my_care(member_id) or member_id in (select my_member_ids()));
create policy service_attendance_manage on service_attendance for all using (sees_all(church_id) or in_my_care(member_id)) with check (sees_all(church_id) or in_my_care(member_id));
create policy absence_read on absence_status for select using (sees_all(church_id) or in_my_care(member_id) or member_id in (select my_member_ids()));
create policy absence_history_read on absence_history for select using (sees_all(church_id) or in_my_care(member_id) or member_id in (select my_member_ids()));

create policy leaders_read on leader_assignments for select using (sees_all(church_id) or leader_id in (select my_member_ids()) or member_id in (select my_member_ids()));
create policy leaders_admin on leader_assignments for all using (has_role(church_id, 'admin')) with check (has_role(church_id, 'admin'));

-- Follow-up notes are for leaders, never the member they're about.
create policy follow_up_rw on follow_up_notes for all using (sees_all(church_id) or in_my_care(member_id)) with check (sees_all(church_id) or in_my_care(member_id));
create policy notifications_own on notifications for select using (recipient_id in (select my_member_ids()));
create policy notifications_read_mark on notifications for update using (recipient_id in (select my_member_ids())) with check (recipient_id in (select my_member_ids()));
create policy audit_admin on audit_log for select using (has_role(church_id, 'admin'));

-- Giving: Finance Admins see the church's giving too (members still see only their own).
create policy donations_finance on donations for select using (has_extra_role(church_id, 'finance_admin'));
