-- What reads attendance (docs/contracts/door.md, "Who reads attendance"): the event's page and the lists, giving a place back,
-- the numbers and the tick of a page, the export, the pictures for the hosts, and an account that goes and comes back.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc

create function pg_temp.page(n integer, e integer default 1) returns jsonb language sql as $$
  select pg_temp.as_person(n, format('select public.event_page(%L)', pg_temp.id('e', e)))::jsonb
$$;
create function pg_temp.own(n integer, e integer default 1) returns text language sql as $$
  select format('ticket %s, in %s, there %s, came %s, button %s', coalesce(p ->> 'ticket', '-'), coalesce(p ->> 'in', '-'), coalesce(p ->> 'there', '-'), coalesce(p ->> 'attended', '-'), coalesce(p #>> '{button,kind}', '-')) from pg_temp.page(n, e) p
$$;
create function pg_temp.lists(n integer) returns text language sql as $$
  select format('home %s, events %s, community %s',
    pg_temp.as_person(n, 'select concat_ws('' '', h #>> ''{event,ticket}'', h #>> ''{event,in}'') from public.my_home() h'),
    pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''ticket'', x ->> ''in'') from jsonb_array_elements(public.my_events()) x where x ->> ''id'' = %L', pg_temp.id('e', 1))),
    pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''ticket'', x ->> ''in'') from jsonb_array_elements(public.community_events(%L)) x where x ->> ''id'' = %L', pg_temp.id('a', 1), pg_temp.id('e', 1))))
$$;

-- ---------------------------------------------------------------------------
-- The page and the lists
-- ---------------------------------------------------------------------------
select pg_temp.at_door('10 minutes', '2 hours');
select is(pg_temp.own(13), 'ticket true, in false, there -, came -, button youAreGoing', 'going: a ticket');
select is(pg_temp.lists(13), 'home true false, events true false, community true false', 'in every list too');
select is(pg_temp.own(2), 'ticket false, in false, there -, came -, button walkIn', 'not going: none');
select is(pg_temp.own(4), 'ticket false, in false, there -, came 0, button -', 'the host: none, and how many came so far');
select is(pg_temp.own(1), 'ticket -, in -, there -, came -, button verify', 'not verified: nothing about it');
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.page(1)) k), 'area,button,community,day,id,mine,status,title,verify', 'as before');
create temporary table seen as select n, pg_temp.page(n) as p from unnest(array[2, 14, 1, 0]) n;
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(13), 1)), 'in Person13 Example 1 of 7', 'the host scans a ticket');
select is(pg_temp.own(13), 'ticket false, in true, there -, came -, button -', 'in: the ticket is used');
select is(pg_temp.lists(13), 'home false true, events false true, community false true', 'in every list too');
select is(pg_temp.own(5), 'ticket false, in false, there -, came 1, button -', 'the hosts read how many');
select is((select count(*) from seen where p is distinct from pg_temp.page(n)), 0::bigint, 'nobody else reads anything new');
select is(pg_temp.page(2) ->> 'places_left', '13', 'and the place is counted once');

-- The place is not given back.
select is(pg_temp.as_person(13, format('select public.rsvp_cancel(%L)::text', pg_temp.id('e', 1))), 'CF253 scanned', 'before the start too');
select pg_temp.mark(4, pg_temp.key(4, 'Person14 Example'), true);
select is(pg_temp.as_person(14, format('select public.rsvp_cancel(%L)::text', pg_temp.id('e', 1))), 'CF253 scanned', 'nor after a mark by hand');
select pg_temp.mark(4, pg_temp.key(4, 'Person14 Example'), false);
select is(pg_temp.as_person(14, format('select public.rsvp_cancel(%L) ->> ''status''', pg_temp.id('e', 1))), 'cancelled', 'once it was taken back it can be');
update public.event_rsvps set status = 'going' where user_id = pg_temp.uid(14);
select is(pg_temp.as_person(8, format('select public.walk_in(%L) ->> ''status''', pg_temp.id('e', 1))), 'going', 'somebody walks in');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(8), 2)), 'in Person08 Example 2 of 8', 'is scanned');
select is(pg_temp.as_person(8, format('select public.rsvp_cancel(%L)::text', pg_temp.id('e', 1))), 'CF253 scanned', 'and has the place for good');

-- Over.
select pg_temp.at_door('-3 hours', '-1 second');
select is((select string_agg(pg_temp.own(n), E'\n' order by n) from unnest(array[2, 4, 13, 14]) n), concat_ws(E'\n',
  'ticket false, in false, there -, came 2, button -', 'ticket false, in false, there -, came 2, button -', 'ticket false, in true, there yes, came 2, button -', 'ticket false, in false, there missed, came 2, button -'),
  'a stranger, the host, who was there and who was not seen: the number is for everybody now');
select pg_temp.mark(4, pg_temp.key(4, 'Person14 Example'), true);
select is(pg_temp.own(14), 'ticket false, in true, there yes, came 3, button -', 'marked by hand afterwards they were there');
select is(pg_temp.as_person(4, format('select x ->> ''attended'' from jsonb_array_elements(public.organiser_events(%L)) x where x ->> ''id'' = %L', pg_temp.id('a', 1), pg_temp.id('e', 1))), '3', 'the hosts'' list has the same number');
select is(to_regprocedure('public.event_check_in(uuid)'), null, 'what a scan at the counter gave is not asked any more');

-- No right to review comes with it.
select matches(pg_temp.as_person(13, format('select public.post_review(%L, 5, 5, 5, 5, ''{}'', ''Good'')::text', pg_temp.id('c', 1))), '^CF', 'being at an event is no visit to review');

-- ---------------------------------------------------------------------------
-- The page of a person
-- ---------------------------------------------------------------------------
create function pg_temp.numbers(viewer integer, n integer) returns text language sql as $$
  select concat_ws(' ', case when (p ->> 'scanned')::boolean then 'tick' else 'no tick' end, p #>> '{coffee,visits}', p #>> '{coffee,cafes}', p #>> '{activities,events}')
    from (select pg_temp.as_person(viewer, format('select public.person_page(%L)', pg_temp.uid(n)))::jsonb as p) x
$$;
insert into private.friends (person_a, person_b) select least(a, b), greatest(a, b) from (values (pg_temp.uid(13), pg_temp.uid(15))) f(a, b);
select is(pg_temp.numbers(13, 13), 'no tick 0 0 0', 'on the day itself nothing moves, not even for the person');
-- As if it was yesterday.
create function pg_temp.moved(back interval) returns void language sql as $$
  update public.events set starts_at = starts_at - back, ends_at = ends_at - back where id = pg_temp.id('e', 1);
  update public.event_attendance set created_at = created_at - back;
$$;
select pg_temp.moved('1 day');
select is(pg_temp.numbers(13, 13), 'tick 1 1 1', 'the next day: the tick, one visit to the café and one event, without any visit at a counter');
select is(pg_temp.numbers(15, 13), case when extract(isodow from now() at time zone 'Asia/Karachi') = 1 and extract(hour from now() at time zone 'Asia/Karachi') >= 6 then 'tick 1 1 1' else 'no tick 0 0 0' end,
  'a friend reads it from Monday at 6');
select pg_temp.moved('7 days');
select is(pg_temp.numbers(15, 13), 'tick 1 1 1', 'a week later for sure');
update public.events set status = 'cancelled' where id = pg_temp.id('e', 1);
select is(pg_temp.numbers(13, 13), 'tick 1 1 0', 'an event that was cancelled while it was on is none, and they were at the café all the same');
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);
-- With a drink on the same day it is one visit still.
insert into public.devices (id, user_id, platform) values (pg_temp.id('d', 13), pg_temp.uid(13), 'android');
insert into public.visits (cafe_id, user_id, staff_id, device_id, code_window, method, drinks, created_at) select pg_temp.id('c', 1), pg_temp.uid(13), pg_temp.id('f', 1), pg_temp.id('d', 13), 1, 'pass', 1, created_at from public.event_attendance where user_id = pg_temp.uid(13);
select is(pg_temp.numbers(13, 13), 'tick 1 1 1', 'a coffee there on the same day is no second visit');
update public.visits set undone_at = now(), undone_staff_id = pg_temp.id('f', 1) where user_id = pg_temp.uid(13);
select is(pg_temp.numbers(13, 13), 'tick 1 1 1', 'and taking that back takes nothing from the event');

-- Past midnight: 9 pm to 1 am, 10 days ago.
create temporary table night as select private.lahore_midnight(-10) as midnight;
update public.events set starts_at = (select midnight from night) - interval '3 hours', ends_at = (select midnight from night) + interval '1 hour' where id = pg_temp.id('e', 1);
update public.event_attendance set created_at = (select midnight from night) - interval '2 hours' where user_id = pg_temp.uid(13);
update public.event_attendance set created_at = (select midnight from night) + interval '10 hours' where user_id = pg_temp.uid(14);
update public.event_attendance set created_at = (select midnight from night) + interval '30 minutes' where user_id = pg_temp.uid(8);
select results_eq($$ select (select day from private.scan_days(pg_temp.uid(n), current_date)) - (select private.lahore_date(midnight) from night) from unnest(array[13, 14, 8]) n $$, $$ values (-1), (-1), (0) $$,
  'scanned before midnight, marked by hand the next morning, scanned after midnight: the day the event began, or the day of the scan');
select is(pg_temp.numbers(14, 14), 'tick 1 1 1', 'marked by hand counts the same');

-- ---------------------------------------------------------------------------
-- The export
-- ---------------------------------------------------------------------------
select is(pg_temp.as_person(13, 'select (x - array[''answered_at'', ''attended_at'', ''starts_at'', ''day''])::text from jsonb_array_elements(public.my_data() -> ''events'') x')::jsonb,
  '{"title": "October read", "answer": "going", "attended": true, "recorded": "scan"}', 'the person''s own data says that they came and how it was recorded');
select is(pg_temp.as_person(15, 'select concat_ws('' '', x ->> ''attended'', coalesce(x ->> ''attended_at'', ''-''), coalesce(x ->> ''recorded'', ''-'')) from jsonb_array_elements(public.my_data() -> ''events'') x'), 'false - -', 'or that they did not');
select is(position('CT1' in pg_temp.as_person(15, 'select public.my_data()::text')), 0, 'and no code is in it');

-- ---------------------------------------------------------------------------
-- The picture of a guest, for the hosts
-- ---------------------------------------------------------------------------
create function pg_temp.sees(host integer, n integer) returns boolean language sql as $$ select private.may_see_picture(pg_temp.uid(host), pg_temp.uid(n)) $$;
delete from public.event_attendance;
select is((select string_agg(pg_temp.sees(4, 16)::text, ' ') from (select 1) x), 'false', 'ten days later the hosts see no picture any more');
select pg_temp.at_door('31 minutes', '2 hours');
select is(pg_temp.sees(4, 16), false, 'not before the doors open');
select pg_temp.at_door('30 minutes', '2 hours');
select is(pg_temp.sees(4, 16) and pg_temp.sees(5, 16), true, 'from then on both hosts do');
select is(pg_temp.sees(11, 16) or pg_temp.sees(2, 16) or pg_temp.sees(4, 2) or pg_temp.sees(4, 7), false, 'no other host, no stranger, and not of who has no place or was blocked');
select pg_temp.at_door('-25 hours', '-23 hours');
select is(pg_temp.sees(4, 16), true, 'until marking closes');
select pg_temp.at_door('-26 hours', '-24 hours -1 second');
select is(pg_temp.sees(4, 16), false, 'and not after');
select pg_temp.at_door('-1 hour', '1 hour');
update public.events set status = 'cancelled' where id = pg_temp.id('e', 1);
select is(pg_temp.sees(4, 16), false, 'nor at an event that is cancelled');
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);

-- ---------------------------------------------------------------------------
-- An account that goes, and comes back
-- ---------------------------------------------------------------------------
create temporary table live as select pg_temp.code(17) as code;
grant select on live to authenticated;
select pg_temp.scan(5, pg_temp.code(16), 20);
create temporary table came as select to_jsonb(a) as row from public.event_attendance a where a.user_id = pg_temp.uid(16);
select private.archive_account(pg_temp.uid(16));
select is((select count(*) from public.event_attendance where user_id = pg_temp.uid(16)), 0::bigint, 'the person is gone');
select is((select count(*) || ' ' || max(how) from public.event_attendance a where not private.is_person(a.user_id)), '1 scan', 'that somebody came stays, on an empty account, also without a visit or a punch');
select is(pg_temp.page(4) ->> 'attended', '1', 'and in the number');
select is((select count(*) from private.archived_accounts x, jsonb_object_keys(x.data) k where k = 'private.event_tickets'), 0::bigint, 'no code went into the archive');
select private.archive_account(pg_temp.uid(17));
select is(pg_temp.scan(4, (select code from live), 21), '{"status": "out_of_date"}', 'the ticket of an account that is gone is out of date');
-- The host goes too.
delete from public.community_roles where user_id = pg_temp.uid(5);
select private.archive_account(pg_temp.uid(5));
select is((select set_by from public.event_attendance), null, 'who set it is empty once that account is gone');
select private.restore_account(x.id) from private.archived_accounts x where x.user_id = pg_temp.uid(5);
select is((select set_by from public.event_attendance), pg_temp.uid(5), 'and is back when the host is put back');
select is(private.restore_account(x.id), '[]', 'the guest is put back with nothing left out') from private.archived_accounts x where x.user_id = pg_temp.uid(16);
select is((select to_jsonb(a) from public.event_attendance a), (select row from came), 'and was there, as before');

select * from finish();
rollback;
