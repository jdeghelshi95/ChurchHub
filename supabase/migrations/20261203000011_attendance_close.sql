-- A service only counts toward absences once whoever took attendance finishes it, so nobody is flagged
-- while the roll is still being taken.
alter table events add column attendance_closed_at timestamptz;
create index events_attendance on events (church_id, service_date desc) where attendance_closed_at is not null;
