-- The life of an event (C6): propose, answer, change, cancel, lapse, the waitlist and approval.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Helpers -------------------------------------------------------------------
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('25000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n int) returns uuid language sql immutable as $$
  select ('c2500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n int) returns uuid language sql immutable as $$
  select ('5a250000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.com(n int) returns uuid language sql immutable as $$
  select ('a2500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

-- Day d from today at hour h, in Lahore.
create function pg_temp.t(d int, h int) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') + d * interval '1 day' + h * interval '1 hour')
    at time zone 'Asia/Karachi'
$$;
-- How a call is refused: SQLSTATE and the reason in DETAIL. 'ok' when it is not.
create function pg_temp.refusal(sql text) returns text language plpgsql as $$
declare s text; d text;
begin
  execute sql;
  return 'ok';
exception when others then
  get stacked diagnostics s = returned_sqlstate, d = pg_exception_detail;
  return s || ' ' || d;
end $$;
-- The nth event of a title by start, and what the database holds, whoever is signed in.
create function pg_temp.ev(p_title text, n int default 1) returns uuid language sql security definer as $$
  select e.id from public.events e where e.title = p_title order by e.starts_at, e.created_at, e.id offset n - 1 limit 1
$$;
create function pg_temp.state(p_title text, n int default 1) returns text language sql security definer as $$
  select private.event_state(e)::text from public.events e where e.id = pg_temp.ev(p_title, n)
$$;
create function pg_temp.rsvp(p_title text, n int) returns text language sql security definer as $$
  select r.status::text from public.event_rsvps r where r.event_id = pg_temp.ev(p_title) and r.user_id = pg_temp.uid(n)
$$;
-- The waitlist in order, as the people's numbers.
create function pg_temp.queue(p_title text) returns int[] language sql security definer as $$
  select coalesce(array_agg(right(r.user_id::text, 4)::int
                            order by private.waitlist_position(r.event_id, r.user_id)), '{}')
    from public.event_rsvps r where r.event_id = pg_temp.ev(p_title) and r.status = 'waitlist'
$$;
create function pg_temp.titles(j jsonb) returns text[] language sql as $$
  select coalesce(array_agg(x ->> 'title' order by x ->> 'title'), '{}') from jsonb_array_elements(j) x
$$;
create function pg_temp.pick(j jsonb, p_event uuid, k text) returns jsonb language sql as $$
  select x -> k from jsonb_array_elements(j) x where coalesce(x ->> 'id', x ->> 'event_id') = p_event::text
$$;
-- Propose two hours at a café, 4 places unless said, by whoever is signed in.
create function pg_temp.propose(p_title text, d int, h int, p_cafe int default 1, p_com int default 1,
  p_capacity int default 4, p_audience text default 'open', p_repeat text default 'none') returns jsonb language sql as $$
  select public.propose_event(pg_temp.com(p_com), pg_temp.cafe(p_cafe), p_title, pg_temp.t(d, h), pg_temp.t(d, h + 2),
    p_capacity, 'A quiet evening', p_audience, p_repeat, 'We sit upstairs')
$$;
create function pg_temp.go(p_title text) returns jsonb language sql as $$
  select public.rsvp_going(pg_temp.ev(p_title))
$$;
-- Ask for a new time for the event One.
create function pg_temp.move_one(h int) returns jsonb language sql as $$
  select public.change_event(pg_temp.ev('One'), p_starts_at => pg_temp.t(3, h), p_ends_at => pg_temp.t(3, h + 2))
$$;
create function pg_temp.answer(p_status text, p_going int, p_left int, p_position int default null)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('status', p_status, 'going', p_going, 'places_left', p_left,
                                              'position', p_position))
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- 1 and 2 run community 1, 3 runs community 2, 4 to 9 and 13 to 15 are customers, 10 owns café 1,
-- 11 is a barista there and 12 owns café 2.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230025000' || lpad(n::text, 2, '0') from generate_series(1, 15) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Person ' || right(id::text, 2)::int where id::text like '25000000-%';

insert into public.brands (id, name, card_slots, reward_text) values
  ('b2500000-0000-4000-8000-000000000001', 'Test Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, status, hours)
select true, pg_temp.cafe(n), 'b2500000-0000-4000-8000-000000000001', 'Test Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', s::public.cafe_status, h::jsonb
  from (values (1, 'live', '{}'), (3, 'draft', '{}'),
    (2, 'live', '{"mon": [["09:00", "23:00"]], "tue": [["09:00", "23:00"]], "wed": [["09:00", "23:00"]],
      "thu": [["09:00", "23:00"]], "fri": [["09:00", "23:00"]], "sat": [["09:00", "23:00"]],
      "sun": [["09:00", "23:00"]]}')) t(n, s, h);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.staff(1), pg_temp.cafe(1), 'Owner One', 'owner', pg_temp.uid(10)),
  (pg_temp.staff(2), pg_temp.cafe(1), 'Barista One', 'barista', pg_temp.uid(11)),
  (pg_temp.staff(3), pg_temp.cafe(2), 'Owner Two', 'owner', pg_temp.uid(12));
insert into public.counter_devices (id, cafe_id)
select ('e7250000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(c) from (values (1, 1), (2, 1), (3, 2)) t(n, c);
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-25-' || n), ('e7250000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.cafe(c),
       pg_temp.staff(n), now(), now() + interval '12 hours'
  from (values (1, 1), (2, 1), (3, 2)) t(n, c);

insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.com(1), 'Life Readers', 'life-readers', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.com(2), 'Life Runners', 'life-runners', 'Run crew', 'Running', 'Gulberg III', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.com(1), pg_temp.uid(1), 'organiser', 'Organiser One'),
  (pg_temp.com(1), pg_temp.uid(2), 'co-host', 'Host Two'),
  (pg_temp.com(2), pg_temp.uid(3), 'organiser', 'Organiser Three');

-- Who may call ------------------------------------------------------------------
create function pg_temp.callable_by(p_role text) returns text[] language sql as $$
  select array_agg(p.proname::text order by p.proname::text collate "C") from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('event_button', 'my_rsvps', 'organiser_events', 'propose_event', 'change_event',
       'cancel_event', 'event_join_requests', 'answer_join_request', 'owner_event_requests',
       'owner_event_request', 'owner_answer_event', 'counter_event_requests', 'counter_event_request',
       'counter_answer_event', 'lapse_event_requests')
     and has_function_privilege(p_role, p.oid, 'execute')
$$;
select is(pg_temp.callable_by('anon'),
  array['counter_answer_event', 'counter_event_request', 'counter_event_requests'],
  'signed out: only the counter phone''s functions');
select is(cardinality(pg_temp.callable_by('authenticated')), 14, 'signed in: all but the daily job');

-- Opening hours -------------------------------------------------------------------
-- 7 December 2026 is a Monday.
create function pg_temp.inside(p_from text, p_to text) returns boolean language sql as $$
  select private.inside_cafe_hours('{"mon": [["08:00", "12:00"], ["18:00", "02:00"]], "tue": []}',
    (p_from || '+05')::timestamptz, (p_to || '+05')::timestamptz)
$$;
select ok(pg_temp.inside('2026-12-07 10:00', '2026-12-07 12:00'), 'hours: up to the close');
select ok(not pg_temp.inside('2026-12-07 11:00', '2026-12-07 13:00'), 'hours: not past the close');
select ok(pg_temp.inside('2026-12-07 23:00', '2026-12-08 02:00'), 'hours: past midnight while it is open');
select ok(pg_temp.inside('2026-12-08 00:30', '2026-12-08 01:30'), 'hours: after midnight belongs to the day before');
select ok(not pg_temp.inside('2026-12-08 10:00', '2026-12-08 11:00'), 'hours: not on a closed day');
select ok(private.inside_cafe_hours('{}', now(), now()), 'hours: a café with none filled in takes any time');

-- Proposing: refusals -----------------------------------------------------------------
select pg_temp.login(4);
select is(pg_temp.refusal($$ select pg_temp.propose('No', 3, 18) $$), '42501 not_organiser', 'a customer cannot propose');
select pg_temp.login(3);
select is(pg_temp.refusal($$ select pg_temp.propose('No', 3, 18) $$), '42501 not_organiser',
  'nor the organiser of another community');
select pg_temp.login(1);
select is(pg_temp.refusal(format('select pg_temp.propose(%s)', args)), '22023 ' || reason, 'propose: ' || reason || ' ' || args)
  from (values ($$'  ', 3, 18$$, 'no_title'), ($$repeat('a', 61), 3, 18$$, 'title'),
    ($$'No', 3, 18, p_capacity => 3$$, 'capacity'), ($$'No', 3, 18, p_capacity => 61$$, 'capacity'),
    ($$'No', 3, 18, p_audience => 'men'$$, 'audience'), ($$'No', 3, 18, p_repeat => 'daily'$$, 'repeat'),
    ($$'No', 3, 18, p_cafe => 3$$, 'not_partner'), ($$'No', 3, 18, p_cafe => 9$$, 'not_partner'),
    ($$'No', -1, 18$$, 'in_the_past'), ($$'No', 3, 22, p_cafe => 2$$, 'cafe_closed')) t(args, reason);
select is(pg_temp.refusal($$ select public.propose_event(pg_temp.com(1), pg_temp.cafe(1), 'No', pg_temp.t(3, 18),
  pg_temp.t(3, 18), 10) $$), '22023 ends_before_start', 'an event ends after it starts');

-- Proposing ------------------------------------------------------------------------------
select is(jsonb_array_length(pg_temp.propose('One', 3, 18) -> 'event_ids'), 1, 'a proposal makes one event');
select is(pg_temp.propose('One', 3, 18) - 'warnings', jsonb_build_object('event_ids', array[pg_temp.ev('One')],
  'live', false, 'answer_by', now() + interval '48 hours'), 'a second tap gives the same event, and the café has 48 hours');
select is(pg_temp.ev('One', 2), null, 'and made no second one');
select is((select count(*)::int from public.events where community_id = pg_temp.com(1)), 0, 'nobody reads a request from the table');
select is(pg_temp.refusal($$ select * from public.event_requests where false $$) || (select count(*) from public.event_requests),
  'ok0', 'nor who was asked');
select pg_temp.login(2);
select is(public.organiser_events(pg_temp.com(1)) -> 0 @> jsonb_build_object('title', 'One', 'state', 'requested',
    'cafe_id', pg_temp.cafe(1), 'capacity', 4, 'going', 0, 'places_left', 4, 'audience', 'open', 'repeat', 'none',
    'pending', 0, 'waitlist', 0, 'attended', 0, 'locked', false, 'note', 'We sit upstairs', 'change', null,
    'decline_reason', null, 'description', 'A quiet evening'), true, 'a co-host reads it with its status');
select pg_temp.login(3);
select is(pg_temp.refusal($$ select public.organiser_events(pg_temp.com(1)) $$), '42501 not_organiser',
  'the organiser of another community does not');
select is(public.organiser_events(pg_temp.com(2)), '[]'::jsonb, 'their own list is empty');
select pg_temp.login(4);
select is(pg_temp.refusal($$ select pg_temp.go('One') $$), 'CF011 not_open', 'no Going before the café says yes');
select is(public.event_button(pg_temp.ev('One')), null, 'and no button');

-- The café answers ---------------------------------------------------------------------------
select pg_temp.login(10);
select is(pg_temp.titles(public.owner_event_requests(pg_temp.cafe(1))), array['One'], 'the owner lists the request');
select is(public.owner_event_request(pg_temp.ev('One')) - 'starts_at' - 'ends_at' - 'answer_by', jsonb_build_object(
    'event_id', pg_temp.ev('One'), 'title', 'One', 'organiser', 'Organiser One', 'capacity', 4, 'audience', 'open',
    'approval', false, 'walk_ins', false, 'repeat', 'none', 'note', 'We sit upstairs', 'is_change', false, 'open', true, 'answered', null,
    'community', jsonb_build_object('id', pg_temp.com(1), 'name', 'Life Readers', 'kind', 'Book circle',
      'past_events', 0)), 'and reads all of it');
select pg_temp.login(11);
select is(pg_temp.refusal($$ select public.owner_event_requests(pg_temp.cafe(1)) $$), '42501 not_owner', 'a barista does not');
select is(public.owner_event_request(pg_temp.ev('One')), null, 'nor one by its id');
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('One'), true) $$), '42501 not_owner',
  'and cannot accept');
select pg_temp.login(12);
select is(pg_temp.refusal($$ select public.owner_event_requests(pg_temp.cafe(1)) $$), '42501 not_owner',
  'the owner of another café cannot read');
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('One'), true) $$), '42501 not_owner', 'or accept');
select pg_temp.login(1);
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('One'), true) $$), '42501 not_owner',
  'the organiser cannot accept their own event');
select pg_temp.login_anon();
select is(pg_temp.refusal($$ select public.counter_event_requests('tok-25-2') $$), '42501 not_owner',
  'counter: a barista''s shift sees no requests');
select is(pg_temp.refusal($$ select public.counter_answer_event('tok-25-2', pg_temp.ev('One'), true) $$), '42501 not_owner',
  'counter: a barista''s shift cannot accept');
select is(pg_temp.refusal($$ select public.counter_answer_event('tok-25-3', pg_temp.ev('One'), true) $$), 'P0002 not_found',
  'counter: nor an owner at another café');
select throws_ok($$ select public.counter_answer_event('nonsense', pg_temp.ev('One'), true) $$, 'CF003', null,
  'counter: nor anyone without a shift');
select is(pg_temp.titles(public.counter_event_requests('tok-25-1')), array['One'], 'counter: an owner''s shift lists it');
select pg_temp.login(10);
select is(public.owner_answer_event(pg_temp.ev('One'), true), '{"already": null, "state": "confirmed"}'::jsonb,
  'the owner accepts');
select is(public.owner_event_requests(pg_temp.cafe(1)), '[]'::jsonb, 'and the list is empty');
select pg_temp.login_anon();
select is(public.counter_answer_event('tok-25-1', pg_temp.ev('One'), false, 'Too late') #- '{already,at}',
  '{"already": {"by": "Owner One", "accepted": true}, "state": "confirmed"}'::jsonb,
  'the first answer counts, and the second hears who gave it');
select is(public.counter_event_request('tok-25-1', pg_temp.ev('One')) ->> 'open', 'false', 'the request is closed');

select pg_temp.login(1);
select pg_temp.propose('Declined', 4, 18);
select pg_temp.login_anon();
select is(public.counter_answer_event('tok-25-1', pg_temp.ev('Declined'), false, ' We are full that day ') ->> 'state',
  'declined', 'an owner declines at the counter');
select pg_temp.login(1);
select is(pg_temp.pick(public.organiser_events(pg_temp.com(1)), pg_temp.ev('Declined'), 'decline_reason'),
  '"We are full that day"'::jsonb, 'the organiser reads why');
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('Declined'), p_capacity => 10) $$), 'CF011 not_open',
  'a declined event cannot change');
select is(pg_temp.refusal($$ select public.cancel_event(pg_temp.ev('Declined')) $$), 'CF011 not_open', 'or be cancelled');
select is((select array_agg(e ->> 'title') from jsonb_array_elements(public.community_events(pg_temp.com(1))) e), array['One'], 'people read the accepted event only');

-- The waitlist ---------------------------------------------------------------------------------
select pg_temp.login(4);
select is(public.event_button(pg_temp.ev('One')) -> 'button', '{"kind": "going", "places_left": 4}'::jsonb, 'button: Going');
select is(pg_temp.go('One'), pg_temp.answer('going', 1, 3), 'the first person goes');
select is(public.event_button(pg_temp.ev('One')) -> 'button', '{"kind": "youAreGoing"}'::jsonb, 'button: You are going');
select pg_temp.login(5);
select is(pg_temp.go('One'), pg_temp.answer('going', 2, 2), 'the second');
select pg_temp.login(6);
select is(pg_temp.go('One'), pg_temp.answer('going', 3, 1), 'the third');
select pg_temp.login(7);
select is(pg_temp.go('One'), pg_temp.answer('going', 4, 0), 'the last place');
select pg_temp.login(8);
select is(public.event_button(pg_temp.ev('One')) -> 'button', '{"kind": "joinWaitlist"}'::jsonb, 'button: Join waitlist');
select is(pg_temp.go('One'), pg_temp.answer('waitlist', 4, 0, 1), 'the next tap is first on the waitlist');
select pg_temp.login(9);
select is(pg_temp.go('One'), pg_temp.answer('waitlist', 4, 0, 2), 'then second');
select pg_temp.login(13);
select is(pg_temp.go('One'), pg_temp.answer('waitlist', 4, 0, 3), 'then third');
select pg_temp.login(9);
select is(pg_temp.go('One'), pg_temp.answer('waitlist', 4, 0, 2), 'tapping again keeps the same spot');
select is(public.event_button(pg_temp.ev('One')) - 'status' - 'audience' - array['approval', 'walk_ins', 'walk_in_open', 'verify'], jsonb_build_object('going', 4, 'capacity', 4,
  'places_left', 0, 'mine', '{"status": "waitlist", "position": 2}'::jsonb,
  'button', '{"kind": "onWaitlist", "position": 2}'::jsonb, 'cancelled', null), 'button: You are 2nd');
select results_eq($$ select * from public.my_rsvps() $$,
  $$ values (pg_temp.ev('One'), 'waitlist'::text, 2) $$, 'their own list has it too');
select lives_ok($$ update public.users set show_name = true, show_name_asked = true $$, 'they show their name');
select is((select count(*)::int from public.event_shown_going(pg_temp.ev('One'))), 0, 'but waiting is not going');
select pg_temp.login(5);
select is(public.rsvp_cancel(pg_temp.ev('One')), pg_temp.answer('cancelled', 4, 0), 'someone cancels, and the place is taken at once');
reset role;
select is(array[pg_temp.rsvp('One', 8), pg_temp.rsvp('One', 9)], array['going', 'waitlist'], 'by the first on the waitlist');
select is(pg_temp.queue('One'), array[9, 13], 'the rest keep their order');
select pg_temp.login(5);
select is(public.rsvp_cancel(pg_temp.ev('One')), pg_temp.answer('cancelled', 4, 0), 'a second Cancel moves nobody else');
select is(pg_temp.go('One'), pg_temp.answer('waitlist', 4, 0, 3), 'who cancelled goes to the back');
select pg_temp.login(9);
select is(public.rsvp_cancel(pg_temp.ev('One')), pg_temp.answer('cancelled', 4, 0), 'someone leaves the waitlist');
select is(pg_temp.queue('One'), array[13, 5], 'and the others close up');

select pg_temp.login(4);
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('One'), p_capacity => 10) $$), '42501 not_organiser',
  'a customer cannot add places');
select pg_temp.login(2);
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('One'), p_capacity => 61) $$), '22023 capacity', '61 places are refused');
select is(public.change_event(pg_temp.ev('One'), p_capacity => 5, p_description => ' New text '),
  '{"requested": false, "answer_by": null, "warnings": []}'::jsonb, 'places and description change at once');
select is(pg_temp.pick(public.organiser_events(pg_temp.com(1)), pg_temp.ev('One'), 'description'), '"New text"'::jsonb,
  'the description is saved');
select is(pg_temp.queue('One'), array[5], 'and one more place moves the first up');
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('One'), p_capacity => 4) $$), '22023 below_going',
  'never fewer places than people going');
reset role;
delete from auth.users where id = pg_temp.uid(6);
select is(array[pg_temp.rsvp('One', 13), pg_temp.rsvp('One', 5)], array['going', 'going'], 'a deleted account gives its place on');

-- Approval ------------------------------------------------------------------------------------------
select pg_temp.login(1);
select pg_temp.propose('Asked', 5, 18, p_audience => 'women');
select pg_temp.login(10);
select public.owner_answer_event(pg_temp.ev('Asked'), true);
select pg_temp.login(4);
select is(public.event_button(pg_temp.ev('Asked')) -> 'button', '{"kind": "request"}'::jsonb, 'button: Request to join');
select is(pg_temp.go('Asked'), pg_temp.answer('pending', 0, 4), 'an approval event takes a request');
select is(public.event_button(pg_temp.ev('Asked')) -> 'button', '{"kind": "requestSent"}'::jsonb, 'button: Request sent');
select is(pg_temp.refusal($$ select public.event_join_requests(pg_temp.ev('Asked')) $$), '42501 not_organiser',
  'a customer does not see who asked');
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(4), 'approve') $$),
  '42501 not_organiser', 'or approve themselves');
select pg_temp.login(n), pg_temp.go('Asked') from (values (5), (7), (8), (9), (13), (14)) t(n);
select pg_temp.login(3);
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(4), 'approve') $$),
  '42501 not_organiser', 'nor can the organiser of another community');
select pg_temp.login(1);
select is(public.event_join_requests(pg_temp.ev('Asked')) -> 0, jsonb_build_object('user_id', pg_temp.uid(4),
  'name', 'Person 4', 'came_to', 0), 'the organiser sees a name and past events, never a number');
select is(jsonb_path_query_array(public.event_join_requests(pg_temp.ev('Asked')), '$[*].name'),
  '["Person 4", "Person 5", "Person 7", "Person 8", "Person 9", "Person 13", "Person 14"]'::jsonb, 'in the order they asked');
select is(public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(4), 'approve'), pg_temp.answer('going', 1, 3), 'approve');
select is(public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(4), 'approve'), pg_temp.answer('going', 1, 3),
  'approve twice gives the same');
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(4), 'decline') $$),
  'CF018 no_request', 'a place given is not taken back');
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(15), 'approve') $$),
  'CF018 no_request', 'nobody is approved who did not ask');
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(5), 'maybe') $$),
  '22023 answer', 'no other answer');
select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(n), 'approve') from (values (5), (7), (8)) t(n);
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(9), 'approve') $$),
  'CF013 full', 'no approving past the last place');
select is(public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(13), 'waitlist'), pg_temp.answer('waitlist', 4, 0, 1),
  'full: the waitlist instead');
select is(public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(9), 'waitlist'), pg_temp.answer('waitlist', 4, 0, 2),
  'in the order the organiser answers, not the order they asked');
select is(public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(14), 'decline') ->> 'status', 'declined', 'decline');
select is(public.event_join_requests(pg_temp.ev('Asked')), '[]'::jsonb, 'nobody is waiting for an answer');
select pg_temp.login(14);
select is(pg_temp.refusal($$ select pg_temp.go('Asked') $$), 'CF015 declined', 'who was declined cannot ask again');
select is(pg_temp.refusal($$ select public.rsvp_cancel(pg_temp.ev('Asked')) $$), 'CF014 not_going', 'and has nothing to cancel');
select pg_temp.login(4);
select is(public.rsvp_cancel(pg_temp.ev('Asked')), pg_temp.answer('cancelled', 4, 0), 'a place at an approval event is given up');
select is(pg_temp.queue('Asked'), array[9], 'and goes to the first the organiser put on the waitlist');
select is(pg_temp.go('Asked') ->> 'status', 'pending', 'who cancelled asks again');
select is(public.rsvp_cancel(pg_temp.ev('Asked')) ->> 'status', 'cancelled', 'and takes the request back');
select pg_temp.login(15);
select pg_temp.go('Asked');
reset role;
update public.events set starts_at = now() - interval '1 minute' where id = pg_temp.ev('Asked');
select pg_temp.login(15);
select is(public.event_button(pg_temp.ev('Asked')) -> 'mine', '{"status": "closed"}'::jsonb, 'at the start an open request closes');
select is(public.event_button(pg_temp.ev('Asked')) -> 'button', 'null'::jsonb, 'and there is no button');
select is(pg_temp.refusal($$ select public.rsvp_cancel(pg_temp.ev('Asked')) $$), 'CF012 started', 'nobody cancels after the start');
select pg_temp.login(1);
select is(public.event_join_requests(pg_temp.ev('Asked')), '[]'::jsonb, 'the organiser has no requests left');
select is(pg_temp.refusal($$ select public.answer_join_request(pg_temp.ev('Asked'), pg_temp.uid(15), 'approve') $$),
  'CF012 started', 'and answers none');

-- A new time or café ----------------------------------------------------------------------------------
select is(pg_temp.move_one(19) ->> 'requested', 'true', 'a new time after the café said yes is a request');
select is(pg_temp.move_one(19) ->> 'requested', 'true', 'tapping again too');
reset role;
select is((select count(*)::int from public.event_requests q where q.event_id = pg_temp.ev('One')), 2, 'and it is the same request');
select pg_temp.login(4);
select is((public.event_page(pg_temp.ev('One')) ->> 'starts_at')::timestamptz, pg_temp.t(3, 18), 'the old time stands');
select pg_temp.login(1);
select is(pg_temp.pick(public.organiser_events(pg_temp.com(1)), pg_temp.ev('One'), 'change') - 'answer_by',
  jsonb_build_object('cafe_id', pg_temp.cafe(1), 'starts_at', pg_temp.t(3, 19), 'ends_at', pg_temp.t(3, 21)),
  'the organiser sees what is waiting');
select pg_temp.login(10);
select is(public.owner_event_request(pg_temp.ev('One')) @> jsonb_build_object('is_change', true, 'open', true,
  'starts_at', pg_temp.t(3, 19)), true, 'the café sees the new time');
select is(public.owner_answer_event(pg_temp.ev('One'), false, 'Not that late'),
  '{"already": null, "state": "confirmed"}'::jsonb, 'the café says no');
select is((public.event_page(pg_temp.ev('One')) ->> 'starts_at')::timestamptz, pg_temp.t(3, 18), 'and the event stands as it was');
select pg_temp.login(1);
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('One'), p_cafe_id => pg_temp.cafe(3)) $$),
  '22023 not_partner', 'only a partner café');
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('One'), p_cafe_id => pg_temp.cafe(2),
  p_ends_at => pg_temp.t(3, 24)) $$), '22023 cafe_closed', 'only inside its hours');
select is(public.change_event(pg_temp.ev('One'), p_cafe_id => pg_temp.cafe(2)) ->> 'requested', 'true', 'another café is a request');
select pg_temp.login(10);
select is(public.owner_event_requests(pg_temp.cafe(1)), '[]'::jsonb, 'not to the café it is at');
select pg_temp.login(12);
select is(pg_temp.titles(public.owner_event_requests(pg_temp.cafe(2))), array['One'], 'but to the new one');
select is(public.owner_answer_event(pg_temp.ev('One'), true) ->> 'state', 'confirmed', 'which says yes');
select is((select ((e -> 'cafe' ->> 'id')::uuid, (e ->> 'going')::int)::text from public.event_page(pg_temp.ev('One')) e),
  (pg_temp.cafe(2), 5)::text, 'the event moves and everyone keeps their place');

-- A request that is still waiting changes itself.
select pg_temp.login(1);
select pg_temp.propose('Moving', 6, 18);
select is(public.change_event(pg_temp.ev('Moving'), p_cafe_id => pg_temp.cafe(2)) ->> 'requested', 'true', 'a waiting event moves café');
select pg_temp.login(10);
select is(public.owner_event_requests(pg_temp.cafe(1)), '[]'::jsonb, 'the first café is no longer asked');
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('Moving'), true) $$), 'CF011 not_open',
  'and a late yes from it is refused');
select pg_temp.login(12);
select is(public.owner_event_request(pg_temp.ev('Moving')) @> '{"is_change": false, "open": true, "note": "We sit upstairs"}', true,
  'the second café has the whole request');
select is(public.owner_answer_event(pg_temp.ev('Moving'), true) ->> 'state', 'confirmed', 'and accepts it');

-- The last 3 hours, and cancelling ------------------------------------------------------------------------
reset role;
-- A community posts 10 times a day (test 250): what is there was posted before.
update public.events set created_at = created_at - interval '2 days' where community_id = pg_temp.com(1);
insert into public.events (community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.com(1), pg_temp.cafe(1), t.title, now() + t.s, now() + t.s + interval '2 hours', 4, 'confirmed'
  from (values ('Soon', interval '2 hours 59 minutes'), ('Later', interval '3 hours 1 minute')) t(title, s);
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.ev('Soon'), pg_temp.uid(4), 'going', null), (pg_temp.ev('Soon'), pg_temp.uid(5), 'waitlist', now());
select pg_temp.login(1);
select is(pg_temp.refusal(format($$ select public.change_event(pg_temp.ev('Soon'), %s) $$, args)), 'CF016 locked', 'locked: ' || args)
  from (values ('p_cafe_id => pg_temp.cafe(2)'), ($$p_starts_at => now() + interval '4 hours'$$)) t(args);
select is(public.change_event(pg_temp.ev('Soon'), p_capacity => 6, p_description => 'Bring a pen') ->> 'requested', 'false',
  'places and description are not');
select is(public.change_event(pg_temp.ev('Later'), p_ends_at => now() + interval '6 hours') ->> 'answer_by',
  (to_jsonb(now() + interval '1 minute')) #>> '{}', 'just before the lock a change goes out, to be answered by the lock');
select pg_temp.login(4);
select is(pg_temp.refusal($$ select public.cancel_event(pg_temp.ev('Soon')) $$), '42501 not_organiser', 'a customer cannot cancel it');
select pg_temp.login(3);
select is(pg_temp.refusal($$ select public.cancel_event(pg_temp.ev('Soon')) $$), '42501 not_organiser',
  'nor the organiser of another community');
select pg_temp.login(2);
select is(public.cancel_event(pg_temp.ev('Soon'), ' Rain '), jsonb_build_object('cancelled', array[pg_temp.ev('Soon')]),
  'cancelling works in the last 3 hours');
select is(public.cancel_event(pg_temp.ev('Soon'), 'Other'), jsonb_build_object('cancelled', array[pg_temp.ev('Soon')]), 'twice too');
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('Soon'), p_capacity => 8) $$), 'CF011 not_open', 'it cannot change');
select pg_temp.login(4);
select is(public.event_button(pg_temp.ev('Soon')) #- '{cancelled,at}' @> '{"status": "cancelled", "mine": {"status": "going"},
  "button": {"kind": "cancelled"}, "cancelled": {"by": "Host Two", "reason": "Rain"}}', true,
  'button: Event cancelled, who and why, and they keep their row');
select is(pg_temp.rsvp('Soon', 5), 'going', 'the one who had moved up keeps theirs');
select is(pg_temp.refusal($$ select pg_temp.go('Soon') $$), 'CF011 not_open', 'nobody joins a cancelled event');
select pg_temp.login(1);
select pg_temp.propose('Dropped', 7, 18);
select is(jsonb_array_length(public.cancel_event(pg_temp.ev('Dropped')) -> 'cancelled'), 1, 'a waiting request can be cancelled');
select pg_temp.login(10);
select is(pg_temp.titles(public.owner_event_requests(pg_temp.cafe(1))), array['Later'], 'the café is no longer asked');
select is((select count(*)::int from public.events where title = 'Dropped'), 0, 'and nobody ever sees it');

-- Lapsing -----------------------------------------------------------------------------------------------------
select pg_temp.login(1);
select pg_temp.propose('Slow', 8, 18);
reset role;
update public.event_requests set answer_by = now() where event_id in (pg_temp.ev('Slow'), pg_temp.ev('Later')) and status = 'open';
select is((select status::text from public.events where id = pg_temp.ev('Slow')), 'requested', 'no job has run');
select pg_temp.login(1);
select is(pg_temp.pick(public.organiser_events(pg_temp.com(1)), pg_temp.ev('Slow'), 'state'), '"lapsed"'::jsonb,
  'after 48 hours it reads as lapsed');
select is(pg_temp.pick(public.organiser_events(pg_temp.com(1)), pg_temp.ev('Later'), 'change'), 'null'::jsonb,
  'a change nobody answered is gone');
select is(pg_temp.pick(public.organiser_events(pg_temp.com(1)), pg_temp.ev('Later'), 'state'), '"confirmed"'::jsonb,
  'and its event stands');
select is(pg_temp.refusal($$ select public.change_event(pg_temp.ev('Slow'), p_capacity => 8) $$), 'CF011 not_open',
  'a lapsed request cannot change');
select pg_temp.login(10);
select is(public.owner_event_requests(pg_temp.cafe(1)), '[]'::jsonb, 'both have left the café''s list');
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('Slow'), true) $$), 'CF017 lapsed', 'too late to accept');
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('Later'), true) $$), 'CF017 lapsed', 'or to accept the change');
reset role;
select is(public.lapse_event_requests(), 1, 'the daily job writes one down');
select is(public.lapse_event_requests(), 0, 'and finds nothing the second time');
select is((select status::text from public.events where id = pg_temp.ev('Slow')), 'lapsed', 'the event is lapsed');
select is((select status::text from public.events where id = pg_temp.ev('Later')), 'confirmed', 'the other is still on');
select pg_temp.login(10);
select is(pg_temp.refusal($$ select public.owner_answer_event(pg_temp.ev('Slow'), true) $$), 'CF017 lapsed', 'the same answer after the job');
select pg_temp.login(1);
select is((pg_temp.propose('Slow', 8, 18) ->> 'answer_by')::timestamptz, now() + interval '48 hours',
  'the same event can be proposed again');
reset role;
select is((select count(*)::int from public.events where title = 'Slow'), 2, 'as a new one');
select pg_temp.login(1);
select is(public.propose_event(pg_temp.com(1), pg_temp.cafe(1), 'Tonight', now() + interval '5 hours',
  now() + interval '7 hours', 10) ->> 'answer_by', (to_jsonb(now() + interval '5 hours')) #>> '{}',
  'an event sooner than 48 hours is answered before it starts');
select pg_temp.login(10);
select public.owner_answer_event((x ->> 'event_id')::uuid, false) from jsonb_array_elements(public.owner_event_requests(pg_temp.cafe(1))) x;

-- Repeating events ------------------------------------------------------------------------------------------------
select pg_temp.login(1);
select is(jsonb_array_length(pg_temp.propose('Weekly', 9, 18, p_repeat => 'weekly') -> 'event_ids'), 4, 'weekly makes four');
select is(jsonb_array_length(pg_temp.propose('Weekly', 9, 18, p_repeat => 'weekly') -> 'event_ids'), 4, 'and the same four again');
select is(jsonb_array_length(pg_temp.propose('Monthly', 9, 12, p_repeat => 'monthly') -> 'event_ids'), 3, 'monthly makes three');
reset role;
select is((select array_agg(starts_at order by starts_at) from public.events where title = 'Weekly'),
  array[pg_temp.t(9, 18), pg_temp.t(16, 18), pg_temp.t(23, 18), pg_temp.t(30, 18)], 'a week apart');
select pg_temp.login(10);
select is(pg_temp.titles(public.owner_event_requests(pg_temp.cafe(1))), array['Monthly', 'Weekly'], 'the café sees each run once');
select public.owner_answer_event(pg_temp.ev('Weekly'), true);
select public.owner_answer_event(pg_temp.ev('Monthly'), false);
select is(array[pg_temp.state('Weekly', 1), pg_temp.state('Weekly', 4), pg_temp.state('Monthly', 1), pg_temp.state('Monthly', 3)],
  array['confirmed', 'confirmed', 'declined', 'declined'], 'and answers it once');
select pg_temp.login(1);
select is(jsonb_array_length(public.cancel_event(pg_temp.ev('Weekly', 1)) -> 'cancelled'), 1, 'one of the run is cancelled');
select is(jsonb_array_length(public.cancel_event(pg_temp.ev('Weekly', 3), '', 'rest') -> 'cancelled'), 2, 'then the rest from the third');
select is(array[pg_temp.state('Weekly', 1), pg_temp.state('Weekly', 2), pg_temp.state('Weekly', 3), pg_temp.state('Weekly', 4)],
  array['cancelled', 'confirmed', 'cancelled', 'cancelled'], 'and the second is still on');

-- Nothing is written past the functions -----------------------------------------------------------------------------------
select throws_ok($$ insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, answer_by)
  values (pg_temp.ev('One'), 'change', pg_temp.cafe(1), now(), now() + interval '1 hour', now()) $$, '42501', null,
  'nobody writes a request directly');
select throws_ok($$ update public.event_rsvps set status = 'going' $$, '42501', null, 'nor an RSVP');
with changed as (update public.events set capacity = 60 returning 1)
select is((select count(*)::int from changed), 0, 'nor, as an organiser, an event');
reset role;

select * from finish();
rollback;
