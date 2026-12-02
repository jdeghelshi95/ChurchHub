-- A person's own details, given when they first sign in: a mobile number (required by the app) and, if they
-- choose, their address, which is used to show churches near them.
alter table profiles add column phone text not null default '';
alter table profiles add column address text not null default '';
alter table profiles add column city text not null default '';
alter table profiles add column state text not null default '';
alter table profiles add column zip text not null default '';
