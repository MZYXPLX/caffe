-- A ticket for a place that is paid for (docs/contracts/door.md and paid-events.md): when it opens, and what the host reads
-- while the payment has no answer.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
delete from public.event_rsvps;
select is(pg_temp.price(), 'set', 'the event has a price');
select pg_temp.at_door('3 hours', '5 hours');
create function pg_temp.go(n integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', 1)))
$$;
create function pg_temp.said(n integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.open_ticket(%L) ->> ''state''', pg_temp.id('e', 1)))
$$;
create function pg_temp.shows(n integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select p ->> ''ticket'' from public.event_page(%L) p', pg_temp.id('e', 1)))
$$;
select is((select string_agg(pg_temp.go(n), ' ') from unnest(array[13, 14, 15, 16]) n), 'held held held held', 'four hold a place');
select is(pg_temp.said(13) || ' ' || pg_temp.shows(13), 'CF250 no_ticket false', 'nothing sent: no ticket');
select is((select string_agg(pg_temp.send(n), ' ') from unnest(array[13, 14, 15]) n), 'sent sent sent', 'three send a proof');
select is(pg_temp.said(13) || ' ' || pg_temp.shows(13), 'CF250 no_ticket false', 'which waits for the host: no ticket yet');
select is(pg_temp.answer(4, 13, true), 'received going', 'the host says "Received"');
select is(pg_temp.said(13) || ' ' || pg_temp.shows(13), 'ready true', 'and the ticket is there');

-- From 1 hour before the start, before the job of every minute has been round.
select pg_temp.at_door('1 hour 5 seconds', '3 hours');
select is(pg_temp.said(14) || ' ' || pg_temp.shows(14), 'CF250 no_ticket false', 'the host is silent: more than an hour before the start there is none');
select pg_temp.at_door('1 hour', '3 hours');
select is(pg_temp.shows(14) || ' ' || pg_temp.said(14), 'true ready', 'from 1 hour before the start there is');
select is((select status::text from public.event_rsvps where user_id = pg_temp.uid(14)), 'going', 'and the place is theirs');
select is(pg_temp.said(16) || ' ' || pg_temp.shows(16), 'CF250 no_ticket false', 'not for somebody who sent nothing');

-- At the door.
select pg_temp.at_door('20 minutes', '2 hours');
create temporary table c as select n, pg_temp.code(n) as code from unnest(array[13, 14, 15]) n;
grant select on c to authenticated;
select is(pg_temp.scan(4, (select code from c where n = 13), 13)::jsonb -> 'payment', 'null', 'a payment that arrived is not mentioned');
select is(pg_temp.scan(4, (select code from c where n = 14), 14)::jsonb - array['guest', 'here', 'guests'], jsonb_build_object('status', 'in', 'payment', jsonb_build_object('id', pg_temp.pay(14))), 'one without an answer: in, and the host can look at the proof');
select is(pg_temp.answer(4, 14, false), 'not_received going', '"Not received" after the scan is only written down');
select is(pg_temp.scan(4, (select code from c where n = 14), 14)::jsonb -> 'payment' ->> 'id', pg_temp.pay(14)::text, 'and stays to be settled with them');
-- Before the scan it is the same once the door is open: nobody can tell from it who is in (test 300).
select is(pg_temp.answer(4, 15, false), 'not_received going', '"Not received" before the scan is only written down too');
select is(pg_temp.scan(4, (select code from c where n = 15), 15)::jsonb -> 'payment' ->> 'id', pg_temp.pay(15)::text, 'the ticket works, and the host settles it with them');
select is(pg_temp.answer(4, 15, true), 'received going', 'found after all');
select is(pg_temp.status(pg_temp.scan(4, (select code from c where n = 15), 16)), 'used 3 of 3', 'and they are in');

-- A place that was given up is not given back at the door: it would have to be paid.
select is(pg_temp.go(16), 'held', 'the fourth');
select is(pg_temp.send(16), 'sent', 'sends the proof late');
create temporary table four as select pg_temp.code(16) as code;
grant select on four to authenticated;
select is(pg_temp.as_person(16, format('select public.rsvp_cancel(%L) ->> ''status''', pg_temp.id('e', 1))), 'cancelled', 'and gives up the place');
select is(pg_temp.scan(4, (select code from four), 17, 1, true)::jsonb, '{"status": "gave_up", "can_let_in": false}', 'there is room, and no "Let in" with a price');

-- A walk-in with a price has the ticket once the proof is sent.
select is(pg_temp.as_person(17, format('select public.walk_in(%L) ->> ''status''', pg_temp.id('e', 1))) || ' ' || pg_temp.said(17), 'held CF250 no_ticket', 'somebody walks in, and has ten minutes to pay');
select is(pg_temp.send(17) || ' ' || pg_temp.said(17), 'sent ready', 'the proof is sent: the ticket is there');
select is(pg_temp.scan(4, pg_temp.code(17), 18)::jsonb -> 'payment' ->> 'id', pg_temp.pay(17)::text, 'and the scan says that nobody has looked at it');
-- Blocked, with a payment: its id would lead to the name.
select is(pg_temp.as_person(7, format('select public.walk_in(%L) ->> ''status''', pg_temp.id('e', 1))) || ' ' || pg_temp.send(7), 'held sent', 'somebody the host blocked walks in and pays');
select is(pg_temp.scan(4, pg_temp.code(7), 19)::jsonb, '{"status": "in", "guest": null, "payment": null, "here": 5, "guests": 5}', 'the host reads "Guest with a ticket", and nothing of a payment');
select is((select string_agg(coalesce(p #>> '{person,name}', 'gone') || ' ' || (p ->> 'checked_in'), ', ' order by p #>> '{person,name}')
             from jsonb_array_elements(pg_temp.as_person(4, format('select public.event_payments(%L)', pg_temp.id('e', 1)))::jsonb -> 'payments') p where p ->> 'id' in (pg_temp.pay(7)::text, pg_temp.pay(17)::text)),
  'Guest with a ticket false, Person17 true', 'the list of payments does not say who they are, or that they are here');

select * from finish();
rollback;
