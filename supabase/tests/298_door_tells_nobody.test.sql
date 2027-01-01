-- Somebody is recorded at the door of an event that is on (docs/contracts/door.md): nobody but its hosts can tell, from any
-- answer. Every function and every table that the app's roles may use is asked before and after, as everybody the person may
-- know, as in 222. The world is that of the store review. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir who_can_tell.inc

-- Tonight's event is on, and she has a place. "Her organiser" is one of its hosts.
update public.events e set starts_at = now() - interval '30 minutes', ends_at = now() + interval '90 minutes' where e.title = 'Tonight at the long table';
create temporary table ev as select e.id, e.community_id from public.events e where e.title = 'Tonight at the long table';
create temporary table host as select r.user_id as id from public.community_roles r, ev where r.community_id = ev.community_id and private.is_verified(r.user_id) order by r.created_at, r.user_id limit 1;
insert into who select 'the host', id from host where not exists (select 1 from who w where w.id = host.id);
create temporary table hosts as select w.who from who w join public.community_roles r on r.user_id = w.id join ev on r.community_id = ev.community_id;
insert into who select 'a guest', r.user_id from public.event_rsvps r, ev where r.event_id = ev.id and r.status = 'going' and r.user_id <> pg_temp.her() and not exists (select 1 from who w where w.id = r.user_id) order by r.user_id limit 1;
select ok((select count(*) from hosts) between 1 and 2 and exists (select 1 from who where who = 'a guest'), 'its hosts and another guest are asked too');
select is((select r.status::text from public.event_rsvps r, ev where r.event_id = ev.id and r.user_id = pg_temp.her()), 'going', 'she has a place');
-- The ranking by season counts at once, for who is verified. It goes with the next migrations of this piece, and its test is there.
insert into left_out select 'community_board', 'it goes with the ranking by season' where exists (select 1 from pg_proc where proname = 'community_board');

create function pg_temp.as_her(q text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.act_as(pg_temp.her());
  execute q into v;
  perform pg_temp.act_as(null);
  return v;
end $$;
select is((select string_agg(distinct c.name || ': ' || c.missing, E'\n') from pg_temp.calls() c where c.missing is not null), null, 'every function can be asked');
create temporary table code as select pg_temp.as_her(format('select public.open_ticket(%L) ->> ''code''', ev.id)) as c from ev;
select pg_temp.look('before');
select is((select string_agg(distinct a.name, ', ' order by a.name) from answers a where a.name in ('scan_ticket', 'event_door', 'event_door_count', 'mark_guest', 'open_ticket', 'ticket_state')),
  'event_door, event_door_count, mark_guest, open_ticket, scan_ticket, ticket_state', 'the door itself is among what is asked');

select pg_temp.act_as((select id from host));
select is((select public.scan_ticket(ev.id, code.c, gen_random_uuid()) ->> 'status' from ev, code), 'in', 'the host scans her ticket');
select pg_temp.act_as(null);
select pg_temp.look('in');
-- The team reads of every event how many came and how many of them were marked by hand (tests 259 and 313).
select is((select string_agg(distinct c.who || ' ' || c.name, ', ') from pg_temp.changes('before', 'in') c where c.who not in (select h.who from hosts h) and (c.who <> 'the team' or c.name not in ('team_event', 'team_events'))), null, 'nobody but the hosts and the team can tell');
select ok(exists (select 1 from pg_temp.changes('before', 'in') c join hosts h using (who) where c.name = 'event_door_count'), 'who can');
select is(pg_temp.as_her(format('select public.ticket_state(%L) ->> ''in''', ev.id)), 'true', 'and she herself') from ev;

-- The same by hand, and taken back.
delete from public.event_attendance a using ev where a.event_id = ev.id and a.user_id = pg_temp.her();
select pg_temp.act_as((select id from host));
select is((select public.mark_guest(ev.id, (p ->> 'key')::uuid, true) ->> 'how' from ev, jsonb_array_elements(public.event_door(ev.id) -> 'people') p
            where p ->> 'name' = (select u.display_name from public.users u where u.id = pg_temp.her())), 'hand', 'the host marks her by hand');
select pg_temp.act_as(null);
select pg_temp.look('marked');
select is((select string_agg(distinct c.who || ' ' || c.name, ', ') from pg_temp.changes('before', 'marked') c where c.who not in (select h.who from hosts h) and (c.who <> 'the team' or c.name not in ('team_event', 'team_events'))), null, 'nobody but the hosts and the team can tell that either');

-- She gave the place up, and the host lets her in. One more goes, for everybody; that it is her is said to nobody, also not
-- by her name among those who go, which she shows.
delete from public.event_attendance a using ev where a.event_id = ev.id and a.user_id = pg_temp.her();
update public.events e set starts_at = now() + interval '10 minutes' from ev where e.id = ev.id;
update public.event_rsvps r set updated_at = now() - interval '1 day' from ev where r.event_id = ev.id;
update public.users u set show_name = true where u.id = pg_temp.her();
create function pg_temp.named() returns bigint language sql as $$
  select count(*) from who w, ev where w.who not in (select h.who from hosts h) and pg_temp.ask(w.id, format('select string_agg(s::text, '' '') from public.event_shown_going(%L) s', ev.id)) like '%' || pg_temp.her() || '%'
$$;
select ok(pg_temp.named() > 0, 'her name is on the page of the event while she has a place from before');
update code set c = (select pg_temp.as_her(format('select public.open_ticket(%L) ->> ''code''', ev.id)) from ev);
select is(pg_temp.as_her(format('select public.rsvp_cancel(%L) ->> ''status''', ev.id)), 'cancelled', 'she gives it up') from ev;
select pg_temp.look('gone');
update private.event_tickets set expires_at = clock_timestamp() + interval '1 hour' where user_id = pg_temp.her();
select pg_temp.act_as((select id from host));
select is((select public.scan_ticket(ev.id, code.c, gen_random_uuid(), true) ->> 'status' from ev, code), 'in', 'the host lets her in');
select pg_temp.act_as(null);
select pg_temp.look('let in');
select is(pg_temp.named(), 0::bigint, 'her name does not come back');
select is((select string_agg(distinct c.who || ' ' || c.name || ' ' || c.path, E'\n') from pg_temp.changes('gone', 'let in') c
            where c.who not in (select h.who from hosts h) and (c.who <> 'the team' or c.name not in ('team_event', 'team_events', 'table event_rsvps')) and c.path !~ '(going|places_left)$'), null,
  'nobody but the hosts and the team can tell more than that one more goes');

select * from finish();
rollback;
