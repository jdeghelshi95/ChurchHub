-- Cell leaders reserving a room for their Bible study cell.

-- The weekdays cells can't book (0 is Sunday). Friday, Saturday and Sunday unless an admin changes it.
alter table churches add column cell_blocked_days int[] not null default '{5,6,0}';

create table room_bookings (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references churches (id) on delete cascade,
  room_id uuid not null,
  cell_id uuid not null,
  booked_by uuid references members (id) on delete set null,
  on_date date not null,
  start_time time not null,
  end_time time not null,
  expected int not null default 0 check (expected >= 0),
  series_id uuid,                               -- the same id on every date of a weekly booking
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (church_id, room_id) references rooms (church_id, id) on delete cascade,
  foreign key (church_id, cell_id) references cells (church_id, id) on delete cascade,
  check (end_time > start_time),
  check (end_time - start_time <= interval '2 hours'),
  check (extract(minute from start_time)::int % 30 = 0 and extract(minute from end_time)::int % 30 = 0
         and extract(second from start_time) = 0 and extract(second from end_time) = 0)
);
create index room_bookings_room_date on room_bookings (church_id, room_id, on_date);
create index room_bookings_cell on room_bookings (church_id, cell_id, on_date);

-- The rules hold whatever writes the row: a bookable room, an open weekday, room for everyone, and no overlap.
create function room_booking_check() returns trigger language plpgsql as $$
declare
  r rooms%rowtype;
  blocked int[];
begin
  select * into r from rooms where id = new.room_id;
  if r.id is null or not r.bookable then raise exception 'That space can''t be reserved for cells.' using errcode = 'P0001'; end if;
  select cell_blocked_days into blocked from churches where id = new.church_id;
  if extract(dow from new.on_date)::int = any (blocked) then raise exception 'Cells can''t reserve a space on that day of the week.' using errcode = 'P0001'; end if;
  if r.capacity > 0 and new.expected > r.capacity then raise exception 'That space holds % people.', r.capacity using errcode = 'P0001'; end if;
  -- One booking at a time per room and day, so two people saving at once can't both get the slot.
  perform pg_advisory_xact_lock(hashtext(new.room_id::text || new.on_date::text));
  if exists (select 1 from room_bookings b where b.room_id = new.room_id and b.on_date = new.on_date and b.id <> new.id and b.start_time < new.end_time and new.start_time < b.end_time) then
    raise exception 'That space is already reserved then.' using errcode = 'P0002';
  end if;
  return new;
end $$;
create trigger room_bookings_rules before insert or update on room_bookings for each row execute function room_booking_check();

alter table room_bookings enable row level security;
create policy room_bookings_read on room_bookings for select using (church_id in (select my_church_ids()));
create policy room_bookings_staff on room_bookings for all using (is_staff(church_id)) with check (is_staff(church_id));
