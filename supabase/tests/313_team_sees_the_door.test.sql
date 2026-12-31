-- What the team sees of the door (docs/contracts/events-access.md, "Events, for the team"): how many came, how many of
-- them a host marked without a scan, and which host. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc
-- "came by_hand Name:people, ..." of an event, for the team, in the list and in the event itself.
create function pg_temp.door(e integer) returns text language sql as $$
  select pg_temp.as_person(9, format('
    select concat_ws('' '', x ->> ''came'', x ->> ''by_hand'', (select string_agg(coalesce(h ->> ''name'', ''nobody'') || '':'' || (h ->> ''people''), '', '' order by o)
                                                              from jsonb_array_elements(x -> ''marked_by'') with ordinality t(h, o)))
      from public.team_event(%L) x', pg_temp.id('e', e)))
$$;
create function pg_temp.listed(e integer) returns jsonb language sql as $$
  select x from jsonb_array_elements(pg_temp.as_person(9, 'select (public.team_events() -> ''events'')::text')::jsonb) x where x ->> 'id' = pg_temp.id('e', e)::text
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.event(1, 1, 1, 'Over', now() - interval '3 hours', now() - interval '1 hour');
select pg_temp.event(2, 1, 2, 'Nobody came', now() - interval '3 hours', now() - interval '1 hour');
select pg_temp.event(3, 2, 5, 'Of others', now() - interval '3 hours', now() - interval '1 hour');
-- Host 4 scanned three and marked one, co-host 5 marked three.
insert into public.event_attendance (event_id, user_id, how, set_by)
select pg_temp.id('e', 1), pg_temp.uid(n), how, pg_temp.uid(host)
  from (values (13, 'scan', 4), (14, 'scan', 4), (15, 'scan', 4), (16, 'hand', 4), (17, 'hand', 5), (18, 'hand', 5), (19, 'hand', 5)) t(n, how, host);
insert into public.event_attendance (event_id, user_id, how, set_by) values (pg_temp.id('e', 3), pg_temp.uid(13), 'hand', pg_temp.uid(11));

select is(pg_temp.door(1), '7 4 Sara K:3, Omer H:1', 'seven came, four of them marked by hand, three by one host');
select is(pg_temp.listed(1) - array(select k from jsonb_object_keys(pg_temp.listed(1)) k where k not in ('came', 'by_hand', 'marked_by')),
  jsonb_build_object('came', 7, 'by_hand', 4, 'marked_by', jsonb_build_array(
    jsonb_build_object('id', pg_temp.uid(5), 'name', 'Sara K', 'people', 3), jsonb_build_object('id', pg_temp.uid(4), 'name', 'Omer H', 'people', 1))), 'the list says the same');
select is(pg_temp.door(2), '0 0', 'nobody came, nobody marked');
select is(pg_temp.door(3), '1 1 ' || (select r.display_name from public.community_roles r where r.community_id = pg_temp.id('a', 2) and r.user_id = pg_temp.uid(11)) || ':1',
  'the host of another community, by the name they have there');

-- A mark that is taken back is no mark, and a host who left is still named.
delete from public.event_attendance where event_id = pg_temp.id('e', 1) and user_id = pg_temp.uid(19);
select is(pg_temp.door(1), '6 3 Sara K:2, Omer H:1', 'a mark taken back');
delete from public.community_roles where community_id = pg_temp.id('a', 1) and user_id = pg_temp.uid(5);
select is(pg_temp.door(1), '6 3 ' || private.customer_name(pg_temp.uid(5)) || ':2, Omer H:1', 'a host who left the community, by their own name');
select isnt(private.customer_name(pg_temp.uid(5)), null, 'which there is');
delete from auth.users where id = pg_temp.uid(5);
select is(pg_temp.door(1), '6 3 nobody:2, Omer H:1', 'and one whose account is gone: the marks stay, without a name');

select is(pg_temp.as_person(4, format('select public.team_event(%L)::text', pg_temp.id('e', 1))), '42501 only the Commotion team can do this', 'a host reads none of it');
select ok(not has_function_privilege('authenticated', 'private.team_event_item(public.events)', 'execute'), 'and nobody asks for the parts');

select * from finish();
rollback;
