-- A host and a guest who blocked each other (docs/contracts/door.md): the ticket works, the host reads "Guest with a ticket",
-- and nothing in any answer says who that is.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
-- 7 was blocked by 4. 13 blocks 4 as well. 5 has nothing with either. Both have a picture.
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(13), pg_temp.uid(4));
update private.verification_tries t set picture_path = t.user_id || '/' || t.id || '/picture' where t.user_id in (pg_temp.uid(7), pg_temp.uid(13), pg_temp.uid(14));
create function pg_temp.tells(answer text, n integer) returns boolean language sql as $$
  select answer ~* (split_part(pg_temp.name(n), ' ', 1) || '|' || pg_temp.uid(n) || '|' || (select id from private.verification_tries where user_id = pg_temp.uid(n)))
$$;

create temporary table c as select n, pg_temp.code(n) as code from unnest(array[7, 13, 14]) n;
grant select on c to authenticated;

-- The list before.
create temporary table before as select n, pg_temp.door(n) as d from unnest(array[4, 5]) n;
select is((select string_agg(concat_ws(' ', coalesce(p ->> 'name', 'no name'), case when p ->> 'picture' is null then 'no picture' end), ', ' order by o) from before, jsonb_array_elements(d -> 'people') with ordinality x(p, o) where n = 4),
  'Person14 Example, Person15 Example no picture, Person16 Example no picture, Person17 Example no picture, Person18 Example no picture, no name no picture, no name no picture',
  'in the list the two are the last, with nothing to tell them apart');
select ok((select not pg_temp.tells(d::text, 7) and not pg_temp.tells(d::text, 13) from before where n = 4), 'no name, no id and no path of theirs is in it');
select ok((select pg_temp.tells(d::text, 7) and pg_temp.tells(d::text, 13) from before where n = 5), 'the other host reads both, with their pictures');

-- The scan, both ways.
create temporary table s as select n, pg_temp.scan(4, c.code, n) as said from c;
select is((select said::jsonb from s where n = 7), '{"status": "in", "guest": null, "payment": null, "here": 1, "guests": 7}', 'the host blocked the guest: in, and no word more');
select is((select said::jsonb from s where n = 13), '{"status": "in", "guest": null, "payment": null, "here": 2, "guests": 7}', 'the guest blocked the host: the same');
select is((select said::jsonb -> 'guest' ->> 'name' from s where n = 14), 'Person14 Example', 'anybody else has a name');
select is(pg_temp.scan(4, (select code from c where n = 7), 100)::jsonb - 'at', '{"status": "used", "here": 3, "guests": 7}', 'a second scan has no name for anybody');
select is(pg_temp.scan(4, (select code from c where n = 7), 7)::jsonb, (select jsonb_set(said::jsonb, '{here}', '3') from s where n = 7), 'and a lost answer is as it was');
select is((select string_agg(coalesce(p ->> 'name', 'no name') || ' ' || (p ->> 'how'), ', ' order by o) from jsonb_array_elements(pg_temp.door(4) -> 'people') with ordinality x(p, o) where p ->> 'how' is not null),
  'no name scan, no name scan, Person14 Example scan', 'in the list they stand by the time');
select ok(not pg_temp.tells(pg_temp.door(4)::text, 7) and not pg_temp.tells(pg_temp.door(4)::text, 13), 'still with nothing of theirs');

-- By hand.
delete from public.event_attendance;
create temporary table k as select (p ->> 'key')::uuid as key from jsonb_array_elements(pg_temp.door(4) -> 'people') p where p ->> 'name' is null;
select is((select string_agg(pg_temp.mark(4, key, true), ', ') from k), 'hand 1 of 7, hand 2 of 7', 'they can be marked');
select is((select string_agg(pg_temp.mark(4, key, false), ', ') from k), 'none 1 of 7, none 0 of 7', 'and the mark taken back');

-- A block while the list is open: the key the phone had with the name is worth nothing from then on.
create temporary table held as select pg_temp.key(4, 'Person15 Example') as key, (select string_agg(p ->> 'key', ',') from jsonb_array_elements(pg_temp.door(4) -> 'people') p where p ->> 'name' is not null) as named;
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(15), pg_temp.uid(4));
select is(pg_temp.mark(4, (select key from held), true), 'CF254 no_place', 'the old key says what it says of a place that was given up');
select is((select count(*) from jsonb_array_elements(pg_temp.door(4) -> 'people') p, held where p ->> 'name' is null and held.named like '%' || (p ->> 'key') || '%'), 0::bigint,
  'and nobody without a name has a key that had one');

-- One only hid the other: the name is there, and the picture is not.
insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(14), pg_temp.uid(4));
select is((select p ->> 'name' || coalesce(p ->> 'picture', ' no picture') from jsonb_array_elements(pg_temp.door(4) -> 'people') p where p ->> 'name' = pg_temp.name(14)), 'Person14 Example no picture', 'hiding somebody takes the picture away');

-- What the payments of an event say of them.
select is(pg_temp.price(), 'set', 'the event gets a price');
select pg_temp.scan(5, (select code from c where n = 7), 200);
select is((select w - array['at'] from jsonb_array_elements(pg_temp.as_person(4, format('select public.event_payments(%L)', pg_temp.id('e', 1)))::jsonb -> 'walk_ins') w), '{"name": "Guest with a ticket", "picture": null, "checked_in": true}',
  'who came without a proof has no name there either');

select * from finish();
rollback;
