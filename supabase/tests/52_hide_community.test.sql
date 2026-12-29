-- The team hides a community and shows it again, and undoes a decline for breaking the rules (M12).
-- Nothing is deleted. All cafés, communities and people are invented.
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '520000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.refusal(p_sql text) returns text language plpgsql as $$
declare v_code text; v_detail text;
begin
  execute p_sql;
  return 'none';
exception when others then
  get stacked diagnostics v_code = returned_sqlstate, v_detail = pg_exception_detail;
  return btrim(v_code || ' ' || coalesce(v_detail, ''));
end $$;
create function pg_temp.seen() returns text language sql stable as $$
  select string_agg(c.name, ', ' order by c.name) from public.communities c where c.name like 'Hide Circle%'
$$;
create function pg_temp.board() returns text language sql stable as $$
  select string_agg((r ->> 'rank') || ' ' || (r -> 'community' ->> 'name') || ' ' || (r ->> 'attended'), ', ' order by (r ->> 'rank')::integer)
    from jsonb_array_elements(public.community_board('Hidetown') -> 'rows') r
$$;
create function pg_temp.on_map() returns integer language sql stable as $$
  select sum(jsonb_array_length(x.events))::integer from public.explore_cafes('Hidetown') x
$$;
create function pg_temp.event_is(n integer) returns text language sql stable as $$
  select concat_ws(' ', e.status, case when e.withdrawn then 'withdrawn' end) from public.events e where e.id = pg_temp.id('e1', n)
$$;
create function pg_temp.send(p_name text) returns text language sql volatile as $$
  select pg_temp.refusal(format('select public.submit_community_request(%L, %L, %L, %L, %L, %L)',
    p_name, 'Games', 'Chess for all.', 'instagram.com/example', '10 to 30', 'Every week'))
$$;

-- Person 9 is on the team, 8 runs circle 1, 7 runs circle 2, 1 and 2 are members of both.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230052000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set show_name = true, display_name = 'Shown Person' where id = pg_temp.uid(1);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text)
values (pg_temp.id('b1', 1), 'Hide Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
values (true, pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Hide Café',
        extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Hide Area', 'Hidetown', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role)
values (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista', 'barista');
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), 'Hide Circle ' || n, 'hide-circle-52-' || n, 'Book circle', 'Books', 'Hide Area', 'Every Thursday'
  from generate_series(1, 2) n;
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(8), 'organiser', 'Eight'), (pg_temp.id('a1', 2), pg_temp.uid(7), 'organiser', 'Seven');
insert into public.community_members (community_id, user_id)
select pg_temp.id('a1', c), pg_temp.uid(n) from (values (1, 1), (1, 2), (1, 8), (2, 1), (2, 2), (2, 7)) t(c, n);
insert into public.announcements (community_id, author_id, text) values (pg_temp.id('a1', 1), pg_temp.uid(8), 'Bring a pen.');
-- Of circle 1: 1 is over, 2 is on now, 3 is confirmed, 4 waits for the café. 5 is circle 2's.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e1', n), pg_temp.id('a1', c), pg_temp.id('c1', 1), 'Hide Evening ' || n, now() + s, now() + s + interval '2 hours', 20, st::public.event_status
  from (values (1, 1, interval '-3 hours', 'confirmed'), (2, 1, interval '-1 hour', 'confirmed'), (3, 1, interval '2 days', 'confirmed'),
               (4, 1, interval '3 days', 'requested'), (5, 2, interval '2 days', 'confirmed')) t(n, c, s, st);
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by)
select e.id, 'new', e.cafe_id, e.starts_at, e.ends_at, pg_temp.uid(8), now() + interval '2 days'
  from public.events e where e.id = pg_temp.id('e1', 4);
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e1', 3), pg_temp.uid(1), 'going'), (pg_temp.id('e1', 5), pg_temp.uid(1), 'going');
-- Two people were at circle 1's events this month, one at circle 2's.
with v as (
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, event_id)
  select pg_temp.uid(p), pg_temp.id('c1', 1), pg_temp.id('f1', 1), 1, 520000 + p * 10 + e, pg_temp.id('e1', e)
    from (values (1, 1), (2, 1), (1, 5)) t(p, e)
  returning id, user_id, event_id
)
insert into public.event_attendance (event_id, user_id, visit_id) select event_id, user_id, id from v;

-- Who may -------------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.team_hide_community(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.team_show_community(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.team_allow_community_request(uuid)', 'execute'), 'signed out: nothing');
select pg_temp.login(8);
select is(pg_temp.refusal(format('select public.team_hide_community(%L)', pg_temp.id('a1', 1))), '42501', 'an organiser cannot hide it');
select is(pg_temp.refusal(format('select public.team_show_community(%L)', pg_temp.id('a1', 1))), '42501', 'nor show it');
select is(pg_temp.refusal(format('select public.team_allow_community_request(%L)', pg_temp.uid(1))), '42501', 'nor allow a request');

-- Before ----------------------------------------------------------------------------------------------
select pg_temp.login(1);
select is(pg_temp.seen(), 'Hide Circle 1, Hide Circle 2', 'both are in the lists');
select is(pg_temp.board(), '1 Hide Circle 1 2, 2 Hide Circle 2 1', 'and on the board');
select is(pg_temp.on_map(), 3, 'three events on the map');
reset role;
select is(private.only_one_running(pg_temp.uid(8)) ->> 'name', 'Hide Circle 1', 'its organiser cannot delete the account yet');

-- Hidden ----------------------------------------------------------------------------------------------
select pg_temp.login(9);
select is(pg_temp.refusal(format('select public.team_hide_community(%L)', pg_temp.uid(1))), 'P0002 not_found', 'no such community');
select is(public.team_hide_community(pg_temp.id('a1', 1)), 3, 'hidden, and three events cancelled');
select is((select c.hidden_by from public.communities c where c.id = pg_temp.id('a1', 1)), pg_temp.uid(9), 'the team still sees it, and who hid it');
select is(public.team_hide_community(pg_temp.id('a1', 1)), 0, 'hiding it again changes nothing');
select pg_temp.login(1);
select is(pg_temp.seen(), 'Hide Circle 2', 'gone from the lists, and its page');
select is(pg_temp.board(), '1 Hide Circle 2 1', 'gone from the board, with no gap');
select is(pg_temp.on_map(), 1, 'gone from the map');
select is(public.community_announcements(pg_temp.id('a1', 1)), '[]'::jsonb, 'no announcements');
select is_empty(format('select * from public.community_shown_members(%L)', pg_temp.id('a1', 1)), 'no names');
select pg_temp.login(3);
select is(pg_temp.refusal(format('insert into public.community_members (community_id, user_id) values (%L, %L)', pg_temp.id('a1', 1), pg_temp.uid(3))), '42501', 'nobody can join');
select is(pg_temp.refusal(format('insert into public.community_members (community_id, user_id) values (%L, %L)', pg_temp.id('a1', 2), pg_temp.uid(3))), 'none', 'the other one takes people as before');
select is(pg_temp.send('Hide Circle 1'), 'CF060 name_taken', 'its name stays taken');
select pg_temp.login(8);
select is(pg_temp.refusal(format('select public.organiser_events(%L)', pg_temp.id('a1', 1))), '42501 not_organiser', 'its organiser cannot run it');
select is(pg_temp.refusal(format('select public.post_announcement(%L, %L)', pg_temp.id('a1', 1), 'Still here')), '42501 not_organiser', 'nor post');
select is(pg_temp.refusal(format('select public.propose_event(%L, %L, %L, now() + interval ''4 days'', now() + interval ''4 days 2 hours'', 10)',
  pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Another')), '42501 not_organiser', 'nor propose an event');
reset role;
select is(private.only_one_running(pg_temp.uid(8)), null, 'but can delete the account');

-- What was kept, and what was cancelled ------------------------------------------------------------------
select is((select count(*) from public.community_members m where m.community_id = pg_temp.id('a1', 1)), 3::bigint, 'its members are kept');
select is((select count(*) from public.event_attendance a where a.event_id = pg_temp.id('e1', 1)), 2::bigint, 'and the attendances');
select is((select count(*) from public.announcements a where a.community_id = pg_temp.id('a1', 1) and a.deleted_at is null), 1::bigint, 'and the announcement');
select is(pg_temp.event_is(1), 'confirmed', 'the event that is over stays');
select is(pg_temp.event_is(2), 'cancelled', 'the one on now is cancelled');
select is(pg_temp.event_is(3), 'cancelled', 'and the one to come');
select is(pg_temp.event_is(4), 'cancelled withdrawn', 'and the one that waited for the café');
select is(pg_temp.event_is(5), 'confirmed', 'not the other community''s');
select is((select q.status from public.event_requests q where q.event_id = pg_temp.id('e1', 4)), 'withdrawn', 'the café has nothing left to answer');
select results_eq(format('select n.title, n.body from public.notifications n where n.user_id = %L and n.source_key like %L', pg_temp.uid(1), 'cancelled:%'),
  $$ values ('Hide Evening 3 is cancelled', 'The Commotion team cancelled this event.') $$, 'who was going is told, once');

-- Shown again ---------------------------------------------------------------------------------------------
select pg_temp.login(9);
select is(pg_temp.refusal(format('select public.team_show_community(%L)', pg_temp.uid(1))), 'P0002 not_found', 'no such community');
select is(pg_temp.refusal(format('select public.team_show_community(%L)', pg_temp.id('a1', 1))), 'none', 'shown again');
select pg_temp.login(1);
select is(pg_temp.seen(), 'Hide Circle 1, Hide Circle 2', 'back in the lists');
select is(pg_temp.board(), '1 Hide Circle 1 2, 2 Hide Circle 2 1', 'back in its place on the board');
select is(jsonb_array_length(public.community_announcements(pg_temp.id('a1', 1))), 1, 'with its announcement');
select is(pg_temp.on_map(), 1, 'no event comes back');
select pg_temp.login(8);
select is(pg_temp.refusal(format('select public.organiser_events(%L)', pg_temp.id('a1', 1))), 'none', 'and its organiser runs it');

-- A decline for breaking the rules, undone -----------------------------------------------------------------
select pg_temp.login(4);
select is(pg_temp.send('Hide Chess'), 'none', 'a request');
select pg_temp.login(9);
select public.team_decline_community_request((select (x ->> 'id')::uuid from jsonb_array_elements(public.team_community_requests() -> 'waiting') x
  where x ->> 'name' = 'Hide Chess'), 'It broke the rules.', true);
select pg_temp.login(4);
select is(pg_temp.send('Hide Chess'), 'CF064 not_allowed', 'declined for breaking the rules: not again');
select pg_temp.login(9);
select is(pg_temp.refusal(format('select public.team_allow_community_request(%L)', pg_temp.uid(1))), 'P0002 not_found', 'no such request');
select is((select pg_temp.refusal(format('select public.team_allow_community_request(%L)', x ->> 'id'))
             from jsonb_array_elements(public.team_community_requests() -> 'answered') x where x ->> 'name' = 'Hide Chess'), 'none', 'undone');
select pg_temp.login(4);
select is(public.my_community_request() ->> 'reason', 'It broke the rules.', 'the answer and its reason stay');
select is(public.my_community_request() -> 'can_send_again', 'true'::jsonb, 'the app offers it again');
select is(pg_temp.send('Hide Chess'), 'none', 'and it is taken');

select * from finish();
rollback;
