-- The daily job (D110): a schedule for each step, ended seasons closed, the month open where nobody has been
-- scanned yet, scores brought up to date, the same result however often it runs, and a step that
-- fails on its own. Invented cities, so the seed plays no part.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('31000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c3100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- The first moment of the month `back` months ago, in Lahore.
create function pg_temp.starts(back integer) returns timestamptz language sql as $$
  select (date_trunc('month', now() at time zone 'Asia/Karachi') - make_interval(months => back))
         at time zone 'Asia/Karachi'
$$;
create function pg_temp.sid(c text, back integer) returns uuid language sql as $$
  select id from public.seasons where city = c and starts_at = pg_temp.starts(back)
$$;
-- "step error" of every step of a run, the error left out when there is none.
create function pg_temp.run() returns text language sql volatile as $$
  select string_agg(concat_ws(' ', step, error), ', ' order by id) from private.daily_job()
$$;
-- Everything the job writes in these cities, but for the time the scores were worked out.
create function pg_temp.state() returns jsonb language sql as $$
  select jsonb_build_object(
    'seasons', (select jsonb_agg(to_jsonb(s) order by s.id) from public.seasons s where s.city like 'Daily%'),
    'results', (select jsonb_agg(to_jsonb(r) order by r.season_id, r.user_id) from public.season_results r
                 where r.user_id in (pg_temp.uid(1), pg_temp.uid(2))),
    'scores', (select jsonb_agg(to_jsonb(k) - 'computed_at' order by k.cafe_id) from public.cafe_scores k
                where k.cafe_id = pg_temp.cafe(1)))
$$;

-- Dailytown has seasons three and one months ago, both still open: the job was off for months.
-- Dailyvale has a live café and nothing else.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230031000' || lpad(n::text, 2, '0') from generate_series(1, 5) n;
insert into public.brands (id, name, card_slots, reward_text) values
  ('b3100000-0000-4000-8000-000000000001', 'Daily Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), 'b3100000-0000-4000-8000-000000000001', 'Daily Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', c, st::public.cafe_status
  from (values (1, 'Dailytown', 'live'), (2, 'Dailyvale', 'live'), (3, 'Dailyford', 'paused')) t(n, c, st);
insert into public.cafe_staff (id, cafe_id, display_name, role)
values (pg_temp.cafe(1), pg_temp.cafe(1), 'Barista', 'barista');
select private.season_for('Dailytown', pg_temp.starts(b)) from (values (3), (1)) t(b);
insert into public.season_totals (user_id, season_id, xp, reached_at) values
  (pg_temp.uid(1), pg_temp.sid('Dailytown', 3), 40, pg_temp.starts(3)),
  (pg_temp.uid(1), pg_temp.sid('Dailytown', 1), 30, pg_temp.starts(1)),
  (pg_temp.uid(2), pg_temp.sid('Dailytown', 1), 70, pg_temp.starts(1));
-- Five 5s make 5.0. The stale 1.0 stands for a score worked out long ago.
with v as (
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window)
  select pg_temp.uid(n), pg_temp.cafe(1), pg_temp.cafe(1), 1, 31 from generate_series(1, 5) n
  returning id, user_id, cafe_id, created_at
)
insert into public.reviews (cafe_id, user_id, visit_id, visited_at, stars)
select cafe_id, user_id, id, created_at, 5 from v;
create function pg_temp.stale() returns void language sql as $$
  update public.cafe_scores set score = 1 where cafe_id = pg_temp.cafe(1)
$$;
create function pg_temp.score() returns numeric language sql as $$
  select round(score, 4) from public.cafe_scores where cafe_id = pg_temp.cafe(1)
$$;

-- The schedule -------------------------------------------------------------------
create function pg_temp.schedules() returns setof text language sql as $$
  select concat_ws(' | ', jobname, schedule, command, active) from cron.job where jobname like 'commotion-daily%' order by schedule
$$;
select results_eq('select * from pg_temp.schedules()', $$ values
  ('commotion-daily-rewards-ending | 0 7 * * * | select private.daily_step(''rewards_ending'') | t'),
  ('commotion-daily-close-seasons | 15 19 * * * | select private.daily_step(''close_seasons'') | t'),
  ('commotion-daily-open-month | 18 19 * * * | select private.daily_step(''open_month'') | t'),
  ('commotion-daily-cafe-scores | 21 19 * * * | select private.daily_step(''cafe_scores'') | t'),
  ('commotion-daily-old-notifications | 24 19 * * * | select private.daily_step(''old_notifications'') | t'),
  ('commotion-daily-season-ending | 30 19 * * * | select private.daily_step(''season_ending'') | t'),
  ('commotion-daily-find-flags | 33 19 * * * | select private.daily_step(''find_flags'') | t'),
  ('commotion-daily-removed-page-parts | 34 19 * * * | select private.daily_step(''removed_page_parts'') | t'),
  ('commotion-daily-erase-accounts | 36 19 * * * | select private.daily_step(''erase_accounts'') | t'),
  ('commotion-daily-erase-files | 39 19 * * * | select private.daily_step(''erase_files'') | t'),
  ('commotion-daily-old-check-ins | 48 19 * * * | select private.daily_step(''old_check_ins'') | t'),
  ('commotion-daily-find-check-in-flags | 51 19 * * * | select private.daily_step(''find_check_in_flags'') | t'),
  ('commotion-daily-old-reports | 54 19 * * * | select private.daily_step(''old_reports'') | t'),
  ('commotion-daily-former-staff | 57 19 * * * | select private.daily_step(''former_staff'') | t') $$,
  'each step in its own transaction, from 19:15 UTC, a quarter past midnight in Lahore, and the one that tells people something at noon');
select lives_ok($$ select cron.schedule('commotion-daily-open-month', '18 19 * * *', 'select private.daily_step(''open_month'')') $$,
  'the migration can schedule a step again');
select is((select count(*) from pg_temp.schedules()), 14::bigint, 'and there are still fourteen');

-- A run ---------------------------------------------------------------------------
select pg_temp.stale();
select is(pg_temp.run(), 'close_seasons, open_month, cafe_scores, old_notifications, rewards_ending, season_ending, find_flags, removed_page_parts, erase_accounts, erase_files, old_check_ins, find_check_in_flags, old_reports, former_staff', 'every step goes well');
select is((select count(*) from public.seasons where city = 'Dailytown' and closed_at is null and ends_at <= now() - interval '10 minutes'),
  0::bigint, 'after months of not running, every ended season is closed');
select results_eq($$ select user_id, rank, xp from public.season_results where season_id = pg_temp.sid('Dailytown', 1) order by rank $$,
  $$ values (pg_temp.uid(2), 1, 70), (pg_temp.uid(1), 2, 30) $$, 'last month''s places are frozen');
select is((select rank from public.season_results where season_id = pg_temp.sid('Dailytown', 3)), 1, 'and those of three months ago');
select isnt(pg_temp.sid('Dailytown', 0), null, 'this month is open');
select isnt(pg_temp.sid('Dailyvale', 0), null, 'also in a city where nobody has been scanned');
select is(pg_temp.sid('Dailyford', 0), null, 'not in a city with no live café');
select is(pg_temp.score(), 5.0000, 'a score that had gone stale is right again');
-- Rows this test wrote itself: a schedule that runs in the middle has its own, and those are committed.
select is((select count(*) from private.daily_job_log where error is null and step in ('close_seasons', 'open_month', 'cafe_scores')
            and pg_xact_status(xmin::text::xid8) = 'in progress'), 3::bigint, 'the log has a row for each step');
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
select lives_ok($$ select public.create_challenge('Dailyvale', 'new_cafes', '{"goal": 3}', 'Three new cafés', 'New cafés', 100) $$,
  'the team can make a challenge for the new month there');
select set_config('request.jwt.claims', '', true);

-- Again ---------------------------------------------------------------------------
create temporary table before as select pg_temp.state() as state;
select is(pg_temp.run(), 'close_seasons, open_month, cafe_scores, old_notifications, rewards_ending, season_ending, find_flags, removed_page_parts, erase_accounts, erase_files, old_check_ins, find_check_in_flags, old_reports, former_staff', 'a second run goes well');
select is(pg_temp.state(), (select state from before), 'and changes nothing');

-- One step fails -------------------------------------------------------------------
create or replace function private.close_seasons(p_at timestamptz) returns integer language plpgsql as $$
begin
  raise exception 'broken for the test' using errcode = 'P0001';
end $$;
update public.cafes set status = 'live' where id = pg_temp.cafe(3);
select pg_temp.stale();
select is(pg_temp.run(), 'close_seasons P0001 broken for the test, open_month, cafe_scores, old_notifications, rewards_ending, season_ending, find_flags, removed_page_parts, erase_accounts, erase_files, old_check_ins, find_check_in_flags, old_reports, former_staff', 'closing fails, the others go on');
select isnt(pg_temp.sid('Dailyford', 0), null, 'the month still opens in a new city');
select is(pg_temp.score(), 5.0000, 'and the scores are still brought up to date');
select is((select count(*) from private.daily_job_log where error = 'P0001 broken for the test'), 1::bigint, 'the failure is in the log');

-- The month after ------------------------------------------------------------------
-- Three months ahead, so that the date of the test plays no part. 00:18, when the step runs.
select private.open_month(pg_temp.starts(-3) - interval '47 hours 42 minutes');
select is(pg_temp.sid('Dailyvale', -3), null, 'the next month is not open two days before it starts');
select private.open_month(pg_temp.starts(-3) - interval '23 hours 42 minutes');
select isnt(pg_temp.sid('Dailyvale', -3), null, 'it opens on the last day of the month before');
select is((select ends_at from public.seasons where id = pg_temp.sid('Dailyvale', -3)), pg_temp.starts(-4), 'as a whole month');

-- Who may run it -------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'private.daily_job()', 'execute')
      and not has_function_privilege('authenticated', 'private.daily_job()', 'execute'), 'no client runs the job');
select ok(not has_function_privilege('anon', 'private.daily_step(text)', 'execute')
      and not has_function_privilege('authenticated', 'private.daily_step(text)', 'execute'), 'or one step of it');
select ok(not has_table_privilege('anon', 'private.daily_job_log', 'select')
      and not has_table_privilege('authenticated', 'private.daily_job_log', 'select'), 'or reads its log');
select ok(not has_function_privilege('authenticated', 'public.close_ended_seasons()', 'execute'), 'or closes a season');

select * from finish();
rollback;
