-- Ends finished services' check-ins every 15 minutes, so an old pickup code can never be used again.
-- Uses pg_cron on Supabase; skipped where pg_cron isn't available (the local test database).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('expire-checkins', '*/15 * * * *', 'select public.expire_checkins()');
  end if;
end $$;
