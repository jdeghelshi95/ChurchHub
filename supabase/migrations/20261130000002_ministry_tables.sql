-- Church Hub on Supabase: ministry data, each kind in its own table, fenced by church like everything else.
-- Availability and attendance, swaps, training guides, church settings, band songs and set lists,
-- and the kids ministry's parent chat, room materials and label settings.
-- DRAFT for review: not applied to any database yet.

create type answer as enum ('yes', 'no');
create type attendance_mark as enum ('present', 'late', 'missed', 'excused');
create type chat_sender as enum ('parent', 'staff');

-- ---------------------------------------------------------------------------
-- Serving: availability, attendance, swaps, guides
-- ---------------------------------------------------------------------------

-- "Can you serve this slot?" answers, one per person per slot.
create table availability_answers (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  event_id uuid not null,
  team_id uuid not null,
  position text not null default '',
  answer answer not null,
  note text not null default '',
  answered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, event_id, team_id, position),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade,
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade
);
create index availability_answers_church_event on availability_answers (church_id, event_id);

-- Days someone can't serve (available = false), or extra days they can (available = true).
create table member_availability (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  day date not null,
  available boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, day),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index member_availability_church_day on member_availability (church_id, day);

-- Who actually showed up for each slot.
create table attendance (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  event_id uuid not null,
  team_id uuid not null,
  position text not null default '',
  member_id uuid not null,
  mark attendance_mark not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, team_id, position),
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index attendance_church_member on attendance (church_id, member_id);

-- When someone can't make it and another volunteer is moved into their slot.
create table swaps (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  event_id uuid not null,
  team_id uuid not null,
  position text not null default '',
  from_member_id uuid,
  to_member_id uuid,
  last_resort boolean not null default false,  -- nobody free was a good fit
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade,
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade,
  foreign key (church_id, from_member_id) references members (church_id, id) on delete set null (from_member_id),
  foreign key (church_id, to_member_id) references members (church_id, id) on delete set null (to_member_id)
);
create index swaps_church_created on swaps (church_id, created_at desc);

-- How-to videos and notes for each team.
create table training_guides (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  team_id uuid not null,
  title text not null,
  video text not null default '',              -- YouTube id
  note text not null default '',
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade
);
create index training_guides_church_team on training_guides (church_id, team_id);

-- One row of settings per church.
create table church_settings (
  church_id uuid primary key references churches (id) on delete cascade,
  shirts_open boolean not null default true,   -- volunteers can pick a shirt size
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Band: songs, set lists, who plays
-- ---------------------------------------------------------------------------
create table songs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  team_id uuid not null,                       -- the band (worship) team that owns the song list
  title text not null,
  artist text not null default '',
  song_key text not null default '',
  bpm text not null default '',
  chart_link text not null default '',
  tab_link text not null default '',
  video text not null default '',              -- YouTube id
  notes text not null default '',
  chart_path text,                             -- uploaded chart in Supabase Storage: charts/<church_id>/<file>
  chart_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade,
  check (chart_link = '' or chart_link like 'https://%'),
  check (tab_link = '' or tab_link like 'https://%')
);
create index songs_church_title on songs (church_id, lower(title));

create table setlists (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  team_id uuid not null,
  event_id uuid not null,
  title text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, team_id) references teams (church_id, id) on delete cascade,
  foreign key (church_id, event_id) references events (church_id, id) on delete cascade
);
create index setlists_church_event on setlists (church_id, event_id);

create table setlist_songs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  setlist_id uuid not null,
  song_id uuid not null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (setlist_id, song_id),
  foreign key (church_id, setlist_id) references setlists (church_id, id) on delete cascade,
  foreign key (church_id, song_id) references songs (church_id, id) on delete cascade
);
create index setlist_songs_church on setlist_songs (church_id, setlist_id);

create table setlist_players (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  setlist_id uuid not null,
  member_id uuid not null,
  part text not null default '',               -- Keys, Bass, Vocals...
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (setlist_id, member_id),
  foreign key (church_id, setlist_id) references setlists (church_id, id) on delete cascade,
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index setlist_players_church_member on setlist_players (church_id, member_id);

-- ---------------------------------------------------------------------------
-- Kids ministry: parent chat, room materials, label settings
-- ---------------------------------------------------------------------------
create table kids_messages (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  family_id uuid not null,
  sender chat_sender not null,
  sender_name text not null default '',
  sent_by uuid references auth.users (id) on delete set null,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, family_id) references families (church_id, id) on delete cascade
);
create index kids_messages_church_family on kids_messages (church_id, family_id, created_at);

create table kids_materials (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  room_id uuid not null,
  title text not null,
  video text not null default '',
  link text not null default '',
  note text not null default '',
  added_by_name text not null default '',
  for_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, room_id) references kids_rooms (church_id, id) on delete cascade
);
create index kids_materials_church_room on kids_materials (church_id, room_id);

-- What goes on each child's sticker.
create table kids_label_settings (
  church_id uuid primary key references churches (id) on delete cascade,
  header text not null default '',
  footer text not null default '',
  show_age boolean not null default true,
  show_room boolean not null default true,
  show_allergy boolean not null default true,
  show_medical boolean not null default true,
  show_food boolean not null default true,
  show_parent boolean not null default false,
  show_date boolean not null default true,
  big_name boolean not null default false,
  tall boolean not null default false,
  label_size text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at on every new table
do $$
declare t text;
begin
  foreach t in array array['availability_answers','member_availability','attendance','swaps','training_guides',
    'church_settings','songs','setlists','setlist_songs','setlist_players','kids_messages','kids_materials',
    'kids_label_settings'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------------
alter table availability_answers enable row level security;
alter table member_availability enable row level security;
alter table attendance enable row level security;
alter table swaps enable row level security;
alter table training_guides enable row level security;
alter table church_settings enable row level security;
alter table songs enable row level security;
alter table setlists enable row level security;
alter table setlist_songs enable row level security;
alter table setlist_players enable row level security;
alter table kids_messages enable row level security;
alter table kids_materials enable row level security;
alter table kids_label_settings enable row level security;

-- Availability: you manage your own; staff and team leaders read the church's to build schedules.
create policy answers_own on availability_answers for all
  using (member_id in (select my_member_ids()))
  with check (member_id in (select my_member_ids()) and church_id in (select my_church_ids()));
create policy answers_leaders on availability_answers for select using (is_staff(church_id) or leads_team(team_id));
create policy days_own on member_availability for all
  using (member_id in (select my_member_ids()))
  with check (member_id in (select my_member_ids()) and church_id in (select my_church_ids()));
create policy days_leaders on member_availability for select using (is_staff(church_id) or leads_any_team(church_id));

-- Attendance: staff and the team's leaders mark it; you see your own.
create policy attendance_manage on attendance for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));
create policy attendance_own on attendance for select using (member_id in (select my_member_ids()));

-- Swaps: the church sees the log; staff and team leaders record them (the server records automatic ones).
create policy swaps_read on swaps for select using (church_id in (select my_church_ids()));
create policy swaps_manage on swaps for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));

-- Guides: everyone in the church reads them; staff and the team's leaders edit them.
create policy guides_read on training_guides for select using (church_id in (select my_church_ids()));
create policy guides_manage on training_guides for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));

-- Church settings and label settings: the church reads them; admins and staff change them.
create policy settings_read on church_settings for select using (church_id in (select my_church_ids()));
create policy settings_staff on church_settings for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy labels_read on kids_label_settings for select using (church_id in (select my_church_ids()));
create policy labels_staff on kids_label_settings for all using (is_staff(church_id)) with check (is_staff(church_id));

-- Band: the church sees songs and set lists; staff and band leaders edit them.
create policy songs_read on songs for select using (church_id in (select my_church_ids()));
create policy songs_manage on songs for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));
create policy setlists_read on setlists for select using (church_id in (select my_church_ids()));
create policy setlists_manage on setlists for all using (is_staff(church_id) or leads_team(team_id)) with check (is_staff(church_id) or leads_team(team_id));
create policy setlist_songs_read on setlist_songs for select using (church_id in (select my_church_ids()));
create policy setlist_songs_manage on setlist_songs for all
  using (is_staff(church_id) or leads_team((select team_id from setlists where id = setlist_id)))
  with check (is_staff(church_id) or leads_team((select team_id from setlists where id = setlist_id)));
create policy setlist_players_read on setlist_players for select using (church_id in (select my_church_ids()));
create policy setlist_players_manage on setlist_players for all
  using (is_staff(church_id) or leads_team((select team_id from setlists where id = setlist_id)))
  with check (is_staff(church_id) or leads_team((select team_id from setlists where id = setlist_id)));

-- Kids chat: the kids team (staff and volunteers) sees every family's thread; parents see and write in their own.
create policy chat_team on kids_messages for all
  using (has_role(church_id, 'admin', 'staff', 'volunteer'))
  with check (has_role(church_id, 'admin', 'staff', 'volunteer') and sender = 'staff');
create policy chat_parent_read on kids_messages for select using (family_id in (select my_family_ids()));
create policy chat_parent_write on kids_messages for insert
  with check (family_id in (select my_family_ids()) and church_id in (select my_church_ids()) and sender = 'parent' and sent_by = auth.uid());

-- Room materials: the church reads them; staff and team leaders add them.
create policy materials_read on kids_materials for select using (church_id in (select my_church_ids()));
create policy materials_manage on kids_materials for all using (is_staff(church_id) or leads_any_team(church_id)) with check (is_staff(church_id) or leads_any_team(church_id));

-- ---------------------------------------------------------------------------
-- Chart files: a private Supabase Storage bucket, one folder per church (charts/<church_id>/...).
-- Skipped where there is no Storage (the local test database).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('charts', 'charts', false) on conflict (id) do nothing;
    execute $p$create policy charts_read on storage.objects for select
      using (bucket_id = 'charts' and (storage.foldername(name))[1]::uuid in (select my_church_ids()))$p$;
    execute $p$create policy charts_write on storage.objects for all
      using (bucket_id = 'charts' and (is_staff(((storage.foldername(name))[1])::uuid) or leads_any_team(((storage.foldername(name))[1])::uuid)))
      with check (bucket_id = 'charts' and (is_staff(((storage.foldername(name))[1])::uuid) or leads_any_team(((storage.foldername(name))[1])::uuid)))$p$;
  end if;
end $$;
