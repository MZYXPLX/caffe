-- Hangouts: asking, answering, leaving, removing, and who may open whose page meanwhile.
-- docs/contracts/hangouts.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- "ok" when it answered, or the refusal.
create function pg_temp.short(r text) returns text language sql immutable as $$
  select case when r like '{%' then 'ok' else coalesce(r, 'null') end
$$;
-- A team approval, as a reviewer gives it.
create function pg_temp.verify(n integer, p_woman boolean default false) returns void language sql as $$
  update private.verification_tries set state = 'replaced' where user_id = pg_temp.uid(n) and state = 'approved';
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', p_woman, 5, now(), p_woman, now())
$$;
-- Two cafés 5.5 km apart, far from every other one. The secret place is 1.4 km from the first.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, address, status) values
  (true, pg_temp.uid(901), pg_temp.uid(900), 'Café Quiet Corner', 'Quiet Corner', extensions.st_point(10, 10, 4326)::extensions.geography, 'North Side', 'Testville', 'Shop 5, Secret Street, North Side', 'live'),
  (true, pg_temp.uid(902), pg_temp.uid(900), 'South Room', null, extensions.st_point(10, 10.05, 4326)::extensions.geography, 'South Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(903), pg_temp.uid(900), 'Not Yet', null, extensions.st_point(10, 10.01, 4326)::extensions.geography, 'Nowhere', 'Testville', null, 'draft');
create function pg_temp.start(
  n integer, title text default 'Board games', at timestamptz default now() + interval '1 day', people integer default 4,
  women boolean default false, place text default 'House 77, Hidden Lane', lat double precision default 10.0123,
  lon double precision default 10.0045, cafe uuid default null
) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_hangout(%L, %L, %L, %L, %L, %L, %L, %L)', title, at, people, women, cafe, place, lat, lon))
$$;
-- The hangout of person n that was not cancelled.
create function pg_temp.h(n integer) returns uuid language sql as $$
  select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) and h.cancelled_at is null
$$;
create function pg_temp.page(n integer, hangout uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.hangout_page(%L)', hangout))::jsonb
$$;
create function pg_temp.do_(n integer, what text, hangout uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.%I(%L)', what, hangout))
$$;
create function pg_temp.answer(n integer, hangout uuid, person integer, yes boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.answer_hangout_request(%L, %L, %L)', hangout, pg_temp.uid(person), yes))
$$;
-- Person n asks and the starter says yes.
create function pg_temp.let_in(starter integer, hangout uuid, variadic people integer[]) returns text language plpgsql as $$
declare
  n integer;
  r text := 'ok';
begin
  foreach n in array people loop
    if pg_temp.short(pg_temp.do_(n, 'ask_hangout', hangout)) <> 'ok' then return n || ' could not ask'; end if;
    if pg_temp.short(pg_temp.answer(starter, hangout, n, true)) <> 'ok' then return n || ' was not let in'; end if;
  end loop;
  return r;
end $$;
-- What a hangout looks like for person n: status, their own state, the button, and whether the place is in it.
create function pg_temp.look(n integer, hangout uuid) returns text language sql as $$
  select coalesce((select concat_ws(' ', p ->> 'status', p #>> '{mine,status}', coalesce(p #>> '{button,kind}', '-'),
                     case when jsonb_typeof(p -> 'place') = 'object' then 'place' else 'no place' end)
                     from pg_temp.page(n, hangout) p where jsonb_typeof(p) = 'object'), 'nothing')
$$;
-- The state of each person's row, by number.
create function pg_temp.states(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(p.user_id::text, 4), '0') || ' ' || p.state, ', ' order by p.user_id), 'nobody')
    from private.hangout_people p where p.hangout_id = hangout and p.user_id is not null
$$;
-- Who is in the chat of a hangout now.
create function pg_temp.chat(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(m.user_id::text, 4), '0'), ' ' order by m.user_id), 'nobody')
    from private.chats c join private.chat_members m on m.chat_id = c.id where c.hangout_id = hangout and m.left_at is null and m.user_id is not null
$$;
-- The titles of person n's notices about hangouts since the last time, by title.
create table pg_temp.told_before (id bigint);
create function pg_temp.told(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.title, ' + ' order by x.title, x.id), 'nothing') into r
    from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'hangout' and x.id not in (select b.id from pg_temp.told_before b);
  insert into pg_temp.told_before select x.id from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300127' || lpad(n::text, 4, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Person' || ltrim(right(id::text, 4), '0') || ' Example' where id::text like '12700000%';
insert into public.admins (user_id) values (pg_temp.uid(20));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 20) n;

-- Asking, answering, leaving, and who may open whose page meanwhile. A hangout of 1 for two people.
select pg_temp.verify(n) from generate_series(1, 9) n;
insert into public.devices (id, user_id, platform, push_token) select pg_temp.uid(700 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[hangout-' || n || ']' from generate_series(1, 4) n;
select is(pg_temp.short(pg_temp.start(1, people => 2)), 'ok', 'a hangout for two');
create table pg_temp.ids as select pg_temp.h(1) as id;
create function pg_temp.x() returns uuid language sql as $$ select id from pg_temp.ids $$;
create function pg_temp.tie(viewer integer, person integer) returns text language sql as $$
  select coalesce(private.hangout_tie(pg_temp.uid(viewer), pg_temp.uid(person)), '-')
$$;
create function pg_temp.opens(viewer integer, person integer) returns text language sql as $$
  select pg_temp.act(viewer, format('select public.person_page(%L)', pg_temp.uid(person)))::jsonb ->> 'state'
$$;
-- Who waits and who goes, as the starter reads it.
create function pg_temp.desk() returns text language sql as $$
  select concat_ws(' ', case when (r ->> 'full')::boolean then 'full:' else 'room:' end,
           (select coalesce(string_agg(w.value ->> 'name', ' ' order by w.o), 'nobody') from jsonb_array_elements(r -> 'waiting') with ordinality w(value, o)), '/',
           (select coalesce(string_agg(g.value ->> 'name', ' ' order by g.o), 'nobody') from jsonb_array_elements(r -> 'guests') with ordinality g(value, o)))
    from (select pg_temp.act(1, format('select public.hangout_requests(%L)', pg_temp.x()))::jsonb as r) t
$$;
create function pg_temp.pushed(n integer) returns text language sql as $$
  select string_agg(o.title || ': ' || o.body, ' + ' order by o.id) from private.push_outbox o where o.user_id = pg_temp.uid(n) and o.kind = 'hangout'
$$;

-- Asking --------------------------------------------------------------------------------------------
select is(pg_temp.desk(), 'room: nobody / nobody', 'nobody waits');
select is(pg_temp.do_(10, 'ask_hangout', pg_temp.x()), 'CF164 verify', 'somebody not verified cannot ask');
select is(pg_temp.do_(10, 'ask_hangout', pg_temp.uid(999)), 'CF164 verify', 'and learns nothing by it');
select is(pg_temp.do_(0, 'ask_hangout', pg_temp.x()), '42501', 'nor somebody signed out');
select is(pg_temp.do_(1, 'ask_hangout', pg_temp.x()), '22023 yourself', 'nor the starter');
select is(pg_temp.do_(2, 'ask_hangout', pg_temp.uid(999)), 'P0002 not_found', 'nor for one that is not there');
select is(pg_temp.tie(1, 3) || pg_temp.tie(3, 1) || pg_temp.tie(1, 9), '-seen-', 'before: whoever sees the hangout sees who started it, and not the other way');
select is(pg_temp.do_(3, 'ask_hangout', pg_temp.x())::jsonb #>> '{button,kind}', 'requestSent', 'one tap');
select is((select string_agg(pg_temp.short(pg_temp.do_(n, 'ask_hangout', pg_temp.x())), ' ' order by o) from unnest(array[2, 5, 4, 3]) with ordinality u(n, o)), 'ok ok ok ok', 'more ask, and one again');
select is(pg_temp.desk(), 'room: Person3 Person2 Person5 Person4 / nobody', 'in the order they came, each once');
select is((pg_temp.page(1, pg_temp.x()) ->> 'waiting')::integer, 4, 'the starter sees how many');
select is(pg_temp.told(1), 'Person2 asks to join + Person3 asks to join + Person4 asks to join + Person5 asks to join', 'and is told once of each');
select is((select n.target from public.notifications n where n.user_id = pg_temp.uid(1) and n.kind = 'hangout' order by n.id limit 1), jsonb_build_object('screen', 'hangoutRequests', 'hangoutId', pg_temp.x()), 'which opens the requests');
select is((select o.title || ': ' || o.body from private.push_outbox o where o.user_id = pg_temp.uid(1) order by o.id limit 1), 'Someone asks to join your hangout: Open the app to answer.', 'no name and no title on a locked screen');
select is(pg_temp.tie(1, 3) || ' ' || pg_temp.tie(3, 1), 'together together', 'a request ties the two');
select is(pg_temp.opens(1, 3), 'open', 'so the starter can look at who asks (7.15)');
select is(pg_temp.tie(3, 2) || pg_temp.tie(2, 5), '--', 'two who wait see nothing of each other');
select is(pg_temp.chat(pg_temp.x()), '1', 'nobody is in the chat yet');

-- Answering -----------------------------------------------------------------------------------------
select is(pg_temp.answer(2, pg_temp.x(), 3, true), 'P0002 not_found', 'only the starter answers');
select is(pg_temp.answer(1, pg_temp.x(), 9, true), 'P0002 not_found', 'and only who asked');
select is(pg_temp.act(1, format('select public.answer_hangout_request(%L, %L, null)', pg_temp.x(), pg_temp.uid(3))), '22023 accept', 'yes or no');
select is(pg_temp.answer(1, pg_temp.x(), 5, true)::jsonb ->> 'going', '1', '5 is in, before those who came first');
select is(pg_temp.desk(), 'room: Person3 Person2 Person4 / Person5', 'and out of the list');
select is(pg_temp.short(pg_temp.answer(1, pg_temp.x(), 5, true)), 'ok', 'twice changes nothing');
select is(pg_temp.told(5), 'You are going to Board games', 'they are told, once');
select is(pg_temp.chat(pg_temp.x()), '1 5', 'and in the chat');
select is(pg_temp.look(5, pg_temp.x()), 'coming going youAreGoing place', 'with the place');
select is(pg_temp.short(pg_temp.answer(1, pg_temp.x(), 2, true)), 'ok', 'a second one');
select is(pg_temp.pushed(2), 'You are going to a hangout: Open the app to see where it is.', 'the push says neither which nor where');
select is(pg_temp.answer(1, pg_temp.x(), 3, true), 'CF181 full', 'and no more than two');
select is(pg_temp.desk(), 'full: Person3 Person4 / Person2 Person5', 'the others still wait');
select is(pg_temp.do_(6, 'ask_hangout', pg_temp.x()), 'CF181 full', 'nobody new can ask');
select is(pg_temp.tie(5, 2) || ' ' || pg_temp.tie(2, 5) || ' ' || pg_temp.tie(6, 5) || ' ' || pg_temp.tie(5, 6), 'together together seen -', 'who goes sees who goes, others see them too');
select is(pg_temp.short(pg_temp.answer(1, pg_temp.x(), 4, false)), 'ok', '4 is declined');
select is(pg_temp.told(4), 'There is no place for you in this hangout', 'and told kindly, without a reason');
select is(pg_temp.tie(1, 4) || pg_temp.opens(1, 4), '-unavailable', 'their page closes with the answer');
select is(pg_temp.do_(4, 'ask_hangout', pg_temp.x()), 'CF182 declined', 'they cannot ask again');
select is(pg_temp.answer(1, pg_temp.x(), 4, true), 'P0002 not_found', 'nor be let in after all');

-- Leaving and withdrawing ---------------------------------------------------------------------------
select is(pg_temp.do_(3, 'leave_hangout', pg_temp.x()), 'P0002 not_found', 'whoever waits has nothing to leave');
select is(pg_temp.do_(5, 'leave_hangout', pg_temp.x())::jsonb #>> '{button,kind}', 'ask', '5 leaves, and could ask again');
select is(pg_temp.look(5, pg_temp.x()), 'coming none ask no place', 'the place is gone for them');
select is(pg_temp.chat(pg_temp.x()), '1 2', 'the chat too');
select is(pg_temp.told(1), 'Person5 left your hangout', 'the starter is told');
select is(pg_temp.tie(1, 5) || pg_temp.tie(2, 5) || pg_temp.tie(5, 2), '--seen', 'their page closes for those who stay');
select is(pg_temp.do_(1, 'leave_hangout', pg_temp.x()), 'P0002 not_found', 'the starter cancels, and does not leave');
select is(pg_temp.do_(5, 'ask_hangout', pg_temp.x())::jsonb #>> '{mine,status}', 'asked', '5 asks again');
select is(pg_temp.desk(), 'room: Person3 Person5 / Person2', 'at the end of the line');
select is(pg_temp.told(1), 'nothing', 'asking twice sends one notice');
select is(pg_temp.do_(3, 'withdraw_hangout_request', pg_temp.x())::jsonb #>> '{mine,status}', 'none', '3 takes it back');
select is(pg_temp.answer(1, pg_temp.x(), 3, true), 'P0002 not_found', 'too late to let them in');
select is(pg_temp.desk(), 'room: Person5 / Person2', 'and they are not in the list');
select is(pg_temp.tie(1, 3), '-', 'nor is their page open');
select is(pg_temp.do_(2, 'withdraw_hangout_request', pg_temp.x())::jsonb #>> '{mine,status}', 'going', 'withdrawing once accepted takes nobody out');
select is(pg_temp.do_(7, 'withdraw_hangout_request', pg_temp.x()), 'P0002 not_found', 'there is nothing to withdraw without a request');

-- Removing ------------------------------------------------------------------------------------------
create function pg_temp.remove(n integer, person integer) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.remove_from_hangout(%L, %L)', pg_temp.x(), pg_temp.uid(person))))
$$;
select pg_temp.told(2);
select is(pg_temp.remove(2, 1) || ', ' || pg_temp.remove(1, 5) || ', ' || pg_temp.remove(1, 9), 'P0002 not_found, P0002 not_found, P0002 not_found', 'only the starter, and only who is going');
select is(pg_temp.remove(1, 2), 'ok', '2 is removed');
select is(pg_temp.told(2), 'There is no place for you in this hangout', 'told in the same words as somebody declined');
select is(pg_temp.look(2, pg_temp.x()), pg_temp.look(4, pg_temp.x()), 'and it looks the same');
select is(pg_temp.chat(pg_temp.x()), '1', 'out of the chat');
select is(pg_temp.act(2, 'select public.my_chats()')::jsonb -> 'chats', '[]', 'which is not in their list');
select is(pg_temp.do_(2, 'ask_hangout', pg_temp.x()), 'CF182 declined', 'they cannot ask again');
select is(pg_temp.remove(1, 2), 'ok', 'twice changes nothing');
select is(pg_temp.states(pg_temp.x()), '2 removed, 3 withdrawn, 4 declined, 5 asked', 'one row for each');

-- Hiding: neither sees the other, and nobody is taken out.
select pg_temp.act(1, format('select public.hide_person(%L)', pg_temp.uid(5)));
select is(pg_temp.desk() || ', ' || pg_temp.answer(1, pg_temp.x(), 5, true), 'room: nobody / nobody, P0002 not_found', 'a request of somebody the starter hid does not reach them');
select is(pg_temp.look(5, pg_temp.x()), 'nothing', 'nor does the hangout reach that person');
select pg_temp.act(1, format('select public.unhide_person(%L)', pg_temp.uid(5)));
select is(pg_temp.let_in(1, pg_temp.x(), 5, 3), 'ok', 'both are let in');
select pg_temp.act(5, format('select public.hide_person(%L)', pg_temp.uid(3)));
select is(pg_temp.look(3, pg_temp.x()), 'coming going youAreGoing place', 'hiding takes nobody out');
select is(pg_temp.page(5, pg_temp.x()) ->> 'guests', '[]', 'the hidden one is left out for them');
select is(pg_temp.desk(), 'full: nobody / Person5 Person3', 'and there for the starter');

-- At the start --------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.act(1, format('select public.change_hangout(%L, p_people => 3)', pg_temp.x()))), 'ok', 'room for one more');
select is(pg_temp.short(pg_temp.do_(6, 'ask_hangout', pg_temp.x())), 'ok', 'who asks');
update private.hangouts set starts_at = now() where id = pg_temp.x();
select is(pg_temp.desk(), 'room: nobody / Person5 Person3', 'at the start nobody waits any more');
select is(pg_temp.look(6, pg_temp.x()), 'on none over no place', 'the request lapsed');
select is(pg_temp.answer(1, pg_temp.x(), 6, true), 'CF183 started', 'nobody is let in');
select is(pg_temp.do_(7, 'ask_hangout', pg_temp.x()), 'CF183 started', 'and nobody asks');
select is(pg_temp.tie(1, 6) || pg_temp.tie(6, 1) || pg_temp.tie(7, 5), '---', 'the pages close for those who are not in it');
select is(pg_temp.tie(1, 5) || ' ' || pg_temp.tie(3, 5), 'together together', 'and stay open among the others');
select private.clean_hangouts();
select is(pg_temp.states(pg_temp.x()), '2 removed, 3 accepted, 4 declined, 5 accepted, 6 lapsed', 'the night job writes it down');
select is((select h.starter_id is not null and exists (select 1 from private.hangout_places p where p.hangout_id = h.id) from private.hangouts h where h.id = pg_temp.x()), true, 'and touches nothing else');
select pg_temp.told(1);
select is(pg_temp.short(pg_temp.do_(3, 'leave_hangout', pg_temp.x())), 'ok', 'leaving works while it is on');
select is(pg_temp.chat(pg_temp.x()) || ', ' || pg_temp.told(1), '1 5, nothing', 'they are out of the chat, and nobody is told');
update private.hangouts set starts_at = now() - interval '25 hours' where id = pg_temp.x();
select is(pg_temp.do_(5, 'leave_hangout', pg_temp.x()), 'CF183 over', 'not once it is over');
select is(pg_temp.tie(1, 5) || ' ' || pg_temp.tie(5, 1), 'seen seen', 'names in a chat that can be read still open');
delete from private.chats where hangout_id = pg_temp.x();
select is(pg_temp.tie(1, 5) || pg_temp.opens(1, 5), '-unavailable', 'until the chat is gone');
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(5));
select is(pg_temp.tie(1, 5), 'together', 'friends need no hangout');

-- Limits --------------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.start(8)), 'ok', 'another hangout');
insert into private.chat_counts (user_id, what, n) values (pg_temp.uid(9), 'hangout_ask', 20);
select is(pg_temp.do_(9, 'ask_hangout', pg_temp.h(8)), 'CF122 day', 'twenty requests a day');
update private.chat_counts set since = now() - interval '24 hours' where user_id = pg_temp.uid(9);
select is(pg_temp.short(pg_temp.do_(9, 'ask_hangout', pg_temp.h(8))), 'ok', 'and the next day again');

select * from finish();
rollback;
