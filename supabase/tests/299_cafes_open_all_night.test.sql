-- An event at a café that is open day and night may run past midnight (private.inside_cafe_hours).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
create function pg_temp.week(spans text) returns jsonb language sql as $$
  select jsonb_object_agg(d, spans::jsonb) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d
$$;
-- 1 January 2027 is a Friday. Times in Lahore.
create function pg_temp.fits(hours jsonb, starts text, ends text) returns boolean language sql as $$
  select private.inside_cafe_hours(hours, (starts || '+05')::timestamptz, (ends || '+05')::timestamptz)
$$;
create temporary table h as select pg_temp.week('[["00:00", "00:00"]]') as all_day, pg_temp.week('[["00:00", "24:00"]]') as to_24, pg_temp.week('[["09:00", "02:00"]]') as late, pg_temp.week('[["09:00", "23:00"]]') as day;
select ok(pg_temp.fits(all_day, '2027-01-01 22:00', '2027-01-02 01:00'), 'open day and night: 10 pm to 1 am') from h;
select ok(pg_temp.fits(to_24, '2027-01-01 22:00', '2027-01-02 01:00'), 'written until 24:00 the same') from h;
select ok(pg_temp.fits(all_day, '2027-01-03 23:00', '2027-01-04 02:00'), 'from Sunday to Monday') from h;
select ok(pg_temp.fits(all_day, '2027-01-01 00:00', '2027-01-02 00:00'), 'a whole day') from h;
select ok(pg_temp.fits(all_day - 'sat', '2027-01-01 22:00', '2027-01-02 00:00'), 'closed on Saturday: until midnight') from h;
select ok(not pg_temp.fits(all_day - 'sat', '2027-01-01 22:00', '2027-01-02 00:30'), 'and no longer') from h;
select ok(not pg_temp.fits(all_day - 'fri', '2027-01-01 22:00', '2027-01-02 01:00'), 'closed on Friday: not from Friday on') from h;
select ok(pg_temp.fits(late, '2027-01-01 22:00', '2027-01-02 02:00'), 'open until 2: until 2') from h;
select ok(not pg_temp.fits(late, '2027-01-01 22:00', '2027-01-02 02:30'), 'not over the hours it is closed') from h;
select ok(pg_temp.fits(late, '2027-01-02 00:30', '2027-01-02 01:30'), 'and after midnight by the hours of the day before') from h;
select ok(pg_temp.fits(day, '2027-01-01 21:00', '2027-01-01 23:00'), 'open until 11 pm: until 11 pm') from h;
select ok(not pg_temp.fits(day, '2027-01-01 21:00', '2027-01-02 01:00'), 'not past midnight, although it is open again the next day') from h;
select ok(pg_temp.fits(pg_temp.week('[["00:00", "02:00"], ["09:00", "00:00"]]'), '2027-01-01 22:00', '2027-01-02 02:00'), 'until midnight, and again from midnight to 2: one stretch');
select ok(not pg_temp.fits(pg_temp.week('[["09:00", "14:00"], ["16:00", "22:00"]]'), '2027-01-01 13:00', '2027-01-01 17:00'), 'a break is a break');
select ok(pg_temp.fits('{}', '2027-01-01 22:00', '2027-01-02 04:00') and not pg_temp.fits('{"mon": []}', '2027-01-01 22:00', '2027-01-01 23:00'), 'hours nobody knows stop nothing, and a café without hours that day is closed');
select * from finish();
rollback;
