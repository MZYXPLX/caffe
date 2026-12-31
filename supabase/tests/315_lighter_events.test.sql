-- The list of events and where the communities meet, which ask once who looks (20270302130000): for everybody they say
-- the same as the page of each event and the question about one event do. And who came hangs on no visit any more.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc
-- Tomorrow, for women, with walk-ins and on, over since an hour, taken back, of a hidden community, with a yes from the
-- host, cancelled, and at the café that is the only one in its neighbourhood.
select pg_temp.event(1, 1, 1, 'Grove read', now() + interval '1 day', now() + interval '1 day 2 hours');
select pg_temp.event(2, 1, 2, 'Women read', now() + interval '1 day', now() + interval '1 day 2 hours', 'women');
select pg_temp.event(3, 1, 3, 'On now', pg_temp.past(0.9), now() + interval '1 hour', p_walk_ins => true);
select pg_temp.event(4, 1, 1, 'Over', pg_temp.past(0.3), pg_temp.past(0.6));
select pg_temp.event(5, 1, 2, 'Taken back', now() + interval '2 days', now() + interval '2 days 2 hours');
select pg_temp.event(6, 3, 2, 'Of a hidden one', now() + interval '2 days', now() + interval '2 days 2 hours');
select pg_temp.event(7, 2, 2, 'With a yes', now() + interval '3 days', now() + interval '3 days 2 hours', p_approval => true);
select pg_temp.event(8, 2, 2, 'Cancelled', now() + interval '3 days', now() + interval '3 days 2 hours', p_status => 'cancelled');
select pg_temp.event(9, 2, 4, 'At the Juniper Room', now() + interval '4 days', now() + interval '4 days 2 hours');
select pg_temp.event(10, 1, 1, 'Last week', now() - interval '7 days', now() - interval '7 days' + interval '2 hours');
select pg_temp.event(11, 1, 1, 'Women last week', now() - interval '8 days', now() - interval '8 days' + interval '2 hours', 'women');
update public.events set withdrawn = true where id = pg_temp.id('e', 5);
update public.communities set hidden_at = now() where id = pg_temp.id('a', 3);
insert into public.event_rsvps (event_id, user_id, status, queued_at)
select e, u, s::public.rsvp_status, case when s = 'waitlist' then now() end from (values
  (pg_temp.id('e', 1), pg_temp.uid(2), 'going'), (pg_temp.id('e', 1), pg_temp.uid(1), 'going'), (pg_temp.id('e', 1), pg_temp.uid(13), 'waitlist'),
  (pg_temp.id('e', 2), pg_temp.uid(3), 'going'), (pg_temp.id('e', 3), pg_temp.uid(2), 'going'), (pg_temp.id('e', 3), pg_temp.uid(14), 'going'),
  (pg_temp.id('e', 7), pg_temp.uid(2), 'pending')) x(e, u, s)
on conflict do nothing;
insert into public.event_attendance (event_id, user_id, set_by) values
  (pg_temp.id('e', 3), pg_temp.uid(14), pg_temp.uid(4)), (pg_temp.id('e', 3), pg_temp.uid(15), pg_temp.uid(4)), (pg_temp.id('e', 10), pg_temp.uid(2), pg_temp.uid(4));

-- 0 is signed out.
create temp table people as select n from generate_series(0, 24) n;
create temp table lists as select p.n, pg_temp.as_person(p.n, 'select public.community_events()::text')::jsonb as list from people p;
create temp table pages as
select p.n, e.id, pg_temp.as_person(p.n, format('select public.event_page(%L)::text', e.id))::jsonb as page from people p cross join public.events e where e.id::text like 'e5500000-%';

select is((select count(*) from pages p where p.page is not null), (select count(*) from pages p where p.page ? 'button'), 'the pages are pages');
select cmp_ok((select count(*) from pages p where p.page is not null), '>', 150::bigint, 'and many');
select is((select string_agg(distinct jsonb_array_length(l.list)::text, ' ' order by jsonb_array_length(l.list)::text) from lists l), '4 5 6',
  'some see four of the events, some five, some six');
-- The page knows more of the café: its address, where it is and your card.
select is_empty($$
  select l.n, x ->> 'title' from lists l cross join jsonb_array_elements(l.list) x left join pages p on p.n = l.n and p.id = (x ->> 'id')::uuid
   where p.page is null or exists (select 1 from jsonb_object_keys(x) k where not p.page ? k or case k when 'cafe' then not (p.page -> k) @> (x -> k) else p.page -> k is distinct from x -> k end)
$$, 'each of them reads as on its own page, in every key');
select is_empty($$
  select p.n, p.page ->> 'title' from pages p join lists l on l.n = p.n
   where p.page is not null and p.page ->> 'status' = 'confirmed' and not exists (select 1 from jsonb_array_elements(l.list) x where x ->> 'id' = p.id::text)
$$, 'and none is left out whose page there is');
select results_eq($$ select l.n from lists l where exists (select 1 from jsonb_array_elements(l.list) x where x ->> 'title' = 'Women read') order by 1 $$,
  $$ select unnest(array[3, 4, 5, 21, 22, 23, 24]) $$, 'the one for women: verified women and its hosts');
select is_empty($$ select 1 from lists l cross join jsonb_array_elements(l.list) x where x ->> 'title' in ('Taken back', 'Of a hidden one', 'Cancelled', 'Last week') $$,
  'nobody reads what was taken back, cancelled, hidden or over');
select is((select x ->> 'title' from lists l cross join jsonb_array_elements(l.list) x where l.n = 1 and x ->> 'id' = pg_temp.id('e', 9)::text), 'An event by Juniper Readers',
  'a name that gives the café away is not said to somebody who is not verified');
select is((select string_agg(concat_ws(' ', l.n, x ->> 'ticket', x ->> 'in'), ', ' order by l.n) from lists l cross join jsonb_array_elements(l.list) x
            where x ->> 'id' = pg_temp.id('e', 3)::text and l.n in (2, 4, 14, 15)), '2 true false, 4 false false, 14 false true, 15 false true', 'a ticket, a host without one, and two who are in');

-- Where the communities meet -------------------------------------------------------------------------------------------
create temp table meets as select p.n, pg_temp.as_person(p.n, 'select public.communities_meet_at()::text')::jsonb as at from people p where p.n > 0;
select is_empty($$
  select m.n from meets m
   where m.at is distinct from coalesce((
     select jsonb_object_agg(w.community_id, private.short_cafe(c)) from (
       select distinct on (t.community_id) t.community_id, t.cafe_id from (
         select e.community_id, e.cafe_id, count(*) as times, max(e.starts_at) as last from public.events e join public.cafes k on k.id = e.cafe_id and k.status = 'live'
          where e.status = 'confirmed' and e.ends_at > now() - interval '90 days' and private.event_access(pg_temp.uid(m.n), e) = 'full' group by 1, 2) t
        order by t.community_id, t.times desc, t.last desc, t.cafe_id) w join public.cafes c on c.id = w.cafe_id), '{}')
$$, 'the usual café of each community, from the events the person sees in full');
select results_eq($$ select m.n from meets m where m.at = '{}' order by 1 $$, $$ select unnest(array[1, 5, 9, 10]) $$, 'nobody who is not verified and works at no café with a card');

-- The parts ------------------------------------------------------------------------------------------------------------
select is_empty($$
  select r.role, f.name from unnest(array['anon', 'authenticated']) r(role), unnest(array['private.event_viewer_of(uuid)', 'private.audience_access_of(private.event_viewer, public.events)',
    'private.places_left_of(public.events, integer)', 'private.has_ticket_of(private.event_viewer, public.events)', 'private.event_item_of(private.event_viewer, public.events, text)']) f(name)
   where has_function_privilege(r.role, f.name, 'execute')
$$, 'no phone asks for the parts');
select hasnt_column('public', 'event_attendance', 'visit_id', 'who came hangs on no visit');

select * from finish();
rollback;
