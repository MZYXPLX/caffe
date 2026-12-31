-- The list at the door and marking by hand (docs/contracts/door.md): who is in it, when, the keys, and taking a mark back.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
-- 7 has a file of its own (293).
delete from public.event_rsvps where user_id = pg_temp.uid(7);
create function pg_temp.list(host integer) returns text language sql as $$
  select string_agg(concat_ws(' ', p ->> 'name', coalesce(p ->> 'how', '-')), ', ' order by o) from jsonb_array_elements(pg_temp.door(host) -> 'people') with ordinality x(p, o)
$$;

-- ---------------------------------------------------------------------------
-- The list
-- ---------------------------------------------------------------------------
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.door(4)) k), 'event,guests,here,marks_until,now,opens_at,people', 'the door has these');
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.door(4) -> 'people' -> 0) k), 'at,how,key,name,picture', 'and each guest these');
select is((select (d ->> 'marks_until')::timestamptz - (d #>> '{event,ends_at}')::timestamptz from pg_temp.door(4) d), interval '24 hours', 'they can be marked until 24 hours after the end');
select is(pg_temp.list(4), 'Person13 Example -, Person14 Example -, Person15 Example -, Person16 Example -, Person17 Example -, Person18 Example -', 'nobody is in: by name');
insert into public.event_rsvps (event_id, user_id, status, queued_at) values (pg_temp.id('e', 1), pg_temp.uid(2), 'cancelled', null), (pg_temp.id('e', 1), pg_temp.uid(8), 'waitlist', now()), (pg_temp.id('e', 1), pg_temp.uid(1), 'going', null);
select is(pg_temp.door(4) ->> 'guests', '6', 'who gave up, waits or may not come is not expected');
select pg_temp.scan(4, pg_temp.code(16), 1);
update public.event_attendance set created_at = now() - interval '10 minutes' where user_id = pg_temp.uid(16);
select is(pg_temp.mark(4, pg_temp.key(4, 'Person14 Example'), true), 'hand 2 of 6', 'one is marked by hand');
select is(pg_temp.list(5), 'Person13 Example -, Person15 Example -, Person17 Example -, Person18 Example -, Person16 Example scan, Person14 Example hand',
  'every host reads the same: who is not recorded first, then by time');
select is(pg_temp.as_person(5, format('select public.event_door_count(%L)', pg_temp.id('e', 1)))::jsonb, '{"here": 2, "guests": 6}', 'and the same count');

-- ---------------------------------------------------------------------------
-- A mark
-- ---------------------------------------------------------------------------
select is((select to_jsonb(a) - array['created_at', 'visit_id'] from public.event_attendance a where a.how = 'hand'),
  jsonb_build_object('event_id', pg_temp.id('e', 1), 'user_id', pg_temp.uid(14), 'how', 'hand', 'set_by', pg_temp.uid(4), 'try_id', null), 'it is written down that it was by hand, and by whom');
create temporary table k as select pg_temp.key(4, 'Person14 Example') as marked, pg_temp.key(4, 'Person16 Example') as scanned, pg_temp.key(4, 'Person13 Example') as free, pg_temp.key(5, 'Person14 Example') as of_other;
create temporary table made as select created_at from public.event_attendance where how = 'hand';
select is(pg_temp.mark(4, (select marked from k), true), 'hand 2 of 6', 'a second time it changes nothing');
select is((select created_at from public.event_attendance where how = 'hand'), (select created_at from made), 'not even the time');
select is(pg_temp.mark(4, (select scanned from k), true), 'scan 2 of 6', 'somebody who was scanned stays scanned');
select is(pg_temp.mark(4, (select scanned from k), false), 'CF253 scanned', 'and a scan is not taken back by hand');
create temporary table code as select pg_temp.code(14) as c;
select is((select c from code), null, 'who was marked has no ticket: they are in');
-- Shown from before the mark.
delete from public.event_attendance where how = 'hand';
update code set c = pg_temp.code(14);
grant select on code to authenticated;
select pg_temp.mark(4, (select marked from k), true);
select is(pg_temp.status(pg_temp.scan(5, (select c from code), 2)), 'used 2 of 6', 'the ticket of somebody who was marked is used');
select is(pg_temp.mark(5, (select of_other from k), false), 'none 1 of 6', 'the other host can take the mark back');
select is(pg_temp.mark(5, (select of_other from k), false), 'none 1 of 6', 'twice is no matter');
select is(pg_temp.status(pg_temp.scan(5, (select c from code), 3)), 'in Person14 Example 2 of 6', 'and the ticket works again');
select is(pg_temp.as_person(4, format('select public.mark_guest(%L, %L, null)', pg_temp.id('e', 1), (select free from k))), '22023 came', 'it has to say which');

-- ---------------------------------------------------------------------------
-- The keys
-- ---------------------------------------------------------------------------
select is((select count(*) from public.users u, k where u.id in (k.marked, k.scanned, k.free, k.of_other)), 0::bigint, 'a key is no id of a person');
select isnt((select marked from k), (select of_other from k), 'and not the same for two hosts');
select is(pg_temp.mark(5, (select free from k), true), 'CF254 no_place', 'so the key of one is nothing to the other');
select is(pg_temp.mark(4, pg_temp.uid(13), true), 'CF254 no_place', 'nor is the id of a person');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 2), pg_temp.uid(13), 'going');
select isnt(pg_temp.key(11, 'Person13 Example', 2), (select free from k), 'nor the same at two events');
update public.event_rsvps set status = 'cancelled' where user_id = pg_temp.uid(13) and event_id = pg_temp.id('e', 1);
select is(pg_temp.mark(4, (select free from k), true), 'CF254 no_place', 'who gave up the place cannot be marked');
update public.event_rsvps set status = 'going' where user_id = pg_temp.uid(13);

-- ---------------------------------------------------------------------------
-- Who, and when
-- ---------------------------------------------------------------------------
select is((select string_agg(distinct pg_temp.as_person(n, format(q, pg_temp.id('e', e), (select free from k))), ' / ')
             from unnest(array[1, 2, 6, 8, 9, 11, 13]) n, unnest(array[1, 99]) e,
                  unnest(array['select public.event_door(%L)', 'select public.event_door_count(%L)', 'select public.mark_guest(%L, %L, true)']) q),
  '42501 not_host', 'nobody else reads the list or the count, or marks anybody, and an event that does not exist is no different');
create function pg_temp.people() returns integer language sql as $$ select jsonb_array_length(pg_temp.door(4) -> 'people') $$;
select pg_temp.at_door('30 minutes 5 seconds', '2 hours');
select is(pg_temp.people() || ' ' || (pg_temp.door(4) ->> 'guests') || ' ' || pg_temp.mark(4, (select free from k), true), '0 6 CF251 not_yet', 'before the doors open there is a number and no name');
select pg_temp.at_door('30 minutes', '2 hours');
select is(pg_temp.people() || ' ' || pg_temp.mark(4, (select free from k), true), '6 hand 3 of 6', '30 minutes before the start there are names');
select pg_temp.at_door('-3 hours', '-1 hour');
select is(pg_temp.people() || ' ' || pg_temp.mark(4, pg_temp.key(4, 'Person15 Example'), true), '6 hand 4 of 6', 'after the end guests are marked still');
create temporary table old as select pg_temp.key(4, 'Person17 Example') as key;
select pg_temp.at_door('-26 hours', '-23 hours -59 minutes');
select is(pg_temp.people() || ' ' || pg_temp.mark(4, (select key from old), true), '6 hand 5 of 6', 'until 24 hours after it');
select pg_temp.at_door('-26 hours', '-24 hours -1 second');
select is(pg_temp.people() || ' ' || pg_temp.mark(4, (select key from old), false), '0 CF252 marks_closed', 'then the names are gone and the number is final');
select is((select (d ->> 'here') || ' of ' || (d ->> 'guests') from pg_temp.door(4) d), '5 of 6', 'which stays');
select pg_temp.at_door('-1 hour', '1 hour');
update public.events set status = 'cancelled' where id = pg_temp.id('e', 1);
select is(pg_temp.people() || ' ' || (pg_temp.door(4) #>> '{event,status}') || ' ' || pg_temp.mark(4, (select key from old), false), '0 cancelled CF251 cancelled', 'cancelled: no name, and nobody is marked');

-- ---------------------------------------------------------------------------
-- Who deleted their account after coming
-- ---------------------------------------------------------------------------
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);
select private.archive_account(pg_temp.uid(16));
select is((select count(*) filter (where p ->> 'name' is null) || ' of ' || count(*) from jsonb_array_elements(pg_temp.door(4) -> 'people') p), '1 of 6', 'the guest is still counted, without a name');
select is((select p - array['key', 'at'] from jsonb_array_elements(pg_temp.door(4) -> 'people') p where p ->> 'name' is null), '{"name": null, "picture": null, "how": "scan"}', 'as somebody the host blocked would be');

select * from finish();
rollback;
