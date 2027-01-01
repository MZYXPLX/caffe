-- What was beside the door and told too much (20270303100000_door_repairs.sql, docs/contracts/door.md): who is in, for a host the
-- door is closed to; a name that comes back while the event is on; a blocked person's place; the double punch of a host; and one
-- id for two readings. What nobody else can tell is in 298, two at one moment in 317. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
update public.users set show_name = true where id in (pg_temp.uid(13), pg_temp.uid(14), pg_temp.uid(20));
create function pg_temp.said(n integer, q text) returns text language sql as $$ select pg_temp.as_person(n, format(q, pg_temp.id('e', 1))) $$;
-- Who stands by name on the event's page, as guest 15 reads it in both places, and how many go.
create function pg_temp.named() returns text language sql as $$
  select concat_ws(' | ', coalesce(pg_temp.said(15, 'select string_agg(s.name, '', '' order by s.name) from public.event_shown_going(%L) s'), 'nobody'),
    pg_temp.said(15, 'select (p ->> ''going'') || '' '' || (select count(*) from jsonb_path_query(p, ''$.shown[*]'')) from public.event_page(%L) p'))
$$;

-- ---------------------------------------------------------------------------
-- Names while the event is on
-- ---------------------------------------------------------------------------
-- The door is open, and a place can still be given up.
select pg_temp.at_door('20 minutes', '2 hours');
select is(pg_temp.named(), 'Person13 Example, Person14 Example | 7 2', 'who said yes before and shows their name is named');
create temporary table c as select n, pg_temp.code(n) as code from unnest(array[13, 14, 15, 16, 17]) n;
grant select on c to authenticated;
select is(pg_temp.said(13, 'select public.rsvp_cancel(%L) ->> ''status'''), 'cancelled', 'one gives up the place');
select is(pg_temp.named(), 'Person14 Example | 6 1', 'and is not named any more');
select is(pg_temp.scan(4, (select code from c where n = 13), 1, 1, true)::jsonb ->> 'status', 'in', 'the host lets them in');
select is(pg_temp.named(), 'Person14 Example | 7 1', 'one more goes, and no name says who came');
select is(pg_temp.said(20, 'select public.walk_in(%L) ->> ''status'''), 'going', 'somebody else walks in');
select is(pg_temp.named(), 'Person14 Example | 8 1', 'without a name as well');
select is(pg_temp.scan(4, (select code from c where n = 14), 2)::jsonb ->> 'status', 'in', 'who is named and is scanned');
select is(pg_temp.named(), 'Person14 Example | 8 1', 'stays named');
select pg_temp.at_door('-3 hours', '-1 hour');
select is(pg_temp.named(), 'Person14 Example | 8 1', 'and it is the same once the event is over');
select pg_temp.at_door('-1 hour', '1 hour');

-- ---------------------------------------------------------------------------
-- One id for two readings
-- ---------------------------------------------------------------------------
select is(pg_temp.status(pg_temp.scan(4, (select code from c where n = 15), 3)), 'in Person15 Example 3 of 8', 'a reading');
select is(pg_temp.status(pg_temp.scan(4, (select code from c where n = 15), 3)), 'in Person15 Example 3 of 8', 'asked for again: the first answer');
select is(pg_temp.status(pg_temp.scan(4, (select code from c where n = 16), 3)), 'in Person16 Example 4 of 8', 'the same id with another guest''s ticket: that guest, and they are recorded');
select is(pg_temp.status(pg_temp.scan(4, (select code from c where n = 16), 3)), 'used 4 of 8', 'once');
select is((select string_agg(right(a.user_id::text, 2) || ' ' || (a.try_id is not null), ', ' order by a.user_id) from public.event_attendance a where a.user_id in (pg_temp.uid(15), pg_temp.uid(16))), '15 true, 16 false', 'the id stays with the first');
select is(pg_temp.status(pg_temp.scan(5, (select code from c where n = 17), 3)), 'in Person17 Example 5 of 8', 'another host with that id gets an answer, not an error');
select is(pg_temp.status(pg_temp.scan(4, 'CT1.' || repeat('0', 32), 3)), 'in Person15 Example 5 of 8', 'with a code nobody knows by now it asks for the first answer');
delete from private.event_tickets where user_id = pg_temp.uid(15);
select is(pg_temp.status(pg_temp.scan(4, (select code from c where n = 15), 3)), 'in Person15 Example 5 of 8', 'as with the code itself once that is gone');

-- ---------------------------------------------------------------------------
-- A blocked person's place
-- ---------------------------------------------------------------------------
select pg_temp.at_door('3 hours', '5 hours');
create function pg_temp.asks(who integer, said text, host integer default 4) returns text language sql as $$
  select pg_temp.as_person(host, format('select public.answer_join_request(%L, %L, %L) ->> ''status''', pg_temp.id('e', 1), pg_temp.uid(who), said))
$$;
select is((select string_agg(pg_temp.asks(7, a), ', ' order by a) from unnest(array['approve', 'decline', 'waitlist']) a), 'CF018 no_request, CF018 no_request, CF018 no_request', 'the host who blocked 7 cannot learn that 7 has a place');
select is((select string_agg(pg_temp.asks(21, a), ', ' order by a) from unnest(array['approve', 'decline', 'waitlist']) a), 'CF018 no_request, CF018 no_request, CF018 no_request', 'it is what somebody without a place gets');
select is(pg_temp.asks(7, 'approve', 5), 'going', 'a host without a block reads the answer from before');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(17), pg_temp.uid(5));
select is(pg_temp.asks(17, 'approve', 5), 'CF018 no_request', 'the other way round too: 17 blocked this host');
select is(pg_temp.asks(17, 'approve'), 'going', 'which the other host does not notice');
update public.event_rsvps set status = 'pending' where event_id = pg_temp.id('e', 1) and user_id = pg_temp.uid(7);
select is(pg_temp.asks(7, 'approve'), 'going', 'a request that waits can be answered');
select is(pg_temp.asks(7, 'approve'), 'CF018 no_request', 'once');

-- ---------------------------------------------------------------------------
-- The double punch of somebody who became a host after the scan
-- ---------------------------------------------------------------------------
insert into private.event_perks (event_id, cafe_id, perk) values (pg_temp.id('e', 1), pg_temp.id('c', 1), 'double_punch');
select pg_temp.at_door('-1 hour', '1 hour');
create function pg_temp.left_for(n integer) returns integer language sql as $$ select drinks_left from private.double_punch(pg_temp.uid(n), pg_temp.id('c', 1)) $$;
select is(pg_temp.left_for(16), 3, 'a guest who was scanned has three drinks');
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 1), pg_temp.uid(16), 'co-host', 'New Host');
select is(pg_temp.left_for(16), null, 'and none once they run the event');
select is(pg_temp.left_for(15), 3, 'the others keep theirs');

-- ---------------------------------------------------------------------------
-- Who is in, in the payments
-- ---------------------------------------------------------------------------
delete from public.community_roles where user_id = pg_temp.uid(16);
delete from public.event_attendance;
delete from public.event_rsvps;
select is(pg_temp.price(), 'set', 'the event has a price, set by host 4');
select pg_temp.at_door('3 hours', '5 hours');
select is(pg_temp.said(18, 'select public.rsvp_going(%L) ->> ''status''') || ' ' || pg_temp.send(18) || ' ' || pg_temp.answer(4, 18, true), 'held sent received going', 'somebody pays');
select pg_temp.at_door('-10 minutes', '1 hour');
select is(pg_temp.scan(5, pg_temp.code(18), 40)::jsonb ->> 'status', 'in', 'and is scanned');
-- Somebody from before the price, who came without a proof.
insert into public.event_rsvps (event_id, user_id, status, walk_in_at) values (pg_temp.id('e', 1), pg_temp.uid(19), 'going', now());
create function pg_temp.money(host integer) returns text language sql as $$
  select pg_temp.said(host, 'select concat_ws('' | '', (select string_agg((p #>> ''{person,name}'') || '' '' || (p ->> ''checked_in''), '', '') from jsonb_array_elements(x -> ''payments'') p), ''walked in: '' || jsonb_array_length(x -> ''walk_ins'')) from public.event_payments(%L) x')
$$;
select is(pg_temp.money(4), 'Person18 true | walked in: 1', 'a host reads who is in');
update private.verification_tries set state = 'declined', reason = 'taken_back', woman = null where user_id = pg_temp.uid(5) and state = 'approved';
select is(pg_temp.said(5, 'select public.event_door_count(%L) ->> ''here'''), 'CF164 verify', 'the door is closed to a co-host who is not verified any more');
select is(pg_temp.money(5), 'Person18 false | walked in: 0', 'and the payments do not say who is in');
delete from public.community_roles where user_id = pg_temp.uid(4);
select is(pg_temp.said(4, 'select public.event_door_count(%L) ->> ''here'''), '42501 not_host', 'nor to one who was removed');
select is(pg_temp.money(4), 'Person18 false | walked in: 0', 'who keeps the payment for a refund, without that');
select is((select private.host_payment_item(p, null) ->> 'checked_in' from private.payments p where p.user_id = pg_temp.uid(18)), 'true', 'the team reads it');

select * from finish();
rollback;
