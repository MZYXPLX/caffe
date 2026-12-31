-- Not verified: nothing about an event moves with the clock (docs/contracts/events-access.md, "Nothing that moves with the
-- clock"). Tonight's event of who_can_tell.inc is put before us, close by, around us and behind us, all on this day in
-- Lahore, and everybody is asked everything each time. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir who_can_tell.inc

-- People who are not verified, with a place, in the queue, with a request that is not answered, and with the place given
-- back; and a co-host. A verification that is taken back leaves the first three so for a moment, and an old app can.
insert into auth.users (id, phone) select pg_temp.id('test/person/' || n), '92300556' || lpad(n::text, 4, '0') from generate_series(1, 5) n;
update public.users set display_name = 'Example' where id in (select pg_temp.id('test/person/' || n) from generate_series(1, 5) n);
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('community/books'), pg_temp.id('test/person/5'), 'co-host', 'Example');
insert into public.event_rsvps (event_id, user_id, status, queued_at)
select e.id, pg_temp.id('test/person/' || x.n), x.status::public.rsvp_status, x.queued
  from public.events e, (values (1, 'going', null), (2, 'waitlist', now()), (3, 'pending', null), (4, 'cancelled', null)) x(n, status, queued)
 where e.title = 'Tonight at the long table';
insert into public.community_members (community_id, user_id)
select pg_temp.id('community/' || c), pg_temp.id('test/person/' || n) from generate_series(1, 4) n, unnest(array['books', 'games', 'run']) c;
delete from who where who not in ('signed out', 'not verified', 'a stranger');
insert into who values ('not verified, going', pg_temp.id('test/person/1')), ('not verified, in the queue', pg_temp.id('test/person/2')),
  ('not verified, asking', pg_temp.id('test/person/3')), ('not verified, gave it back', pg_temp.id('test/person/4'));

-- Only the clock moves: nobody changed the event, so nobody is told that it moved.
alter table public.events disable trigger user;
alter table public.event_attendance disable trigger user;
-- A moment of today, behind us and still to come, 0 to 1.
create function pg_temp.past(f double precision) returns timestamptz language sql as $$ select private.lahore_midnight() + (now() - private.lahore_midnight()) * f $$;
create function pg_temp.later(f double precision) returns timestamptz language sql as $$ select now() + (private.lahore_midnight(1) - now()) * f $$;
-- Two more today, of communities before and after it by name: one between where it is and where it comes, and one that is over.
update public.events e set starts_at = pg_temp.later(0.45), ends_at = pg_temp.later(0.5) where e.title = 'Open table';
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.id('test/event/1'), pg_temp.id('community/run'), pg_temp.id('cafe/8'), 'Morning laps', pg_temp.past(0.1), pg_temp.past(0.2), 10, 'confirmed');
create function pg_temp.put(p_title text, s timestamptz, e timestamptz) returns void language sql as $$
  update public.events v set starts_at = s, ends_at = e where v.title = p_title
$$;
create function pg_temp.scan() returns void language sql as $$
  insert into public.event_attendance (event_id, user_id, visit_id) select e.id, pg_temp.id('person/4'), (select v.id from public.visits v where v.user_id = pg_temp.id('person/4') limit 1) from public.events e where e.title = 'Tonight at the long table'
$$;

select pg_temp.put('Tonight at the long table', pg_temp.later(0.6), pg_temp.later(0.8));
select pg_temp.look('to come');
select pg_temp.put('Tonight at the long table', least(now() + interval '10 minutes', pg_temp.later(0.3)), pg_temp.later(0.6));
select pg_temp.look('nearly');
select pg_temp.put('Tonight at the long table', pg_temp.past(0.5), pg_temp.later(0.4));
select pg_temp.scan();
select pg_temp.look('on');
select pg_temp.put('Tonight at the long table', pg_temp.past(0.3), pg_temp.past(0.6));
select pg_temp.look('over');

-- What the counter of the café is told, asked with its own token, is for the café and not for whoever asks here.
create function pg_temp.told_locked(p_from text, p_to text) returns text language sql as $$
  select left(string_agg(format('%s, %s%s: %s %s', c.who, c.name, c.path, case when c.is_new then 'now' else 'was' end, c.value), E'\n' order by c.name, c.who, c.path, c.is_new), 3000)
    from pg_temp.changes(p_from, p_to) c where c.who not in ('a stranger', 'a woman') and c.name not like 'counter\_%'
$$;
select is(pg_temp.told_locked('to come', 'nearly'), null, 'an event close by reads as one later in the day');
select is(pg_temp.told_locked('to come', 'on'), null, 'and one that is on, with somebody scanned in');
select is(pg_temp.told_locked('to come', 'over'), null, 'and one that is over');
-- That this looks at what it should: a verified person does read all of it.
select ok((select count(distinct c.name) from pg_temp.changes('to come', w.at) c where c.who = 'a stranger') >= w.n, 'a verified person is told: ' || w.at)
  from (values ('nearly', 4), ('on', 6), ('over', 6)) w(at, n);
select is((select string_agg(a.answer::jsonb #>> '{0,button,kind}', ' ' order by a.at) from answers a where a.who = 'not verified' and a.name = 'event_page' and a.variant % 10 = 1), 'verify verify verify verify', 'the button is Verify all day');
select is((select string_agg(a.answer::jsonb #>> '{0,status}', ' ' order by a.at) from answers a where a.who = 'not verified' and a.name = 'event_page' and a.variant % 10 = 1), 'confirmed confirmed confirmed confirmed', 'and never says done');
select is((select string_agg(x ->> 'title', ', ' order by o) from answers a, jsonb_array_elements(a.answer::jsonb -> 0) with ordinality t(x, o)
            where a.at = 'over' and a.who = 'not verified' and a.name = 'community_events' and a.variant % 10 = 1 and (x ->> 'day')::date = private.lahore_date(now())),
  'Tonight at the long table, Morning laps, Open table', 'today''s are sorted by the community''s name, the one that is over with them');

-- The next day it is over for everybody ---------------------------------------------------------------------------
select pg_temp.put('Tonight at the long table', private.lahore_midnight(-1) + interval '20 hours', private.lahore_midnight(-1) + interval '22 hours');
create function pg_temp.page(p_who text, q text) returns text language sql as $$
  select pg_temp.ask((select w.id from who w where w.who = p_who), format('select %s from (select public.event_page(%L) as r) x', q, (select e.id from public.events e where e.title = 'Tonight at the long table')))
$$;
select is(pg_temp.page(w.who, $$concat_ws(' ', r ->> 'status', r -> 'button', r ->> 'starts_at')$$), 'done null', 'the next day it is done, still without its time: ' || w.who) from who w where w.who <> 'a stranger' order by 1;
select is(pg_temp.ask(w.id, $$select count(*)::text from jsonb_array_elements(public.community_events()) x where x ->> 'title' = 'Tonight at the long table'$$), '0', 'and in no list: ' || w.who) from who w order by 1;
-- One that runs past midnight is on for who knows its time, and over with its day for who does not.
select pg_temp.put('Tonight at the long table', private.lahore_midnight(-1) + interval '23 hours', now() + interval '1 hour');
select is(pg_temp.page('not verified', $$r ->> 'status'$$) || ' ' || pg_temp.page('a stranger', $$r ->> 'status'$$), 'done confirmed', 'past midnight');
select is(pg_temp.ask(w.id, $$select count(*)::text from jsonb_array_elements(public.community_events()) x where x ->> 'title' = 'Tonight at the long table'$$), w.got, 'in the list past midnight: ' || w.who)
  from (select who.*, case who when 'a stranger' then '1' else '0' end as got from who) w order by 1;

-- An event for women, at the same moments: nobody who is not a verified woman can tell that it exists, and neither can who
-- works at the café, which has no card -------------------------------------------------------------------------------
delete from who where who not in ('signed out', 'not verified', 'a stranger');
update who set who = 'a verified man' where who = 'a stranger';
insert into who values ('works there', pg_temp.id('person/18')), ('owns the café', pg_temp.id('owner-account/1')), ('a woman', pg_temp.id('person/22'));
select is((select string_agg(w.who, ', ') from who w where private.is_verified_woman(w.id)), 'a woman', 'one of them is a verified woman');
update public.events e set title = 'Evening for women', audience = 'women' where e.title = 'Tonight at the long table';
delete from public.event_rsvps r using public.events e where e.id = r.event_id and e.title = 'Evening for women';
delete from public.event_attendance;
create temporary table kept as select e.* from public.events e where e.title = 'Evening for women';
delete from public.events e where e.title = 'Evening for women';
select pg_temp.look('no event');
insert into public.events select * from kept;
select pg_temp.put('Evening for women', pg_temp.later(0.6), pg_temp.later(0.8));
select pg_temp.look('women, to come');
select pg_temp.put('Evening for women', pg_temp.past(0.5), pg_temp.later(0.4));
select pg_temp.look('women, on');
select is(pg_temp.told_locked('no event', 'women, to come'), null, 'an event for women, to come: no trace for anybody else');
select is(pg_temp.told_locked('no event', 'women, on'), null, 'and one that is on');
select ok((select count(distinct c.name) from pg_temp.changes('no event', w.at) c where c.who = 'a woman') >= 5, 'and she reads it: ' || w.at) from (values ('women, to come'), ('women, on')) w(at);

select * from finish();
rollback;
