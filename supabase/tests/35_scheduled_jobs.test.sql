-- The scheduled jobs (D110): the notices for a reward and a season that end, old notifications,
-- lapsed requests and the reminder before an event. Each is told once, also when a job runs twice or
-- late, and a step that fails does not stop the others. Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- The leaderboard's notices as they are once it shows; 190_quiet_xp.test.sql has them hidden.
create or replace function private.leaderboard_shown() returns boolean language sql stable set search_path = '' as 'select true';

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '350000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- What person n has been told: "kind | title | body | screen", in order of title.
create function pg_temp.news(n integer) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' | ', x.kind, x.title, x.body, x.target ->> 'screen'), E'\n' order by x.title), 'nothing')
    from public.notifications x where x.user_id = pg_temp.uid(n)
$$;
-- "step error" of every step of a run that the job returns, the error left out when there is none.
create function pg_temp.daily() returns text language sql volatile as $$
  select string_agg(concat_ws(' ', step, error), ', ' order by id) from private.daily_job()
$$;
create function pg_temp.quarter() returns text language sql volatile as $$
  select coalesce(string_agg(concat_ws(' ', step, error), ', ' order by id), 'all well') from private.quarter_hour_job()
$$;
-- 3 pm in Lahore, so many days from today.
create function pg_temp.day(days integer) returns timestamptz language sql as $$
  select ((now() at time zone 'Asia/Karachi')::date + days + time '15:00') at time zone 'Asia/Karachi'
$$;
create function pg_temp.reward(n integer, person integer, days integer) returns void language sql as $$
  insert into public.rewards (id, user_id, brand_id, cafe_id, reward_text, created_at, expires_at)
  values (pg_temp.id('e2', n), pg_temp.uid(person), pg_temp.id('b1', 1), pg_temp.id('c1', 1),
          '6 punches = 1 free drink', pg_temp.day(days) - interval '90 days', pg_temp.day(days))
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '9230035000' || lpad(n::text, 2, '0') from generate_series(1, 12) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b1', 1), 'Job Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Job Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography,
   'Job Area', 'Jobtown', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista', 'barista');

-- The schedules -----------------------------------------------------------------------------
select lives_ok($$ select cron.schedule('commotion-quarter-hour', '*/15 * * * *', 'select private.quarter_hour_job()') $$,
  'the migration can schedule the second job again');
select results_eq($$ select jobname::text, schedule::text, active from cron.job where jobname like 'commotion-%' order by 1 $$,
  $$ values ('commotion-chat-clean', '38 19 * * *', true), ('commotion-community-pictures', '35 19 * * *', true), ('commotion-daily-cafe-scores', '21 19 * * *', true), ('commotion-daily-close-seasons', '15 19 * * *', true),
    ('commotion-daily-erase-accounts', '36 19 * * *', true), ('commotion-daily-erase-files', '39 19 * * *', true),
    ('commotion-daily-find-check-in-flags', '51 19 * * *', true), ('commotion-daily-find-flags', '33 19 * * *', true),
    ('commotion-daily-former-staff', '57 19 * * *', true),
    ('commotion-daily-old-check-ins', '48 19 * * *', true),
    ('commotion-daily-old-notifications', '24 19 * * *', true), ('commotion-daily-old-reports', '54 19 * * *', true),
    ('commotion-daily-open-month', '18 19 * * *', true), ('commotion-daily-removed-page-parts', '34 19 * * *', true),
    ('commotion-daily-rewards-ending', '0 7 * * *', true), ('commotion-daily-season-ending', '30 19 * * *', true),
    ('commotion-pushes', '* * * * *', true),
    ('commotion-quarter-hour', '*/15 * * * *', true), ('commotion-reward-digits', '*/10 * * * *', true),
    ('commotion-share-flags', '42 19 * * *', true) $$,
  'one schedule of each name');

-- A reward that ends --------------------------------------------------------------------------
-- 1: in 7 days, 2: the job missed a day, 3: not yet, 4: used, 5: undone, 6: over, 7: a deleted
-- account's, 8: every switch off, 9: tomorrow.
select pg_temp.reward(1, 1, 7), pg_temp.reward(2, 2, 6), pg_temp.reward(3, 3, 8), pg_temp.reward(4, 4, 7),
       pg_temp.reward(5, 5, 7), pg_temp.reward(6, 6, -1), pg_temp.reward(7, 7, 7), pg_temp.reward(8, 8, 7),
       pg_temp.reward(9, 9, 1);
update public.rewards set redeemed_at = now(), redeemed_cafe_id = pg_temp.id('c1', 1), redeemed_staff_id = pg_temp.id('f1', 1)
 where id = pg_temp.id('e2', 4);
update public.rewards set voided_at = now() where id = pg_temp.id('e2', 5);
update auth.users set raw_app_meta_data = '{"stands_in": true}' where id = pg_temp.uid(7);
insert into private.person_settings (user_id, punches, rewards, challenges, events, season)
values (pg_temp.uid(8), false, false, false, false, false);
delete from public.notifications;
insert into public.notifications (user_id, kind, title, body, source_key, created_at) values
  (pg_temp.uid(10), 'punches', 'Old', '', 'old', now() - interval '30 days'),
  (pg_temp.uid(10), 'punches', 'Recent', 'Kept.', 'recent', now() - interval '29 days');

select is(pg_temp.daily(), 'close_seasons, open_month, cafe_scores, old_notifications, rewards_ending, season_ending, find_flags, removed_page_parts, erase_accounts, erase_files, old_check_ins, find_check_in_flags, old_reports, former_staff',
  'every step of the daily job goes well');
select is(pg_temp.news(1), 'reward_ending | Your reward at Job Café ends in 7 days | 1 free drink. Get it at the counter. | reward',
  'a reward that ends in 7 days');
select is((select x.target ->> 'cafeId' from public.notifications x where x.user_id = pg_temp.uid(1)),
  pg_temp.id('c1', 1)::text, 'it opens the reward at its café');
select matches(pg_temp.news(2), 'ends in 6 days', 'a day late it says the days that are left');
select matches(pg_temp.news(9), 'ends in 1 day \|', 'and on the day before');
select is(pg_temp.news(3), 'nothing', 'not 8 days before');
select is(pg_temp.news(4), 'nothing', 'not for a reward already used');
select is(pg_temp.news(5), 'nothing', 'not for one taken back');
select is(pg_temp.news(6), 'nothing', 'not for one that is over');
select is(pg_temp.news(7), 'nothing', 'not for a deleted account');
select matches(pg_temp.news(8), 'ends in 7 days', 'the switches speak for the push: the list still says it');
select is((select s.rewards from private.person_settings s where s.user_id = pg_temp.uid(8)), false, 'and the switch stays off');
select is(pg_temp.news(10), 'punches | Recent | Kept.', 'a notification older than 30 days is gone, a newer one stays');

update public.rewards set expires_at = pg_temp.day(6) where id = pg_temp.id('e2', 1);
update public.notifications set read_at = now() where user_id = pg_temp.uid(1);
select pg_temp.daily();
select matches(pg_temp.news(1), '^reward_ending [^\n]* 7 days [^\n]*$', 'the next day''s run does not tell it again');
select isnt((select x.read_at from public.notifications x where x.user_id = pg_temp.uid(1)), null, 'or make it unread');

-- A season that ends ----------------------------------------------------------------------------
insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), private.season_for('Jobtown', now()), xp, now() + at
  from (values (1, 1400, interval '0'), (2, 70, interval '1 minute'), (3, 70, interval '2 minutes'),
               (4, 40, interval '0'), (5, 0, interval '0'), (8, 5, interval '0')) t(n, xp, at);
create function pg_temp.season_job(before interval) returns void language sql as $$
  select private.tell_season_ending(s.ends_at - before) from public.seasons s
   where s.id = private.season_for('Jobtown', now())
$$;
-- "October season", of the month it is.
create function pg_temp.season(words text) returns text language sql as $$
  select 'season | The ' || to_char(now() at time zone 'Asia/Karachi', 'FMMonth') || ' season ends ' || words || ' | leaderboard'
$$;
delete from public.notifications;
select pg_temp.season_job('2 days 1 minute');
select is(pg_temp.news(1), 'nothing', 'nothing 3 days before');
select pg_temp.season_job('47 hours 45 minutes');
select is(pg_temp.news(1), pg_temp.season('in 2 days | You are #1 with 1,400 XP.'), 'the season ends in 2 days');
select is(pg_temp.news(2), pg_temp.season('in 2 days | You are 1,330 XP behind #1.'), 'far behind, no number of coffees');
select is(pg_temp.news(3), pg_temp.season('in 2 days | You are level with #2. 1 coffee at a café with a punch card would move you up.'), 'level');
select is(pg_temp.news(4), pg_temp.season('in 2 days | You are 30 XP behind #3. 4 coffees at cafés with a punch card would move you up.'), 'close behind');
select is(pg_temp.news(5), 'nothing', 'nobody without XP in it');
select matches(pg_temp.news(8), 'ends in 2 days', 'the list says it with the season switch off');
select pg_temp.season_job('47 hours 45 minutes');
select pg_temp.season_job('23 hours 45 minutes');
select is((select count(*) from public.notifications where kind = 'season' and user_id in (select pg_temp.uid(n) from generate_series(1, 12) n)),
  5::bigint, 'once per person, also on the day after');
delete from public.notifications;
select pg_temp.season_job('23 hours 45 minutes');
select is(pg_temp.news(1), pg_temp.season('today | You are #1 with 1,400 XP.'), 'a day late, on its last day');
delete from public.notifications;
select pg_temp.season_job('0');
select is(pg_temp.news(1), 'nothing', 'nothing once it has ended');

-- Every 15 minutes: lapsed requests, and the reminder ----------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Job Readers', 'job-readers-35', 'Book circle', 'Books', 'Job Area', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(12), 'organiser', 'Organiser'),
  (pg_temp.id('a1', 1), pg_temp.uid(11), 'co-host', 'Co-host');
-- 1: soon, 2: later, 3: cancelled, 4: started, 5: asked and not answered, 6: asked just now,
-- 7: soon, and the job is late, 8: on, with a new time not answered, 9 and 10: one repeating proposal
-- not answered, 11: lapsed days ago.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e1', n), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Job event ' || n, now() + s, now() + s + interval '2 hours', 8,
       st::public.event_status
  from (values (1, interval '3 hours', 'confirmed'), (2, interval '3 hours 1 minute', 'confirmed'),
               (3, interval '2 hours', 'cancelled'), (4, interval '0', 'confirmed'),
               (5, interval '5 days', 'requested'), (6, interval '5 days', 'requested'),
               (7, interval '1 hour', 'confirmed'), (8, interval '5 days', 'confirmed'),
               (9, interval '6 days', 'requested'), (10, interval '13 days', 'requested'),
               (11, interval '5 days', 'requested')) t(n, s, st);
update public.events set title = 'Job series', series_id = pg_temp.id('e1', 9) where id in (pg_temp.id('e1', 9), pg_temp.id('e1', 10));
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_at, answer_by)
select e.id, k, e.cafe_id, e.starts_at + move, e.ends_at + move, a - interval '48 hours', a
  from (values (5, 'new', now(), interval '0'), (6, 'new', now() + interval '1 minute', '0'), (8, 'change', now(), '1 day'),
               (9, 'new', now(), '0'), (10, 'new', now(), '0'), (11, 'new', now() - interval '2 days', '0')) t(n, k, a, move) join public.events e on e.id = pg_temp.id('e1', n);
insert into public.event_rsvps (event_id, user_id, status, queued_at, updated_at)
select pg_temp.id('e1', e), pg_temp.uid(p), st::public.rsvp_status, case st when 'waitlist' then now() end, now() - ago
  from (values (1, 1, 'going', interval '1 day'), (2, 2, 'going', interval '1 day'), (3, 3, 'going', interval '1 day'),
               (4, 4, 'going', interval '1 day'), (1, 5, 'waitlist', interval '1 day'), (1, 6, 'cancelled', interval '1 day'),
               (1, 8, 'going', interval '1 day'), (7, 9, 'going', interval '1 day'), (7, 10, 'going', interval '1 hour'),
               (8, 2, 'going', interval '1 day')) t(e, p, st, ago);
delete from public.notifications;

select is(pg_temp.quarter(), 'all well', 'the 15-minute job goes well');
select is(pg_temp.news(1), 'event | Job Readers at Job Café, '
    || split_part(private.when_text(now() + interval '3 hours'), ', ', 2) || ' | You have a place at Job event 1. | event',
  'a reminder 3 hours before');
select is((select x.target ->> 'eventId' from public.notifications x where x.user_id = pg_temp.uid(1)),
  pg_temp.id('e1', 1)::text, 'it opens the event');
select is(pg_temp.news(2), 'nothing', 'not earlier');
select is(pg_temp.news(3), 'nothing', 'not for a cancelled event');
select is(pg_temp.news(4), 'nothing', 'not once it has started');
select is(pg_temp.news(5), 'nothing', 'not on the waitlist');
select is(pg_temp.news(6), 'nothing', 'not for who cancelled');
select matches(pg_temp.news(8), '^event ', 'the list says it with the events switch off');
select matches(pg_temp.news(9), '^event ', 'a job that comes late still tells it');
select is(pg_temp.news(10), 'nothing', 'not for who got a place in the last 3 hours');
select is((select status::text from public.events where id = pg_temp.id('e1', 5)), 'lapsed', 'a request unanswered for 48 hours lapses');
select is((select status from public.event_requests where event_id = pg_temp.id('e1', 5)), 'lapsed', 'so does its row');
select is((select status::text from public.events where id = pg_temp.id('e1', 6)), 'requested', 'one still in time does not');
select is(pg_temp.news(12), (select string_agg('organiser | The request for ' || t
    || ' has lapsed | Job Café did not answer in time. Try another time or another café. | organiser', E'\n' order by t)
    from unnest(array['Job event 5', 'Job event 8', 'Job series']) t),
  'the organiser is told once per request, a repeating one once, and not of one that lapsed days ago');
select is(pg_temp.news(11), pg_temp.news(12), 'so is the co-host');
select is((select status::text || ' ' || (starts_at = now() + interval '5 days') from public.events where id = pg_temp.id('e1', 8)),
  'confirmed true', 'an event whose new time lapsed stands as it was');

create temporary table before as select n.id, n.source_key from public.notifications n;
select is(pg_temp.quarter(), 'all well', 'a second run goes well');
select results_eq('select n.id, n.source_key from public.notifications n order by 1', 'select id, source_key from before order by 1',
  'and tells nobody anything');
-- Rows this test wrote itself: a schedule that runs in the middle has its own, and those are committed.
select is((select count(*) from private.daily_job_log where step in ('lapse_requests', 'events_soon') and pg_xact_status(xmin::text::xid8) = 'in progress'), 0::bigint,
  'runs that go well leave no rows in the log');

-- A place in the last 3 hours -----------------------------------------------------------------------
-- 12 is full, with 5 on its waitlist. 13 needs approval, and 6 asks.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e1', n), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Job event ' || n, now() + interval '2 hours',
       now() + interval '4 hours', 4, 'confirmed', who
  from (values (12, 'open'), (13, 'women')) t(n, who);
insert into public.event_rsvps (event_id, user_id, status, queued_at, updated_at)
select pg_temp.id('e1', e), pg_temp.uid(p), st::public.rsvp_status, case st when 'waitlist' then now() end, now() - interval '1 day'
  from (values (12, 1, 'going'), (12, 2, 'going'), (12, 3, 'going'), (12, 4, 'going'), (12, 5, 'waitlist'), (13, 6, 'pending')) t(e, p, st);
delete from public.notifications;
create function pg_temp.login(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true)
$$;
select pg_temp.login(1);
select public.rsvp_cancel(pg_temp.id('e1', 12));
select is(pg_temp.news(5), 'event | You have a place at Job event 12 | A place opened. You are going. | event',
  'a place from the waitlist 2 hours before is told');
select pg_temp.login(12);
select public.answer_join_request(pg_temp.id('e1', 13), pg_temp.uid(6), 'approve');
select is(pg_temp.news(6), 'event | You are going to Job event 13 | ' || private.when_text(now() + interval '2 hours') || ' at Job Café. | event',
  'so is the organiser''s yes');
select set_config('request.jwt.claims', '', true);
select is(pg_temp.quarter(), 'all well', 'the job runs after both');
select is((select count(*) from public.notifications where user_id in (pg_temp.uid(5), pg_temp.uid(6))), 2::bigint, 'and adds no reminder');

-- A step fails ---------------------------------------------------------------------------------
create or replace function public.lapse_event_requests() returns integer language plpgsql as $$
begin
  raise exception 'broken for the test' using errcode = 'P0001';
end $$;
create or replace function private.tell_rewards_ending() returns void language plpgsql as $$
begin
  raise exception 'broken for the test' using errcode = 'P0001';
end $$;
delete from public.notifications;
insert into public.notifications (user_id, kind, title, body, source_key, created_at)
values (pg_temp.uid(11), 'punches', 'Old', '', 'old', now() - interval '31 days');
select is(pg_temp.quarter(), 'lapse_requests P0001 broken for the test', 'lapsing fails');
select matches(pg_temp.news(1), '^event ', 'and the reminder still goes');
select is(pg_temp.daily(), 'close_seasons, open_month, cafe_scores, old_notifications, rewards_ending P0001 broken for the test, season_ending, find_flags, removed_page_parts, erase_accounts, erase_files, old_check_ins, find_check_in_flags, old_reports, former_staff',
  'the rewards'' step fails, the others go on');
select is(pg_temp.news(11), 'nothing', 'the old notification is gone');
select is((select count(*) from private.daily_job_log where error = 'P0001 broken for the test'), 2::bigint, 'both failures are in the log');

-- Who may run them --------------------------------------------------------------------------------
select is((select count(*) from unnest(array['private.daily_job()', 'private.quarter_hour_job()', 'private.tell_rewards_ending()',
    'private.tell_season_ending(timestamptz)', 'private.tell_events_soon()']) f, unnest(array['anon', 'authenticated']) r
  where has_function_privilege(r, f, 'execute')), 0::bigint, 'no client runs a job or a step');

select * from finish();
rollback;
