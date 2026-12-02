-- Profiles keep first and last name apart (members already do), so people can be found and sorted by last name.
alter table profiles add column first_name text not null default '';
alter table profiles add column last_name text not null default '';
update profiles set
  first_name = split_part(trim(name), ' ', 1),
  last_name = trim(substr(trim(name), length(split_part(trim(name), ' ', 1)) + 1))
where name <> '';
create index members_church_last_name on members (church_id, lower(last_name), lower(first_name));
