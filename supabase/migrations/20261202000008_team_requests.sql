-- Volunteers ask to join a serving team; the team's leader (or an admin) approves or declines.
create table team_requests (
  church_id uuid not null references churches (id) on delete cascade,
  member_id uuid not null,
  team text not null,                 -- the app's team id: a sign-up group (FOH, Usher...), 'kids' or 'band'
  created_at timestamptz not null default now(),
  primary key (member_id, team),
  foreign key (church_id, member_id) references members (church_id, id) on delete cascade
);
create index team_requests_church on team_requests (church_id, created_at);
alter table team_requests enable row level security;
create policy team_requests_own on team_requests for all
  using (member_id in (select my_member_ids()))
  with check (member_id in (select my_member_ids()) and church_id in (select my_church_ids()));
create policy team_requests_leaders on team_requests for all using (is_staff(church_id) or leads_any_team(church_id)) with check (is_staff(church_id) or leads_any_team(church_id));
