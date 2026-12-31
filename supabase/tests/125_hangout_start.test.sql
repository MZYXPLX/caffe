-- Hangouts: starting, changing and cancelling one, what the server takes, and how it names the neighbourhood.
-- docs/contracts/hangouts.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
-- Two cafés 5.5 km apart, far from every other one, and two more beside the first, so that its neighbourhood does not say
-- which one it is. The secret place is 1.4 km from the first.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, address, status) values
  (true, pg_temp.uid(901), pg_temp.uid(900), 'Café Quiet Corner', 'Quiet Corner', extensions.st_point(10, 10, 4326)::extensions.geography, 'North Side', 'Testville', 'Shop 5, Secret Street, North Side', 'live'),
  (true, pg_temp.uid(904), pg_temp.uid(900), 'Second Room', null, extensions.st_point(9.999, 10, 4326)::extensions.geography, 'North Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(905), pg_temp.uid(900), 'Third Room', null, extensions.st_point(9.998, 10, 4326)::extensions.geography, 'North Side', 'Testville', null, 'live'),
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
-- The line under the newest notice of person n.
create function pg_temp.line(n integer) returns text language sql as $$
  select x.body from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'hangout' order by x.id desc limit 1
$$;
create function pg_temp.told(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.title, ' + ' order by x.title, x.id), 'nothing') into r
    from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'hangout' and x.id not in (select b.id from pg_temp.told_before b);
  insert into pg_temp.told_before select x.id from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300125' || lpad(n::text, 4, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Person' || ltrim(right(id::text, 4), '0') || ' Example' where id::text like '12500000%';
insert into public.admins (user_id) values (pg_temp.uid(20));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 20) n;

-- Verified: 1 to 8, 1 and 8 as women. 9 is not, 10 has not accepted the terms, 11 is suspended.
select pg_temp.verify(n, n in (1, 8)) from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]) n;
delete from private.meeting_terms_acceptances where user_id = pg_temp.uid(10);
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(11), 'Rude messages');

-- Who can start --------------------------------------------------------------------------------------
select is(pg_temp.start(0), '42501', 'not signed in');
select is(pg_temp.start(9), 'CF164 verify', 'not verified');
select is(pg_temp.start(10), 'CF070 terms', 'the terms for meeting people come first');
select is(pg_temp.start(11), 'CF071 suspended', 'nobody whom the team suspended');

-- What it takes --------------------------------------------------------------------------------------
select is(pg_temp.start(1, title => ' '), '22023 title', 'a title is needed');
select is(pg_temp.start(1, title => repeat('a', 61)), '22023 title', 'of 60 characters at most');
select is(pg_temp.start(1, title => 'A blockedwordexample night'), 'CF073 words', 'the word filter covers the title');
select is(pg_temp.start(1, title => 'Call 0300 1234567'), 'CF074 contact', 'and no phone number is in it');
select is(pg_temp.start(1, at => now()), '22023 starts_at', 'it has to be still to come');
select is(pg_temp.start(1, at => null), '22023 starts_at', 'and to have a time');
select is(pg_temp.start(1, at => ((private.lahore_date(now()) + 15)::timestamp at time zone 'Asia/Karachi')), '22023 starts_at', 'at most 14 days ahead');
select is(pg_temp.start(1, people => 1), '22023 people', 'for 2 people at least');
select is(pg_temp.start(1, people => 9), '22023 people', 'and 8 at most');
select is(pg_temp.start(1, people => null), '22023 people', 'the number is needed');
select is(pg_temp.start(1, place => ' '), '22023 place', 'a place is needed');
select is(pg_temp.start(1, place => 'The blockedwordexample house'), 'CF073 words', 'the word filter covers the place');
select is(pg_temp.start(1, lat => null), '22023 point', 'free text comes with a point');
select is(pg_temp.start(1, lat => 95), '22023 point', 'on this earth');
select is(pg_temp.start(1, lat => 40, lon => 40), '22023 point', 'and not too far from every partner café');
select is(pg_temp.start(1, cafe => pg_temp.uid(999)), '22023 cafe', 'no such café');
select is(pg_temp.start(1, cafe => pg_temp.uid(903)), '22023 cafe', 'a café that is not live is none');
select is(pg_temp.start(2, women => true), 'CF184 women', 'a man cannot make one women-only');

-- Everybody reads the title, so it does not say where.
select is(pg_temp.start(1, title => 'Games on HIDDEN lane'), 'CF186 place_in_title', 'a part of the address is not in the title');
select is(pg_temp.start(1, title => 'Evening at quiet corner', cafe => pg_temp.uid(901)), 'CF186 place_in_title', 'nor the short name of the café');
select is(pg_temp.start(1, title => 'Cafe Quiet Corner, again', cafe => pg_temp.uid(901)), 'CF186 place_in_title', 'nor its whole name');
select is(pg_temp.start(1, title => 'Secret Street walk', cafe => pg_temp.uid(901)), 'CF186 place_in_title', 'nor its street');
select is((select count(*)::integer from private.hangouts), 0, 'nothing was written');

-- Starting ------------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.start(1, title => E'  North \n Side games ', women => true)), 'ok', 'the neighbourhood may be in the title');
select is((select concat_ws(' | ', h.title, h.area, h.city, h.people, h.women_only) from private.hangouts h), 'North Side games | North Side | Testville | 4 | t', 'saved, with the neighbourhood of the nearest café');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(1, pg_temp.h(1))) k),
  'area button chat_id city coming day going guests id mine now people place places_left starter starts_at status title until verify waiting where women_only', 'these and no more');
select is(pg_temp.page(1, pg_temp.h(1)) -> 'place', '{"kind": "elsewhere", "name": "House 77, Hidden Lane", "lat": 10.0123, "lon": 10.0045}', 'the starter gets the place');
select is(pg_temp.look(1, pg_temp.h(1)), 'coming starter - place', 'as theirs');
select is((select concat_ws(' | ', c.title, c.closes_at = h.starts_at + interval '24 hours') from private.chats c join private.hangouts h on h.id = c.hangout_id), 'North Side games | t', 'its chat is there, until 24 hours after the start');
select is(pg_temp.chat(pg_temp.h(1)), '1', 'with the starter in it');
select is(pg_temp.start(1), 'CF180 one_open', 'one at a time');
select is(pg_temp.act(1, 'select public.my_hangouts()')::jsonb ->> 'own', pg_temp.h(1)::text, 'and which one is in the list');
create function pg_temp.hint_of_start(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  begin
    perform public.start_hangout('Another', now() + interval '1 day', 4, false, pg_temp.uid(901));
  exception when others then
    get stacked diagnostics r = pg_exception_hint;
  end;
  return r;
end $$;
select is(pg_temp.hint_of_start(1), pg_temp.h(1)::text, 'the refusal says which one too');

select is(pg_temp.short(pg_temp.start(2, lat => 10.045, lon => 10)), 'ok', 'nearer to the other café');
select is((select h.area from private.hangouts h where h.id = pg_temp.h(2)), 'South Side', 'its neighbourhood');
select is(pg_temp.short(pg_temp.start(3, lat => 10.3, lon => 10)), 'ok', 'far from every neighbourhood');
select is(pg_temp.page(5, pg_temp.h(3)) -> 'area', 'null', 'then no neighbourhood');
select is(pg_temp.page(5, pg_temp.h(3)) ->> 'city', 'Testville', 'and the city alone');
select is(pg_temp.short(pg_temp.start(4, cafe => pg_temp.uid(901), place => 'ignored', lat => 50, lon => 50)), 'ok', 'at a café');
select is(pg_temp.page(4, pg_temp.h(4)) -> 'place', jsonb_build_object('kind', 'cafe', 'cafe', jsonb_build_object('id', pg_temp.uid(901), 'brand_id', pg_temp.uid(900),
  'name', 'Café Quiet Corner', 'area', 'North Side', 'city', 'Testville', 'address', 'Shop 5, Secret Street, North Side', 'lat', 10, 'lon', 10)), 'with what a route needs');
select is(pg_temp.short(pg_temp.start(12, at => ((private.lahore_date(now()) + 14)::timestamp + interval '23 hours') at time zone 'Asia/Karachi')), 'ok', 'late on the 14th day');

-- Nobody floods the list.
create function pg_temp.start_and_cancel(n integer) returns text language plpgsql as $$
declare
  r text := pg_temp.short(pg_temp.start(n));
begin
  if r = 'ok' then return pg_temp.short(pg_temp.do_(n, 'cancel_hangout', pg_temp.h(n))); end if;
  return r;
end $$;
select is((select string_agg(pg_temp.start_and_cancel(5), ', ') from generate_series(1, 6)), 'ok, ok, ok, ok, ok, CF122 day', 'five a day');

-- Changing ------------------------------------------------------------------------------------------
create function pg_temp.change(n integer, hangout uuid, what text) returns text language sql as $$
  select pg_temp.act(n, format('select public.change_hangout(%L, %s)', hangout, what))
$$;
select is(pg_temp.change(3, pg_temp.h(2), 'p_title => ''Mine now'''), 'P0002 not_found', 'only the starter changes it');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), 'p_women_only => false')), 'ok', 'the same again is no change');
select is(pg_temp.change(2, pg_temp.h(2), 'p_women_only => true'), 'CF184 women', 'not to women-only by a man');
select is(pg_temp.let_in(2, pg_temp.h(2), 3, 4, 6), 'ok', 'three are going');
select pg_temp.told(n) from unnest(array[3, 4, 6]) n;
select is(pg_temp.change(2, pg_temp.h(2), 'p_people => 2'), 'CF185 going', 'not fewer than are going');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), 'p_people => 3, p_title => ''Card games''')), 'ok', 'a new title and number');
select is((select c.title from private.chats c where c.hangout_id = pg_temp.h(2)), 'Card games', 'the chat has the title too');
select is(pg_temp.told(3), 'nothing', 'nobody is told of those');
select is(pg_temp.page(3, pg_temp.h(2)) #>> '{place,name}', 'House 77, Hidden Lane', 'the place is as it was');

insert into public.devices (user_id, platform, push_token) values (pg_temp.uid(3), 'android', 'ExponentPushToken[125-3]');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), format('p_starts_at => %L', now() + interval '2 days'))), 'ok', 'another day');
select is(pg_temp.told(3) || ', ' || pg_temp.told(6), 'A hangout has changed, A hangout has changed', 'everybody going is told');
select is(pg_temp.line(3), 'Card games, ' || private.when_text(now() + interval '2 days') || '. The time has changed. You keep your place, and you can leave if it does not suit you.', 'and reads what changed, and the new time');
select is((select c.closes_at from private.chats c where c.hangout_id = pg_temp.h(2)), now() + interval '3 days', 'and the chat closes a day later');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), 'p_place => ''House 78, Hidden Lane'', p_lat => 10.0124, p_lon => 10.0045')), 'ok', 'another place');
select is(pg_temp.told(3), 'A hangout has changed', 'they are told');
select is(pg_temp.line(3), 'Card games, ' || private.when_text(now() + interval '2 days') || '. The place has changed. You keep your place, and you can leave if it does not suit you.', 'that the place is another one, and not which');
select is((select concat_ws(' | ', h.area, pg_temp.page(3, h.id) #>> '{place,name}') from private.hangouts h where h.id = pg_temp.h(2)), 'North Side | House 78, Hidden Lane', 'and find it in the app, the neighbourhood too');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), format('p_starts_at => %L, p_cafe_id => %L', now() + interval '3 days', pg_temp.uid(901)))), 'ok', 'both, and to a café');
select is(pg_temp.told(3), 'A hangout has changed', 'one notice for the two');
select is(pg_temp.line(3), 'Card games, ' || private.when_text(now() + interval '3 days') || '. The time and the place have changed. You keep your place, and you can leave if it does not suit you.', 'which says both');
select is((select concat_ws(' | ', o.title, o.body) from private.push_outbox o where o.user_id = pg_temp.uid(3) order by o.id desc limit 1), 'A hangout has changed | Open the app to see it.', 'on a locked screen not even the title');
select is(pg_temp.page(3, pg_temp.h(2)) #>> '{place,cafe,id}', pg_temp.uid(901)::text, 'the café');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), format('p_cafe_id => %L', pg_temp.uid(901)))), 'ok', 'the same café again');
select is(pg_temp.told(3), 'nothing', 'is no change');
select is(pg_temp.change(2, pg_temp.h(2), 'p_title => ''The quiet corner games'''), 'CF186 place_in_title', 'a new title does not say where either');
select is(pg_temp.short(pg_temp.change(2, pg_temp.h(2), 'p_place => ''Flat 9, Old Mill'', p_lat => 10.0124, p_lon => 10.0045, p_title => ''Quiet corner games''')), 'ok', 'when it is not there any more it may');
select is(pg_temp.change(2, pg_temp.h(2), format('p_cafe_id => %L', pg_temp.uid(901))), 'CF186 place_in_title', 'and a new place is held against the title');
select is(pg_temp.change(2, pg_temp.h(2), 'p_place => ''Somewhere'''), '22023 point', 'a place needs its point here too');
select is(pg_temp.change(2, pg_temp.h(2), format('p_starts_at => %L', now() - interval '1 minute')), '22023 starts_at', 'and a time to come');
select ok(not exists (select 1 from public.notifications n where n.kind = 'hangout' and concat_ws(' ', n.title, n.body, n.target) ~* 'hidden lane|house 7|quiet corner,|secret street|\m10\.012[34]\M'), 'no notice said where');

select is(pg_temp.let_in(1, pg_temp.h(1), 8), 'ok', 'a woman is going to the women-only one');
select is(pg_temp.change(1, pg_temp.h(1), 'p_women_only => false'), 'CF185 who', 'who can ask is fixed now');

-- Turned women-only while a man and a woman wait: the man waits no longer, and is told nothing.
select pg_temp.do_(1, 'cancel_hangout', pg_temp.h(1));
select is(pg_temp.short(pg_temp.start(1)), 'ok', 'another one, for everybody');
select is(pg_temp.short(pg_temp.do_(7, 'ask_hangout', pg_temp.h(1))) || pg_temp.short(pg_temp.do_(8, 'ask_hangout', pg_temp.h(1))), 'okok', 'a man and a woman ask');
select pg_temp.told(n) from unnest(array[7, 8]) n;
select is(pg_temp.short(pg_temp.change(1, pg_temp.h(1), 'p_women_only => true')), 'ok', 'women only from now on');
select is(pg_temp.states(pg_temp.h(1)), '7 lapsed, 8 asked', 'his request is gone');
select is(pg_temp.look(7, pg_temp.h(1)) || ', ' || pg_temp.told(7), 'nothing, nothing', 'and with it the hangout');

select is((select string_agg(pg_temp.short(pg_temp.change(2, pg_temp.h(2), format('p_starts_at => %L', now() + interval '3 days' + n * interval '1 minute'))), ', ') from generate_series(1, 7) n),
  'ok, ok, ok, ok, ok, ok, CF122 day', 'ten times or places a day');

-- Cancelling ----------------------------------------------------------------------------------------
select is(pg_temp.do_(3, 'cancel_hangout', pg_temp.h(2)), 'P0002 not_found', 'only the starter cancels it');
create table pg_temp.kept as select pg_temp.h(2) as id;
select pg_temp.told(n) from unnest(array[3, 4, 6]) n;
select is(pg_temp.do_(2, 'cancel_hangout', (select id from pg_temp.kept))::jsonb ->> 'status', 'cancelled', 'cancelled');
select is(pg_temp.told(3), 'Quiet corner games is cancelled', 'everybody going is told');
select is(pg_temp.look(3, (select id from pg_temp.kept)), 'cancelled going cancelled no place', 'and the place is not given any more');
select is((select c.closes_at <= now() from private.chats c where c.hangout_id = (select id from pg_temp.kept)), true, 'the chat is closed');
select is(pg_temp.do_(2, 'cancel_hangout', (select id from pg_temp.kept))::jsonb ->> 'status', 'cancelled', 'twice changes nothing');
select is(pg_temp.told(3), 'nothing', 'and tells nobody');
select is(pg_temp.change(2, (select id from pg_temp.kept), 'p_title => ''Again'''), 'CF183 cancelled', 'too late to change it');
select is(pg_temp.short(pg_temp.start(2)), 'ok', 'a new one straight away');
update private.hangouts set starts_at = now() - interval '1 minute' where id = pg_temp.h(2);
select is(pg_temp.do_(2, 'cancel_hangout', pg_temp.h(2)), 'CF183 started', 'not once it began');
select is(pg_temp.change(2, pg_temp.h(2), 'p_title => ''Again'''), 'CF183 started', 'nor a change');
select is(pg_temp.short(pg_temp.start(2)), 'ok', 'but the next one can be started');

select * from finish();
rollback;
