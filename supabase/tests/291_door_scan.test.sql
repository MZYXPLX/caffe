-- The scan at the door (docs/contracts/door.md): every answer, who may ask, and when.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc

-- ---------------------------------------------------------------------------
-- In
-- ---------------------------------------------------------------------------
create temporary table c as select n, pg_temp.code(n) as code from unnest(array[13, 14, 15, 16, 17, 18]) n;
grant select on c to authenticated;
create function pg_temp.of(n integer) returns text language sql as $$ select code from c where c.n = $1 $$;
-- The seeded people have visits and XP of their own, so the counts from before the scan are what must stay.
create temporary table counted as select (select count(*) from public.visits) + (select count(*) from public.xp_ledger) + (select count(*) from public.punch_ledger) + (select count(*) from public.challenge_progress) as n;
create temporary table first as select pg_temp.scan(4, pg_temp.of(13), 1)::jsonb as j;
select is((select j - 'guest' from first), '{"status": "in", "payment": null, "here": 1, "guests": 7}', 'a good ticket: in, one of seven, the hosts not counted');
select is((select j -> 'guest' from first), (select jsonb_build_object('name', 'Person13 Example', 'picture', v.picture_path) from private.verification_tries v where v.user_id = pg_temp.uid(13)), 'with the full name and the picture');
select is((select to_jsonb(a) - 'created_at' from public.event_attendance a), jsonb_build_object('event_id', pg_temp.id('e', 1), 'user_id', pg_temp.uid(13), 'how', 'scan',
  'set_by', pg_temp.uid(4), 'try_id', pg_temp.id('7', 1)) || coalesce((select jsonb_build_object('visit_id', null) from pg_attribute where attrelid = 'public.event_attendance'::regclass and attname = 'visit_id'), '{}'),
  'one row says who, how and by whom');
select is((select count(*) from public.visits) + (select count(*) from public.xp_ledger) + (select count(*) from public.punch_ledger) + (select count(*) from public.challenge_progress), (select n from counted), 'and there is no visit, no XP, no punch and no challenge');

-- An answer that got lost.
select is(pg_temp.scan(4, pg_temp.of(13), 1)::jsonb, (select j from first), 'the same reading again gets the first answer again');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.of(13), 2)), 'used 1 of 7', 'another reading reads "already used"');
select is((pg_temp.scan(4, pg_temp.of(13), 3)::jsonb ->> 'at')::timestamptz, (select created_at from public.event_attendance), 'with the time');
select is(pg_temp.status(pg_temp.scan(5, pg_temp.of(13), 4)), 'used 1 of 7', 'so does the other host');
select is(pg_temp.status(pg_temp.scan(5, pg_temp.of(13), 1)), 'used 1 of 7', 'whose phone cannot ask for the answer of somebody else');
select is((select count(*) from public.event_attendance), 1::bigint, 'and there is one row still');
-- What the phone of the guest is told at once, on their own line, and nobody else's.
create function pg_temp.live() returns setof text language plpgsql as $$
begin
  if to_regclass('realtime.messages') is null then
    return next extensions.skip('no Realtime here', 1);
    return;
  end if;
  perform realtime.send('{"what": "test"}', 'chat', 'test', true);
  if not exists (select 1 from realtime.messages m where m.topic = 'test') then
    -- The service makes a partition for each day; without it running there may be none.
    return next extensions.skip('no partition for today', 1);
    return;
  end if;
  return next extensions.is((select jsonb_agg(jsonb_build_array(m.topic, m.event, m.private, m.payload - 'id')) from realtime.messages m where m.topic <> 'test' and m.payload ->> 'what' = 'ticket'),
    jsonb_build_array(jsonb_build_array('chat:' || pg_temp.uid(13), 'chat', true, jsonb_build_object('what', 'ticket', 'event_id', pg_temp.id('e', 1)))),
    'the guest''s phone is told once, with nothing but which event');
end $$;
select * from pg_temp.live();
update private.event_tickets set expires_at = clock_timestamp() - interval '1 second' where user_id = pg_temp.uid(13);
select is(pg_temp.scan(4, pg_temp.of(13), 1)::jsonb, (select j from first), 'the lost answer is given also when the code has run out by then');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.of(13), 5)), 'out_of_date', 'which a new reading is told');

-- Two phones, and a code sent to a friend.
create temporary table two as select pg_temp.code(14) as code;
grant select on two to authenticated;
select is(pg_temp.status(pg_temp.scan(5, (select code from two), 6)), 'in Person14 Example 2 of 7', 'the ticket on the second phone, or in the hand of a friend: the host reads the name of who it belongs to');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.of(14), 7)), 'used 2 of 7', 'the one on the first phone is used with it');

-- ---------------------------------------------------------------------------
-- Not in
-- ---------------------------------------------------------------------------
create temporary table no as select '{"status": "out_of_date"}'::text as said;
select is(pg_temp.scan(4, 'CT1.' || repeat('A', 32), 10), (select said from no), 'a made up code');
select is(pg_temp.scan(4, '', 11), (select said from no), 'an empty one');
select is(pg_temp.as_person(4, format('select public.scan_ticket(%L, null, %L)', pg_temp.id('e', 1), pg_temp.id('7', 12))), (select said from no), 'none at all');
select is(pg_temp.scan(4, pg_temp.as_person(2, 'select public.my_friend_code() ->> ''link'''), 13), (select said from no), 'the code for adding a friend');
select is(pg_temp.scan(4, lower(pg_temp.of(15)), 14), (select said from no), 'a ticket typed in other letters');
update private.event_tickets set expires_at = clock_timestamp() - interval '1 second' where user_id = pg_temp.uid(15);
select is(pg_temp.scan(4, pg_temp.of(15), 15), (select said from no), 'one that has run out');
-- Somebody who may not come any more, each in the same words.
delete from private.verification_tries where user_id = pg_temp.uid(16);
select is(pg_temp.scan(4, pg_temp.of(16), 16), (select said from no), 'somebody whose verification was taken back');
select pg_temp.verify(16, false);
insert into private.account_bans (user_id, reason) values (pg_temp.uid(17), 'Example');
select is(pg_temp.scan(4, pg_temp.of(17), 17), (select said from no), 'somebody who was banned');
delete from private.account_bans where user_id = pg_temp.uid(17);
update public.event_rsvps set status = 'declined' where user_id = pg_temp.uid(17);
select is(pg_temp.scan(4, pg_temp.of(17), 18), (select said from no), 'somebody whose place the hosts took back');
update public.event_rsvps set status = 'going' where user_id = pg_temp.uid(17);
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 1), pg_temp.uid(18), 'co-host', 'New');
select is(pg_temp.scan(4, pg_temp.of(18), 19), (select said from no), 'somebody who has become a host since');
select is(pg_temp.scan(18, pg_temp.of(18), 20), (select said from no), 'who cannot scan themselves in either');
delete from public.community_roles where user_id = pg_temp.uid(18);
select is((select count(*) from public.event_attendance), 2::bigint, 'nobody was recorded by any of these');
select is(pg_temp.as_person(4, format('select public.scan_ticket(%L, %L, null)', pg_temp.id('e', 1), pg_temp.of(16))), '22023 try', 'a reading has an id');

-- For another event.
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 2), pg_temp.uid(2), 'going');
create temporary table other as select pg_temp.code(2, 2) as code;
grant select on other to authenticated;
select is(pg_temp.scan(4, (select code from other), 21), '{"status": "other_event"}', 'a live ticket of another event, and not of which or whose');
update public.event_rsvps set status = 'cancelled' where user_id = pg_temp.uid(2);
select is(pg_temp.scan(4, (select code from other), 22), (select said from no), 'given up there, it is no ticket any more');
update public.event_rsvps set status = 'going' where user_id = pg_temp.uid(2);
select is(pg_temp.status(pg_temp.scan(11, (select code from other), 23, 2)), 'in Person02 Example 1 of 1', 'its own host lets them in');
update private.event_tickets set expires_at = clock_timestamp() where user_id = pg_temp.uid(2);
select is(pg_temp.scan(4, (select code from other), 24), (select said from no), 'and once it has run out it is like any other');

-- ---------------------------------------------------------------------------
-- They gave up the place
-- ---------------------------------------------------------------------------
select pg_temp.at_door('10 minutes', '2 hours');
select is(pg_temp.as_person(16, format('select public.rsvp_cancel(%L) ->> ''status''', pg_temp.id('e', 1))), 'cancelled', 'before the start somebody gives up their place, with the ticket still open');
select is(pg_temp.scan(4, pg_temp.of(16), 30)::jsonb, '{"status": "gave_up", "can_let_in": true}', 'the host reads that, without a name');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.of(16), 31, 1, true)), 'in Person16 Example 3 of 7', '"Let in" gives the place back and is the usual answer');
select is((select status::text from public.event_rsvps where user_id = pg_temp.uid(16)), 'going', 'the place is theirs again');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.of(16), 31, 1, true)), 'in Person16 Example 3 of 7', 'asked again it is the same answer');
update public.event_rsvps set status = 'cancelled' where user_id = pg_temp.uid(17);
update public.events set capacity = public.going_count(e) from public.events e where e.id = events.id and events.id = pg_temp.id('e', 1);
select is(pg_temp.scan(4, pg_temp.of(17), 32)::jsonb, '{"status": "gave_up", "can_let_in": false}', 'full by now: nobody can be let in');
select is(pg_temp.scan(4, pg_temp.of(17), 33, 1, true)::jsonb, '{"status": "gave_up", "can_let_in": false}', 'also when the phone asks for it');
select is((select status::text from public.event_rsvps where user_id = pg_temp.uid(17)), 'cancelled', 'and no place is taken');
update public.events set capacity = 20 where id = pg_temp.id('e', 1);

-- ---------------------------------------------------------------------------
-- A walk-in has a ticket at once
-- ---------------------------------------------------------------------------
select is(pg_temp.as_person(8, format('select public.walk_in(%L) ->> ''status''', pg_temp.id('e', 1))), 'going', 'somebody walks in');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(8), 40)), 'in Person08 Example 4 of 7', 'and is scanned');

-- ---------------------------------------------------------------------------
-- Who may scan
-- ---------------------------------------------------------------------------
create temporary table asked as
  select w.who, x.what, pg_temp.as_person(w.n, format('select public.scan_ticket(%L, %L, %L)', x.e, x.code, pg_temp.id('7', 50))) as said
    from (values ('a guest', 13), ('a stranger', 19), ('not verified', 1), ('works there', 6), ('owns the café', 8), ('hosts another', 11), ('the team', 9)) w(who, n)
    cross join (values ('a good code', pg_temp.id('e', 1), pg_temp.code(15)), ('a used one', pg_temp.id('e', 1), pg_temp.of(14)), ('a made up one', pg_temp.id('e', 1), 'CT1.X'), ('no such event', pg_temp.id('e', 99), pg_temp.code(15))) x(what, e, code);
select is((select string_agg(distinct said, ' / ') from asked), '42501 not_host', 'everybody else gets one answer, for every code and every event');
select is(left(pg_temp.scan(0, 'CT1.X', 51), 5), '42501', 'signed out too');
update public.community_roles set role = role where user_id = pg_temp.uid(5);
delete from private.verification_tries where user_id = pg_temp.uid(5);
select is(pg_temp.scan(5, pg_temp.of(14), 52), 'CF164 verify', 'a host has to be verified');
select pg_temp.verify(5, true);
delete from public.community_roles where user_id = pg_temp.uid(5);
select is(pg_temp.scan(5, pg_temp.of(14), 53), '42501 not_host', 'one who was removed is no host at the next scan');
select is(pg_temp.scan(5, pg_temp.of(14), 6), '42501 not_host', 'and cannot ask for an old answer');
update public.communities set hidden_at = now() where id = pg_temp.id('a', 1);
select is(pg_temp.scan(4, pg_temp.of(14), 54), '42501 not_host', 'nobody runs a hidden community');
update public.communities set hidden_at = null where id = pg_temp.id('a', 1);

-- ---------------------------------------------------------------------------
-- When
-- ---------------------------------------------------------------------------
delete from public.event_attendance;
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);
select pg_temp.at_door('30 minutes 5 seconds', '2 hours');
select is(pg_temp.scan(4, pg_temp.code(13), 60), 'CF251 not_yet', 'before the doors open');
select pg_temp.at_door('30 minutes', '2 hours');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(13), 61)), 'in Person13 Example 1 of 7', '30 minutes before the start');
select pg_temp.at_door('-2 hours', '10 seconds');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(14), 62)), 'in Person14 Example 2 of 7', 'in the last seconds');
create temporary table late as select pg_temp.code(15) as code;
grant select on late to authenticated;
select pg_temp.at_door('-2 hours', '-1 second');
select is(pg_temp.scan(4, (select code from late), 63), 'CF251 over', 'not once it is over');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.of(14), 62)), 'in Person14 Example 2 of 7', 'but the lost answer of the last scan is still there');
select pg_temp.at_door('-26 hours', '-24 hours -1 second');
select is(pg_temp.scan(4, pg_temp.of(14), 62), 'CF251 over', 'until marking closes');
select pg_temp.at_door('-1 hour', '1 hour');
update public.events set status = 'cancelled' where id = pg_temp.id('e', 1);
select is(pg_temp.scan(4, (select code from late), 64), 'CF251 cancelled', 'cancelled while people stand at the door: the next scan says so');
select is(pg_temp.scan(4, 'CT1.X', 65), 'CF251 cancelled', 'whatever the code is');

select * from finish();
rollback;
