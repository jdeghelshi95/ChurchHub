-- Households: asking another adult to join your family, and merging two profiles of the same person.

-- A request does nothing until the other person accepts it. An invite by email has no target until that person signs up.
create table family_link_requests (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  family_id uuid not null,
  requester_id uuid not null,
  target_id uuid,
  invite_email text,
  relationship text not null default 'spouse',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  expires_at timestamptz not null default now() + interval '14 days',
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (target_id is not null or invite_email is not null),
  foreign key (church_id, family_id) references families (church_id, id) on delete cascade,
  foreign key (church_id, requester_id) references members (church_id, id) on delete cascade,
  foreign key (church_id, target_id) references members (church_id, id) on delete cascade
);
create index family_link_requests_target on family_link_requests (church_id, target_id, status);
create index family_link_requests_family on family_link_requests (church_id, family_id, status);
create unique index family_link_requests_once on family_link_requests (family_id, target_id) where status = 'pending' and target_id is not null;

-- A merged profile is never deleted: it is hidden (legacy_id cleared) and points at the profile that was kept.
alter table members add column merged_into_id uuid references members (id) on delete set null;

create table member_merges (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  kept_member_id uuid not null references members (id) on delete cascade,
  merged_member_id uuid not null references members (id) on delete cascade,
  merged_by text not null default '',
  snapshot jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index member_merges_church on member_merges (church_id, created_at desc);

alter table family_link_requests enable row level security;
alter table member_merges enable row level security;
create policy family_link_requests_mine on family_link_requests for select using (
  is_staff(church_id)
  or requester_id in (select id from members where user_id = auth.uid())
  or target_id in (select id from members where user_id = auth.uid()));
create policy family_link_requests_staff on family_link_requests for all using (is_staff(church_id)) with check (is_staff(church_id));
create policy member_merges_staff on member_merges for all using (is_staff(church_id)) with check (is_staff(church_id));

-- Moves one column's rows from one record to another. A row that would repeat one the kept record already has
-- (the same team twice, say) is dropped instead.
create function repoint_column(tbl regclass, col name, kept uuid, merged uuid) returns int language plpgsql as $$
declare
  r record;
  moved int := 0;
begin
  for r in execute format('select ctid from %s where %I = $1', tbl, col) using merged loop
    begin
      execute format('update %s set %I = $1 where ctid = $2', tbl, col) using kept, r.ctid;
      moved := moved + 1;
    exception when unique_violation or check_violation or exclusion_violation then
      execute format('delete from %s where ctid = $1', tbl) using r.ctid;
    end;
  end loop;
  return moved;
end $$;

-- Does that for every table with a foreign key to `target`.
create function repoint_rows(target regclass, kept uuid, merged uuid) returns int language plpgsql as $$
declare
  fk record;
  moved int := 0;
begin
  for fk in
    select c.conrelid::regclass as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute ta on ta.attrelid = c.confrelid and ta.attname = 'id' and ta.attnum = any (c.confkey)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[array_position(c.confkey, ta.attnum)]
    where c.contype = 'f' and c.confrelid = target
    group by 1, 2
  loop
    moved := moved + repoint_column(fk.tbl, fk.col, kept, merged);
  end loop;
  return moved;
end $$;
revoke all on function repoint_column(regclass, name, uuid, uuid) from public;
revoke all on function repoint_rows(regclass, uuid, uuid) from public;
