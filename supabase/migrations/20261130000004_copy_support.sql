-- Small additions so today's data moves over without losing anything.

-- Each church's local time, for service times and when pickup codes expire.
alter table churches add column timezone text not null default 'America/New_York';

-- The app role someone gets when they first sign in (admin, staff, volunteer or member).
-- Today's people don't have sign-ins yet; this keeps their access until they link one.
alter table members add column app_role church_role not null default 'member';

-- A child can be kept in one room whatever their age.
alter table children add column room_id uuid;
alter table children add foreign key (church_id, room_id) references kids_rooms (church_id, id) on delete set null (room_id);

-- Teams can be grouped by ministry (Production, Diaconado...). Each sign-up group is its own team,
-- since volunteers choose their serving days per group.
alter table teams add column ministry text not null default '';
alter table teams add column legacy_id text;
