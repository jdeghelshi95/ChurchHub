-- The first church, so a new database (or a test one) always has it. The copy from the old database fills it in.
insert into churches (legacy_id, name, address, city, state, zip, tier, status)
values ('org_medes', 'Medes Church', '718 Central Ave', 'Plainfield', 'NJ', '07060', 'base', 'active')
on conflict (legacy_id) do nothing;

-- A profile's sign-in key: Church Hub's own sign-ins on this device are made with it, and changing it signs
-- the person out everywhere.
alter table profiles add column session_salt text not null default md5(random()::text || clock_timestamp()::text);
