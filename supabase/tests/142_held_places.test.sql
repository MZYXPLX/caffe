-- Holding a place at a paid event: a day before it, ten minutes while it is on, the last place, the waitlist, and the limits.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('14200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1420000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- One value as person n, or "code word" of the refusal; 0 is signed out, -1 the server.
create function pg_temp.as_person(n integer, q text) returns text language plpgsql as $$
declare v text; v_role text := case n when 0 then 'anon' when -1 then 'service_role' else 'authenticated' end;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('role', v_role)
    || case when n > 0 then jsonb_build_object('sub', pg_temp.uid(n)) else '{}' end)::text, true);
  perform set_config('role', v_role, true);
  begin
    execute q into v;
  exception when others then
    get stacked diagnostics v = pg_exception_detail;
    v := sqlstate || ' ' || coalesce(nullif(v, ''), sqlerrm);
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;
create function pg_temp.verify(n integer, woman boolean) returns void language sql as $$
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', woman, 8, now(), now(), woman)
$$;
create function pg_temp.price(n integer, e integer, more text default '') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.set_event_price(%L, 1500, ''until_24h'', ''Half back later.'', ''jazzcash'', ''Sana Example'', ''0300 1234567''%s)::text',
    pg_temp.id('e', e), more))
$$;
create function pg_temp.go(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', e)))
$$;
create function pg_temp.leave(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''status'', x -> ''refund'' ->> ''state'', x -> ''refund'' ->> ''why'') from public.rsvp_cancel(%L) x', pg_temp.id('e', e)))
$$;
create function pg_temp.at(n integer, e integer) returns text language sql as $$
  select r.status::text from public.event_rsvps r where r.event_id = pg_temp.id('e', e) and r.user_id = pg_temp.uid(n)
$$;
create function pg_temp.pay(n integer, e integer) returns uuid language sql as $$
  select p.id from private.payments p where p.event_id = pg_temp.id('e', e) and p.user_id = pg_temp.uid(n) order by p.held_at desc limit 1
$$;
-- State, place, why it ended and the refund of the newest payment.
create function pg_temp.is_now(n integer, e integer) returns text language sql as $$
  select concat_ws(' ', p.state, p.place, p.ended, p.refund, p.refund_why) from private.payments p where p.id = pg_temp.pay(n, e)
$$;
create function pg_temp.send(n integer, e integer) returns text language plpgsql as $$
declare v text := pg_temp.as_person(n, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', e)));
begin
  if v !~ '^\{' then return v; end if;
  return pg_temp.as_person(-1, format('select public.finish_payment_proof(%L, %L)::text', v::jsonb ->> 'id', v::jsonb ->> 'path'));
end $$;
create function pg_temp.answer(n integer, who integer, e integer, yes boolean, reason text default 'nothing_arrived', note text default '') returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''state'', x ->> ''place'') from public.answer_payment(%L, %L, %L, %L) x',
    pg_temp.pay(who, e), yes, case when not yes then reason end, note))
$$;
-- As if the time of the hold had run out, and then the job of every minute.
create function pg_temp.late(n integer, e integer) returns void language sql as $$
  update private.payments p set until = now() - interval '1 second' where p.id = pg_temp.pay(n, e);
  select private.paid_events_job();
$$;
create function pg_temp.told(n integer, k text) returns bigint language sql as $$
  select count(*) from public.notifications x where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) = k
$$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- People: 1 not verified, 2 and 11 to 16 verified men, 3 a verified woman, 4 the organiser and 5 a co-host, 6 a
-- barista of the host café, not verified, 8 its owner, verified, 9 an admin, 10 another community's organiser.
insert into auth.users (id, phone) select pg_temp.uid(n), '923001420' || lpad(n::text, 3, '0') from generate_series(1, 47) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '14200000-%';
select pg_temp.verify(n, n = 3) from unnest(array[2, 3, 4, 5, 8, 10, 11, 12, 13, 14, 15, 16] || array(select generate_series(20, 47))) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status)
select true, pg_temp.id('c', n), pg_temp.id('b', 1), name, null, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', n || ' Copperfield Road, Gulberg III', 'live'
  from (values (1, 'Lantern Coffee House'), (2, 'Bramble Rooms')) x(n, name);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f', 2), pg_temp.id('c', 1), 'Hina', 'barista', pg_temp.uid(6)),
  (pg_temp.id('f', 3), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(8));
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-142', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-142', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Sana'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host'),
  (pg_temp.id('a', 2), pg_temp.uid(10), 'organiser', 'Other');
-- 1 in five days with 4 places, 2 with approval, 3 in ten hours, 4 like 1 and in one run with 5, 6 with walk-ins.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins, series_id)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + later, now() + later + interval '2 hours', 4,
       'confirmed', 'open', n = 2, n = 6, case when n in (4, 5) then pg_temp.id('d', 1) end
  from (values (1, interval '5 days'), (2, interval '5 days'), (3, interval '10 hours'), (4, interval '5 days'), (5, interval '12 days'), (6, interval '5 days')) x(n, later);
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Met her'')', pg_temp.uid(4)));
select is(pg_temp.price(4, e), '{"held": 0, "events": 1}', 'a price') from unnest(array[1, 2, 6]) e;
-- Two who were going before it had one: they pay nothing.
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', 1), pg_temp.uid(n), 'going' from unnest(array[46, 47]) n;

select is(pg_temp.go(n, 1), got, 'a place: ' || who) from (values (0, '42501 permission denied for function rsvp_going', 'signed out'), (1, 'CF164 verify', 'not verified'),
  (6, 'CF164 verify', 'the café''s barista, not verified'), (2, 'held', 'verified'), (4, 'CF225 host', 'the organiser'), (5, 'CF225 host', 'the co-host'), (10, 'held', 'another organiser')) x(n, got, who);
select is((select concat_ws(' ', p.hold, p.until between now() + interval '23 hours' and now() + interval '25 hours') from private.payments p where p.id = pg_temp.pay(2, 1)), 'tap t', 'held for a day');
select is(pg_temp.go(2, 1) || ' ' || (select count(*) from private.payments p where p.user_id = pg_temp.uid(2)), 'held 1', 'a second tap finds the first');
select is(pg_temp.go(11, 1), 'waitlist', 'held places are taken places');
select is((select public.going_count(e) || ' ' || public.places_left(e) from public.events e where e.id = pg_temp.id('e', 1)), '2 0', 'but nobody counts as going');
select is(pg_temp.as_person(n, format('select public.event_button(%L) -> ''button'' ->> ''kind''', pg_temp.id('e', 1))), got, 'the button of ' || n) from (values (2, 'pay'), (46, 'youAreGoing'), (4, null), (11, 'onWaitlist')) x(n, got);
select is(pg_temp.as_person(2, $$select x -> 'payment' ->> 'state' from jsonb_array_elements(public.my_events()) x where x ->> 'title' = 'Evening 1'$$), 'holding', 'a held place is among my events');

-- Time runs out ---------------------------------------------------------------------------------------------------
update private.payments set until = now() - interval '1 second' where id = pg_temp.pay(2, 1);
select is((select public.places_left(e) from public.events e where e.id = pg_temp.id('e', 1)), 1, 'a hold that ran out is a free place at once');
select is(pg_temp.as_person(2, format('select public.event_button(%L) -> ''button'' ->> ''kind''', pg_temp.id('e', 1))), 'going', 'and its button starts again');
select private.paid_events_job();
select is(pg_temp.at(2, 1) || ', ' || pg_temp.is_now(2, 1), 'cancelled, lapsed gone lapsed', 'the job gives it back');
select is(pg_temp.told(2, 'pay_lapsed'), 1::bigint, 'and says so');
select is(pg_temp.at(11, 1), 'held', 'the first who waits gets a hold');
select is((select concat_ws(' ', p.hold, p.until between now() + interval '11 hours' and now() + interval '13 hours') from private.payments p where p.id = pg_temp.pay(11, 1)), 'waitlist t', 'of 12 hours, as they may be asleep');
select is(pg_temp.told(11, 'pay_hold'), 1::bigint, 'with a notice');
select is(pg_temp.send(2, 1), 'CF195 no_hold', 'a proof after the time is refused');
select private.paid_events_job();
select is((select count(*) from private.payments p where p.event_id = pg_temp.id('e', 1)), 3::bigint, 'the job does nothing twice');

-- The last place goes to one person, and nobody passes those who wait ----------------------------------------------------
select is(pg_temp.go(12, 1) || ' ' || pg_temp.go(13, 1), 'waitlist waitlist', 'two wait');
select is(pg_temp.leave(10, 1), 'cancelled', 'giving back a place that was not paid: no refund');
select is(concat_ws(' ', pg_temp.at(12, 1), pg_temp.at(13, 1), pg_temp.is_now(10, 1)), 'held waitlist released gone cancelled', 'the first of the two has it');
select is((select public.places_left(e) from public.events e where e.id = pg_temp.id('e', 1)), 0, 'and it is full');

-- The same place again and again ------------------------------------------------------------------------------------------
select is(string_agg(pg_temp.go(14, 6) || ' ' || pg_temp.leave(14, 6), ' ' order by i), 'held cancelled held cancelled held cancelled', 'three holds given back') from generate_series(1, 3) i;
select is(pg_temp.go(14, 6), 'CF192 hold_limit', 'no fourth');
select is(pg_temp.go(14, 2), 'pending', 'at this event only');

-- Approval -------------------------------------------------------------------------------------------------------------------
select is(pg_temp.go(n, 2), 'pending', 'asking comes first') from unnest(array[2, 15]) n;
create function pg_temp.reply(who integer, a text) returns text language sql as $$
  select pg_temp.as_person(4, format('select public.answer_join_request(%L, %L, %L) ->> ''status''', pg_temp.id('e', 2), pg_temp.uid(who), a))
$$;
select is(pg_temp.reply(2, 'approve') || ' ' || pg_temp.reply(2, 'approve'), 'held held', 'a yes is a held place, also twice');
select is((select concat_ws(' ', p.hold, p.until > now() + interval '23 hours') from private.payments p where p.id = pg_temp.pay(2, 2)), 'early t', 'with 24 hours to pay');
select is(pg_temp.reply(15, 'decline'), 'declined', 'a no is a no');

-- While nobody may collect -----------------------------------------------------------------------------------------------------
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, false, ''Stop'')', pg_temp.uid(4)));
select is(pg_temp.go(15, 6), 'CF194 paused', 'no new places');
select is(pg_temp.reply(14, 'approve'), 'CF194 paused', 'nor by a yes');
select is(pg_temp.as_person(2, format('select concat_ws('' '', x ->> ''taking'', jsonb_typeof(x -> ''details''), x::text ~ ''Sana|1234567'') from public.my_payment(%L) x', pg_temp.id('e', 2))), 'false null f', 'nobody is shown the account');
select is((select count(*) from private.payment_detail_reads d where d.payment_id = pg_temp.pay(2, 2)), 0::bigint, 'and no reading of it is written down');
select pg_temp.late(2, 2);
select is(pg_temp.is_now(2, 2), 'holding held', 'and no time runs');
select pg_temp.leave(12, 1);
select is(pg_temp.at(13, 1), 'waitlist', 'the waitlist waits');
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Fine'')', pg_temp.uid(4)));
select private.paid_events_job();
select is(pg_temp.at(13, 1), 'held', 'and moves when payments are taken again');
select is((select p.until > now() + interval '23 hours' from private.payments p where p.id = pg_temp.pay(2, 2)), true, 'with a day for who was waiting to pay');

-- The long holds end at the start, and never last under ten minutes ----------------------------------------------------------------
select is(private.long_until(e, interval '12 hours') = e.starts_at, true, 'an event in ten hours') from public.events e where e.id = pg_temp.id('e', 3);

-- Going is a day to pay, while the event is on it is ten minutes --------------------------------------------------------------------
create function pg_temp.walk(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''status'', x -> ''payment'' ->> ''state'') from public.walk_in(%L) x', pg_temp.id('e', e)))
$$;
-- 21 a week ahead, 22 three hours, 23 and 24 on either side of when it opens, 25 after the start. One place left in each.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, walk_ins)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + interval '9 days', now() + interval '9 days 2 hours',
       4, 'confirmed', n = 25 from generate_series(21, 25) n;
select pg_temp.price(4, e) from generate_series(21, 25) e;
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(n), 'going' from generate_series(21, 25) e, unnest(array[43, 44, 45]) n;
update public.events e set starts_at = now() + x.away, ends_at = now() + x.away + interval '2 hours'
  from (values (21, interval '7 days'), (22, interval '3 hours'), (23, interval '31 minutes'), (24, interval '29 minutes'), (25, interval '-5 minutes')) x(n, away)
 where e.id = pg_temp.id('e', x.n);
select is(case when e = 25 then pg_temp.walk(e, e) else pg_temp.go(e, e) || ' holding' end, 'held holding', 'the last place is held: ' || e) from generate_series(21, 25) e;
select is((select p.hold || ' ' || (abs(extract(epoch from p.until - x.till)) < 60) from private.payments p where p.id = pg_temp.pay(x.e, x.e)), x.got, 'until then: ' || x.what)
  from (values (21, 'tap true', now() + interval '24 hours', 'a week ahead, a day'), (22, 'tap true', now() + interval '3 hours', 'three hours ahead, the start'),
    (23, 'tap true', now() + interval '31 minutes', '31 minutes ahead, the start'), (24, 'tap true', now() + interval '10 minutes', '29 minutes ahead, ten minutes'),
    (25, 'walk_in true', now() + interval '10 minutes', 'after the start, ten minutes')) x(e, got, till, what);
select is(case when e = 25 then pg_temp.walk(e + 5, e) else pg_temp.go(e + 5, e) end, case when e = 25 then 'CF013 full' else 'waitlist' end, 'the next one: ' || e) from generate_series(21, 25) e;
select pg_temp.late(e, e) from generate_series(21, 25) e;
select is(pg_temp.at(e, e) || ', ' || pg_temp.is_now(e, e), 'cancelled, lapsed gone lapsed', 'the time ran out and the place went back: ' || e) from generate_series(21, 25) e;
select is(pg_temp.at(e + 5, e), 'held', 'the waitlist moves: ' || e) from generate_series(21, 24) e;
select is((select public.places_left(e) from public.events e where e.id = pg_temp.id('e', 25)), 1, 'after the start the place is free for the next one who walks in');

-- Walking in from home ---------------------------------------------------------------------------------------------------------------
create function pg_temp.button(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.event_button(%L) -> ''button'' ->> ''kind''', pg_temp.id('e', e)))
$$;
create function pg_temp.walk_told(e integer) returns bigint language sql as $$
  select count(*) from public.notifications x where x.user_id = pg_temp.uid(4) and x.source_key like 'walk_in:' || pg_temp.id('e', e) || ':%'
$$;
select is(pg_temp.walk(1, 25) || ' ' || pg_temp.walk(0, 25), 'CF164 verify 42501 permission denied for function walk_in', 'not for somebody who is not verified or signed in');
select is(pg_temp.walk(30, 25) || ', ' || pg_temp.leave(30, 25) || ', ' || pg_temp.walk(30, 25), 'held holding, cancelled, held holding', 'a held place can be given back after the start');
select is(pg_temp.button(30, 25) || ' ' || pg_temp.walk(30, 25), 'pay held holding', 'a second tap finds the first');
select is((select private.may_check_in(pg_temp.uid(30), e) from public.events e where e.id = pg_temp.id('e', 25)), false, 'a held place is not a place yet');
select is(pg_temp.walk_told(25), 0::bigint, 'the organisers do not hear that somebody walks in before the proof');
select is(pg_temp.send(30, 25) || ', ' || pg_temp.is_now(30, 25) || ', ' || pg_temp.at(30, 25), 'true, sent going, going', 'with the proof the place is theirs');
select is(pg_temp.walk_told(25) || ' ' || pg_temp.button(30, 25), '1 walkedIn', 'and the organisers hear it');
select is((select private.may_check_in(pg_temp.uid(30), e) from public.events e where e.id = pg_temp.id('e', 25)), true, 'and they are scanned in');

-- At the door: a scan needs no payment in the app, they pay the host there.
select is(pg_temp.go(16, 6), 'held', 'a hold');
update public.events set starts_at = now() + interval '10 minutes', ends_at = now() + interval '2 hours' where id = pg_temp.id('e', 6);
select is(pg_temp.walk(16, 6), 'held holding', 'walking in keeps the place they hold');
select is(pg_temp.walk(14, 6), 'CF192 hold_limit', 'no fourth hold by walking in either');
select is(pg_temp.walk(4, 6), 'CF225 host', 'the organiser takes no place');
insert into public.visits (id, user_id, cafe_id, staff_id, code_window, drinks, event_id, created_at)
select pg_temp.id('9', n), pg_temp.uid(n), pg_temp.id('c', 1), pg_temp.id('f', 2), 142000 + n, 1, pg_temp.id('e', 6), now() from unnest(array[14, 16]) n;
insert into public.event_attendance (event_id, user_id, visit_id) select pg_temp.id('e', 6), pg_temp.uid(n), pg_temp.id('9', n) from unnest(array[14, 16]) n;
select private.paid_events_job();
select is(pg_temp.is_now(16, 6), 'released gone walked_in', 'a hold ends when they are scanned in');
select is(pg_temp.as_person(4, format('select jsonb_array_length(x -> ''walk_ins'') || '' '' || (x -> ''walk_ins'' -> 0 ->> ''checked_in'') from public.event_payments(%L) x', pg_temp.id('e', 6))), '2 true', 'the host sees who pays at the door');
select is(pg_temp.as_person(4, format('select jsonb_array_length(x -> ''walk_ins'') || '' '' || jsonb_array_length(x -> ''payments'') from public.event_payments(%L) x', pg_temp.id('e', 25))), '0 1', 'and not who sent a proof');

-- Three unpaid places at once ------------------------------------------------------------------------------------------------------------
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + interval '9 days', now() + interval '9 days 2 hours', 4, 'confirmed' from generate_series(31, 35) n;
select pg_temp.price(4, e) from generate_series(31, 35) e;
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', 35), pg_temp.uid(n), 'going' from unnest(array[42, 43, 44, 45]) n;
select is(string_agg(pg_temp.go(40, e), ', ' order by e), 'held, held, held, CF198 too_many_held', 'no fourth place that is not paid for') from generate_series(31, 34) e;
select is(pg_temp.at(40, 34), null, 'and nothing is written');
select is(pg_temp.go(40, 35) || ' ' || pg_temp.go(41, 35), 'waitlist waitlist', 'waiting is allowed');
select is(pg_temp.leave(42, 35) || ' ' || pg_temp.at(40, 35) || ' ' || pg_temp.at(41, 35), 'cancelled waitlist held', 'a place that comes free passes them, and they keep their turn');
select is(pg_temp.send(40, 31) || ' ' || pg_temp.go(40, 34), 'true held', 'a proof makes room for another');
select pg_temp.leave(40, 32);
select is(pg_temp.leave(43, 35) || ' ' || pg_temp.at(40, 35), 'cancelled held', 'and then it is their turn');

select is(left(pg_temp.as_person(n, format('insert into public.event_rsvps (event_id, user_id, status) values (%L, %L, ''going'')', pg_temp.id('e', 1), pg_temp.uid(n))), 5), '42501', 'nobody writes a place directly') from unnest(array[2]) n;
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 4), pg_temp.uid(2), 'held');
select is(pg_temp.at(2, 4), 'cancelled', 'a held place without a payment, from an account that came back, is none');

select * from finish();
rollback;
