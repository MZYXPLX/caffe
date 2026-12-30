-- The Leaderboard hidden (20270117110000_quiet_xp.sql): a person is told nothing about XP, challenges or
-- seasons, while all of it is counted as before. Then the switch goes on and the notices are back.
-- Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '019000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- What person n was told since the last look: "kind | title | body | screen", in order. Then gone.
create function pg_temp.news(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(concat_ws(' | ', x.kind, x.title, x.body, x.target ->> 'screen'), E'\n' order by x.id), 'nothing')
    into r from public.notifications x where x.user_id = pg_temp.uid(n);
  delete from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.id('d1', n)
$$;
create function pg_temp.rec(n integer, drinks integer, step integer, e integer default null) returns uuid language sql as $$
  select (public.staff_record_visit('tok-190', pg_temp.pass(n, step), drinks, pg_temp.id('e1', e)) ->> 'visit_id')::uuid
$$;
-- The kinds person n reads in the app, as the app reads them.
create function pg_temp.reads(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select coalesce(string_agg(x.kind, ' ' order by x.kind), 'nothing') into r from public.notifications x;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.xp(n integer) returns integer language sql as $$
  select coalesce(sum(t.xp), 0)::integer from public.season_totals t
   where t.user_id = pg_temp.uid(n) and t.season_id = private.season_for('Quietpur', now())
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '9230019000' || lpad(n::text, 2, '0') from generate_series(1, 6) n;
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.devices (id, user_id, platform)
select pg_temp.id('d1', n), pg_temp.uid(n), 'android' from generate_series(1, 4) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.id('d1', n), extensions.gen_random_bytes(20) from generate_series(1, 4) n;
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b1', 1), 'Quiet Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Quiet Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography,
   'Quiet Area', 'Quietpur', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista', 'barista');
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('a7', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-190'), pg_temp.id('a7', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now(), now() + interval '12 hours');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Quiet Readers', 'quiet-readers-190', 'Book circle', 'Books', 'Quiet Area', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(6), 'organiser', 'Organiser');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins) values
  (pg_temp.id('e1', 1), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'On now', now() - interval '1 hour', now() + interval '2 hours',
   40, 'confirmed', 'open', false, true);
-- By itself first: the season is made when it is first asked for, and a statement does not see its own row.
select private.season_for('Quietpur', now());
insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select pg_temp.id('ca', 1), s.id, 'new_cafes', '{"goal": 1}', 'Visit one new café', 'One new café', 80, s.starts_at, s.ends_at
  from public.seasons s where s.id = private.season_for('Quietpur', now());

-- A scan and its undo ---------------------------------------------------------------------------
create temp table made (n integer primary key, visit uuid not null);
insert into made select 1, pg_temp.rec(1, 2, -1);
select is(pg_temp.news(1), 'punches | 2 punches at Quiet Café | 4 more for your reward. | card',
  'a scan that also finishes a challenge tells of its punches alone');
select is((select p.xp_paid from public.challenge_progress p where p.user_id = pg_temp.uid(1) and p.completed_at is not null), 80,
  'the challenge is finished and paid all the same');
select is(pg_temp.xp(1), 140, 'two drinks, a first visit and the challenge are counted');
select public.staff_undo_visit('tok-190', (select m.visit from made m where m.n = 1));
select is(pg_temp.news(1), 'visit_undone | A visit was undone at Quiet Café | 2 punches from that visit were taken off. | card', 'an undo speaks of punches');
select is(pg_temp.xp(1), 0, 'and takes the XP back without a word');
insert into made select 2, pg_temp.rec(2, 1, -1);
select pg_temp.news(2);
select public.staff_undo_visit('tok-190', (select m.visit from made m where m.n = 2));
select is(pg_temp.news(2), 'visit_undone | A visit was undone at Quiet Café | 1 punch from that visit was taken off. | card', 'one punch');
insert into made select 3, pg_temp.rec(3, 0, -1, 1);
select pg_temp.news(3);
select public.staff_undo_visit('tok-190', (select m.visit from made m where m.n = 3));
select is(pg_temp.news(3), 'visit_undone | A visit was undone at Quiet Café | No punches came with that visit, so none were taken off. | card',
  'checked in at an event without a drink: the card, not the leaderboard');

-- Seasons ---------------------------------------------------------------------------------------
insert into public.seasons (id, city, starts_at, ends_at)
select pg_temp.id('5e', 1), 'Quietpur', (m.month - interval '1 month') at time zone 'Asia/Karachi', m.month at time zone 'Asia/Karachi'
  from (select date_trunc('month', now() at time zone 'Asia/Karachi') as month) m;
insert into public.season_totals (user_id, season_id, xp) values (pg_temp.uid(4), pg_temp.id('5e', 1), 1240);
select private.close_seasons(now() + interval '20 minutes');
select is((select r.rank || ' ' || r.xp from public.season_results r where r.user_id = pg_temp.uid(4) and r.season_id = pg_temp.id('5e', 1)),
  '1 1240', 'the month closes as before');
select is(pg_temp.news(4), 'nothing', 'and nobody is told');
insert into public.season_totals (user_id, season_id, xp) values (pg_temp.uid(4), private.season_for('Quietpur', now()), 50);
create function pg_temp.season_ending() returns void language sql as $$
  select private.tell_season_ending(s.ends_at - interval '23 hours 45 minutes') from public.seasons s
   where s.id = private.season_for('Quietpur', now())
$$;
select pg_temp.season_ending();
select is(pg_temp.news(4), 'nothing', 'nor that the month ends');

-- What is there from before -----------------------------------------------------------------------
insert into public.notifications (user_id, kind, title, body, target, source_key) values
  (pg_temp.uid(5), 'challenge', 'Challenge complete', 'Visit one new café. +80 XP added.', '{"screen": "challenges"}', 'challenge:old'),
  (pg_temp.uid(5), 'season', 'October is done. You finished #1', '1,240 XP. A new season has started.', '{"screen": "season", "seasonId": "2026-10"}', 'season:old'),
  (pg_temp.uid(5), 'reward_ready', 'Your reward is ready at Quiet Café', '1 free drink. Get it at the counter.', null, 'reward:old');
select is(pg_temp.reads(5), 'reward_ready', 'old ones about a challenge or a season are not in the list');
select is(private.badge_count(pg_temp.uid(5)), 1, 'nor on the icon');

-- The switch ------------------------------------------------------------------------------------
create or replace function private.leaderboard_shown() returns boolean language sql stable set search_path = '' as 'select true';
select is(pg_temp.reads(5), 'challenge reward_ready season', 'on: they are back in the list');
select is(private.badge_count(pg_temp.uid(5)), 3, 'and on the icon');
select pg_temp.season_ending();
select matches(pg_temp.news(4), '^season \| The \w+ season ends today \| You are #1 with 50 XP\. \| leaderboard$', 'on: a month that ends is told');
select is(private.undone_words(2) || ' ' || private.undone_words(0),
  '2 punches and the XP from that visit were taken off. The XP from that visit was taken off.', 'on: an undo names the XP');

select ok(not has_function_privilege('anon', 'private.leaderboard_shown()', 'execute')
  and not has_function_privilege('authenticated', 'private.undone_words(integer)', 'execute'), 'nobody calls the words themselves');

select * from finish();
rollback;
