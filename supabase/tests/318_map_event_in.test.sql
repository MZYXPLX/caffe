-- The event's card on a café's page (20270303110000_map_event_in.sql): "in" is the person's own, for the map, the café's page and
-- the search, and the same as the event's page says. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
update public.cafes set city = 'Lahore' where id = pg_temp.id('c', 1);
-- As person n reads event 1 in each of the four, and on its own page.
create function pg_temp.reads(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select string_agg(coalesce(pg_temp.as_person(n, format(q, pg_temp.id('c', 1), pg_temp.id('e', 1))), 'none'), ' ' order by k) into r from (values
    (1, 'select e ->> ''in'' from public.explore_cafes(''Lahore'', null, array[%L]::uuid[]) c, jsonb_array_elements(c.events) e where e ->> ''id'' = %L'),
    (2, 'select e ->> ''in'' from jsonb_path_query(to_jsonb(public.explore_map(''Lahore'')), ''$[*] ? (@.id == $c).events[*]'', jsonb_build_object(''c'', %L::text)) e where e ->> ''id'' = %L'),
    (3, 'select e ->> ''in'' from jsonb_path_query(to_jsonb(public.cafe_page(%L)), ''$.**.events[*]'') e where e ->> ''id'' = %L limit 1'),
    (4, 'select p ->> ''in'' from public.event_page((array[%L, %L]::uuid[])[2]) p')) x(k, q);
  return r;
end $$;
select is(pg_temp.reads(13), 'false false false false', 'somebody with a place is not in yet');
select pg_temp.scan(4, pg_temp.code(13), 1);
select is(pg_temp.reads(13), 'true true true true', 'once they are scanned all four say so');
select is(pg_temp.reads(14) || ' / ' || pg_temp.reads(4), 'false false false false / false false false false', 'to another guest and to the host it says nothing about them');
select is(pg_temp.as_person(20, format('select public.walk_in(%L) ->> ''status''', pg_temp.id('e', 1))) || ' ' || pg_temp.reads(20), 'going false false false false', 'somebody who walked in has a ticket');
select is(pg_temp.mark(4, pg_temp.key(4, 'Person20 Example'), true) || ' ' || pg_temp.reads(20), 'hand 2 of 8 true true true true', 'and is in when the host marks them by hand');
select is(pg_temp.mark(4, pg_temp.key(4, 'Person20 Example'), false) || ' ' || pg_temp.reads(20), 'none 1 of 8 false false false false', 'and not once that is taken back');
select is(pg_temp.reads(1), 'none none none none', 'somebody not verified reads no event there');
-- Before the door opens nothing is looked up.
select pg_temp.at_door('31 minutes', '2 hours');
select is(pg_temp.as_person(13, format('select e ->> ''in'' from public.explore_cafes(''Lahore'', null, array[%L]::uuid[]) c, jsonb_array_elements(c.events) e where e ->> ''id'' = %L', pg_temp.id('c', 1), pg_temp.id('e', 1))), 'false', 'nobody is in before the door opens');

select * from finish();
rollback;
