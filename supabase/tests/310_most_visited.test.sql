-- "Most visited this month" on the Communities tab (20270302110000_most_visited.sql): from which morning a guest counts
-- and in which month, who counts, ties, and when the list begins. The dates are fixed, October 2026 in Lahore: the 14th
-- is a Wednesday, the 19th and the 26th are Mondays. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b3100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- "13 19:00" is that day and time in October 2026, "11-01 06:00" one in another month.
create function pg_temp.t(p text) returns timestamptz language sql immutable as $$
  select ('2026-' || case when p like '%-% %' then p else '10-' || p end || ':00+05')::timestamptz
$$;
create sequence pg_temp.events start 501;
-- An event of community c, and its guests recorded at that time. Answers its number.
create function pg_temp.event(c integer, starts text, ends text, guests integer[], recorded text, who text default 'open', p_how text default 'scan')
returns integer language plpgsql as $$
declare
  v_n integer := nextval('pg_temp.events');
begin
  insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
  values (pg_temp.uid(v_n), pg_temp.uid(600 + c), pg_temp.uid(201), 'Evening ' || v_n, pg_temp.t(starts), pg_temp.t(ends), 40, 'confirmed', who);
  insert into public.event_attendance (event_id, user_id, how, set_by, created_at)
  select pg_temp.uid(v_n), pg_temp.uid(g), p_how, pg_temp.uid(50), pg_temp.t(recorded) from unnest(guests) g;
  return v_n;
end $$;
-- The month so far at a moment: "1 5/2" is community 1 with 5 guests at 2 events, the first place first.
create function pg_temp.at(p text, p_city text default 'Test City 310') returns text language sql as $$
  select coalesce(string_agg((right(g.community_id::text, 3)::integer - 600) || ' ' || g.guests || '/' || g.events, ', ' order by g.place), 'nobody')
    from private.month_guests(p_city, pg_temp.t(p)) g
$$;
create function pg_temp.wipe() returns void language sql as $$
  delete from public.event_attendance where event_id::text like 'b3100000%';
  delete from public.events where id::text like 'b3100000%';
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92303100' || lpad(n::text, 4, '0') from generate_series(1, 51) n;
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from generate_series(1, 1) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Visited House', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select false, pg_temp.uid(200 + n), pg_temp.uid(101), 'Visited Café ' || n, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area 310',
       case n when 1 then 'Test City 310' else 'Other City 310' end, 'live' from generate_series(1, 2) n;
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.uid(600 + n), 'Community ' || n, 'community-310-' || n, 'Book circle', 'Books', 'Test Area 310', 'Now and then' from generate_series(1, 5) n;
insert into public.community_roles (community_id, user_id, role, display_name, created_at) values
  (pg_temp.uid(601), pg_temp.uid(50), 'organiser', 'Host', pg_temp.t('01 12:00')),
  -- Became a co-host in the middle of the month.
  (pg_temp.uid(601), pg_temp.uid(49), 'co-host', 'Later host', pg_temp.t('20 12:00'));

-- From which morning -------------------------------------------------------------------------------------------------
select pg_temp.event(1, '13 19:00', '13 21:00', '{1,2}', '13 19:10');
select is(pg_temp.at('13 23:00') || ', ' || pg_temp.at('14 05:59') || ', ' || pg_temp.at('14 06:00'), 'nobody, nobody, 1 2/1',
  'a guest counts from 6 in the morning after the event, not before');
insert into public.event_attendance (event_id, user_id, how, set_by, created_at) values (pg_temp.uid(501), pg_temp.uid(3), 'hand', pg_temp.uid(50), pg_temp.t('14 10:00'));
select is(pg_temp.at('14 23:59') || ', ' || pg_temp.at('15 06:00'), '1 2/1, 1 3/1', 'marked by hand the day after: from the morning after the mark');
insert into public.event_attendance (event_id, user_id, how, set_by, created_at) values (pg_temp.uid(501), pg_temp.uid(4), 'hand', pg_temp.uid(50), pg_temp.t('14 05:30'));
select is(pg_temp.at('14 06:00'), '1 3/1', 'marked in the night, before 6: from that morning');
delete from public.event_attendance where event_id = pg_temp.uid(501) and user_id = pg_temp.uid(3);
select is(pg_temp.at('15 06:00'), '1 3/1', 'a mark that is taken back does not count');

select pg_temp.wipe();
select pg_temp.event(1, '17 06:00', '17 07:30', '{1,2}', '17 05:40');
select is(pg_temp.at('17 06:00') || ', ' || pg_temp.at('17 23:00') || ', ' || pg_temp.at('18 06:00'), 'nobody, nobody, 1 2/1',
  'a run that starts at 6: from the next morning, not while they are out');
select pg_temp.event(2, '18 04:00', '18 06:00', '{1}', '18 04:00');
select pg_temp.event(3, '18 23:00', '19 01:00', '{1}', '18 23:00');
select is(pg_temp.at('18 06:00') || ', ' || pg_temp.at('19 05:59') || ', ' || pg_temp.at('19 06:00'), '1 2/1, 1 2/1, 1 2/1, 2 1/1, 3 1/1',
  'one that ends at 6 waits a day; one that ends after midnight counts the same morning');

-- In which month -------------------------------------------------------------------------------------------------------
select pg_temp.wipe();
select pg_temp.event(1, '30 19:00', '30 21:00', '{1,2}', '30 19:00');
select pg_temp.event(1, '31 19:00', '31 22:00', '{1,2,3}', '31 19:00');
select is(pg_temp.at('31 06:00') || ', ' || pg_temp.at('31 23:59'), '1 2/1, 1 2/1', 'the last evening of October is not in October');
select is(pg_temp.at('11-01 05:59') || ', ' || pg_temp.at('11-01 06:00'), 'nobody, 1 3/1', 'it is the first of November, from 6 on the 1st');
select is(pg_temp.at('11-30 12:00'), '1 3/1', 'and stays so for the month');

-- Events for women only: on a Monday ---------------------------------------------------------------------------------------
select pg_temp.wipe();
select pg_temp.event(1, '14 19:00', '14 21:00', '{1,2}', '14 19:00', 'women');
select is(pg_temp.at('15 06:00') || ', ' || pg_temp.at('19 05:59') || ', ' || pg_temp.at('19 06:00'), 'nobody, nobody, 1 2/1',
  'for women only: from the first Monday morning, so no day shows');
select pg_temp.event(1, '19 19:00', '19 21:00', '{1,2,3}', '19 19:00', 'women');
select is(pg_temp.at('20 06:00') || ', ' || pg_temp.at('26 05:59') || ', ' || pg_temp.at('26 06:00'), '1 2/1, 1 2/1, 1 5/2', 'on a Monday evening: from the next Monday, with its event');
select pg_temp.event(2, '18 19:00', '18 21:00', '{1}', '18 19:00', 'women');
insert into public.event_attendance (event_id, user_id, how, set_by, created_at)
values (pg_temp.uid(currval('pg_temp.events')::integer), pg_temp.uid(2), 'hand', pg_temp.uid(50), pg_temp.t('19 09:00'));
select is(pg_temp.at('19 06:00') || ', ' || pg_temp.at('26 06:00'), '1 2/1, 2 1/1, 1 5/2, 2 2/1', 'on a Sunday: the next morning; a mark after it waits for the Monday after');
select pg_temp.event(3, '28 19:00', '28 21:00', '{1,2}', '28 19:00', 'women');
select is(pg_temp.at('31 23:59') || ', ' || pg_temp.at('11-02 05:59') || ', ' || pg_temp.at('11-02 06:00'), '1 5/2, 2 2/1, nobody, 3 2/1',
  'in the last week of a month: in the month of that Monday');

-- Who counts ------------------------------------------------------------------------------------------------------------------
select pg_temp.wipe();
select pg_temp.event(1, '13 19:00', '13 21:00', '{1,2,49,50}', '13 19:00');
select is(pg_temp.at('14 06:00'), '1 3/1', 'a host never counts; somebody who became one later was a guest');
select pg_temp.event(1, '20 19:00', '20 21:00', '{1,49,50}', '20 19:00');
select is(pg_temp.at('21 06:00'), '1 4/2', 'who comes to two events counts twice; the new host does not any more');
select pg_temp.event(1, '21 19:00', '21 21:00', '{50}', '21 19:00');
select is(pg_temp.at('22 06:00'), '1 4/2', 'an event with nobody but hosts is no event here');
select pg_temp.event(2, '14 19:00', '14 21:00', '{1,2,3,4,5}', '14 19:00', 'open', 'hand');
select is(pg_temp.at('22 06:00'), '2 5/1, 1 4/2', 'marked by hand counts the same as scanned');
select pg_temp.event(3, '14 19:00', '14 21:00', '{1,2,3,4,5,6}', '14 19:00');
update public.events set status = 'cancelled' where id = pg_temp.uid(currval('pg_temp.events')::integer);
select is(pg_temp.at('22 06:00'), '2 5/1, 1 4/2', 'a cancelled event counts nowhere');
update public.events set status = 'confirmed', cafe_id = pg_temp.uid(202) where id = pg_temp.uid(currval('pg_temp.events')::integer);
select is(pg_temp.at('22 06:00') || ', ' || pg_temp.at('22 06:00', 'Other City 310'), '2 5/1, 1 4/2, 3 6/1', 'an event counts in the city of its café');
update public.communities set hidden_at = now() where id = pg_temp.uid(602);
select is(pg_temp.at('22 06:00'), '1 4/2', 'a hidden community is in no list');
update public.communities set hidden_at = null where id = pg_temp.uid(602);

-- Ties: who got there first ------------------------------------------------------------------------------------------------------
select pg_temp.wipe();
select pg_temp.event(3, '13 19:00', '13 21:00', '{1,2}', '13 19:00');
select pg_temp.event(1, '14 19:00', '14 21:00', '{1,2}', '14 19:00');
select is(pg_temp.at('15 06:00'), '3 2/1, 1 2/1', 'the one whose guests counted a morning before');
select pg_temp.event(2, '14 18:00', '14 20:00', '{1,2}', '14 18:10');
select is(pg_temp.at('15 06:00'), '3 2/1, 2 2/1, 1 2/1', 'the same morning: whose event ended first');
select pg_temp.event(3, '15 18:00', '15 20:00', '{4}', '15 18:10');
select pg_temp.event(2, '14 21:00', '14 22:00', '{4}', '14 21:10');
select is(pg_temp.at('16 06:00'), '2 3/2, 3 3/2, 1 2/1', 'the last guest decides, not the first');
select pg_temp.wipe();
select pg_temp.event(1, '14 19:00', '14 21:00', '{1,2}', '14 19:00', 'women');
select pg_temp.event(2, '18 19:00', '18 21:00', '{1,2}', '18 19:00');
select is(pg_temp.at('19 06:00'), '2 2/1, 1 2/1', 'an event for women got there on the Monday, so a tie does not say that it was before the Sunday');

-- The list ------------------------------------------------------------------------------------------------------------------------
create function pg_temp.list(p text) returns jsonb language sql as $$ select private.most_visited('Test City 310', pg_temp.t(p)) $$;
select is(pg_temp.list('19 06:00'), '{"month": "2026-10", "communities": []}'::jsonb, 'two communities are no list');
select pg_temp.event(3, '18 19:00', '18 20:00', '{1,2,3}', '18 19:00');
insert into public.community_members (community_id, user_id) values (pg_temp.uid(602), pg_temp.uid(1));
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
select is(pg_temp.list('19 06:00'), jsonb_build_object('month', '2026-10', 'communities', jsonb_build_array(
    jsonb_build_object('id', pg_temp.uid(603), 'name', 'Community 3', 'kind', 'Book circle', 'mark', null, 'events', 1, 'guests', 3, 'yours', false),
    jsonb_build_object('id', pg_temp.uid(602), 'name', 'Community 2', 'kind', 'Book circle', 'mark', null, 'events', 1, 'guests', 2, 'yours', true),
    jsonb_build_object('id', pg_temp.uid(601), 'name', 'Community 1', 'kind', 'Book circle', 'mark', null, 'events', 1, 'guests', 2, 'yours', false))),
  'three are: in order, with the mark, the events, the guests and whether it is one of mine');
create temporary table for_a_woman as select pg_temp.list('19 06:00') as list;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(2), 'role', 'authenticated')::text, true);
select is(jsonb_path_query_array(pg_temp.list('19 06:00'), '$.communities[*].guests'), jsonb_path_query_array(list, '$.communities[*].guests'),
  'everybody reads the same numbers, also who is not verified') from for_a_woman;
update public.communities set hidden_at = now() where id = pg_temp.uid(601);
select is(pg_temp.list('19 06:00') -> 'communities', '[]'::jsonb, 'with one of the three hidden there is no list again');

-- As the app asks ---------------------------------------------------------------------------------------------------------------------
set local role authenticated;
select is(public.most_visited('Test City 310'), jsonb_build_object('month', to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM'), 'communities', '[]'::jsonb), 'the app reads this month');
select is(public.most_visited(null) ->> 'month', public.most_visited() ->> 'month', 'Lahore when it names no city');
reset role;
select ok(not has_function_privilege('anon', 'public.most_visited(text)', 'execute'), 'nobody reads it signed out');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f) from unnest(array['anon', 'authenticated']) r,
  unnest(array['private.month_guests(text, timestamptz)', 'private.most_visited(text, timestamptz)', 'private.guest_counts_from(timestamptz, boolean)']) f;

-- The ranking by season is gone -----------------------------------------------------------------------------------------------------------
select hasnt_function('public', 'community_board', array['text', 'text'], 'no board of communities by season');
select hasnt_table('public', 'community_season_results', 'nor what a closed season kept of it');
insert into public.seasons (id, city, starts_at, ends_at) values (pg_temp.uid(900), 'Test City 310', pg_temp.t('01 00:00'), pg_temp.t('11-01 00:00'));
insert into public.season_totals (user_id, season_id, xp, reached_at) values (pg_temp.uid(1), pg_temp.uid(900), 10, pg_temp.t('14 20:00'));
select lives_ok($$ select private.close_seasons(now()) $$, 'the people''s seasons still close');
select is((select r.events from public.season_results r where r.season_id = pg_temp.uid(900) and r.user_id = pg_temp.uid(1)), 3, 'with the events somebody was recorded at');

select * from finish();
rollback;
