-- Who runs a community takes no place at its events and is in no number, and gives up what they hold when they become a host
-- (docs/contracts/events-access.md, "Hosts"). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc
create function pg_temp.go(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', e)))
$$;
create function pg_temp.walk(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.walk_in(%L) ->> ''status''', pg_temp.id('e', e)))
$$;
create function pg_temp.button(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select coalesce(x ->> ''kind'', x::text, ''no event'') from public.event_page(%L) p, lateral (select p -> ''button'') b(x)', pg_temp.id('e', e)))
$$;
create function pg_temp.at(n integer, e integer) returns text language sql as $$
  select r.status::text from public.event_rsvps r where r.event_id = pg_temp.id('e', e) and r.user_id = pg_temp.uid(n)
$$;
create function pg_temp.going(e integer) returns text language sql as $$
  select public.going_count(v) || ' going, ' || public.places_left(v) || ' left' from public.events v where v.id = pg_temp.id('e', e)
$$;
create function pg_temp.pay(n integer, e integer) returns private.payments language sql as $$
  select p from private.payments p where p.event_id = pg_temp.id('e', e) and p.user_id = pg_temp.uid(n) order by p.held_at desc limit 1
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1 at a café with a card, 2 without, 3 with approval, 4 for women, 5 is on and takes walk-ins, 6 is full after four,
-- 7 is another community's.
select pg_temp.event(1, 1, 1, 'Evening 1', now() + interval '2 days', now() + interval '2 days 2 hours');
select pg_temp.event(2, 1, 2, 'Evening 2', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(3, 1, 1, 'Evening 3', now() + interval '4 days', now() + interval '4 days 2 hours', p_approval => true);
select pg_temp.event(4, 1, 1, 'Evening 4', now() + interval '5 days', now() + interval '5 days 2 hours', 'women');
select pg_temp.event(5, 1, 2, 'Evening 5', now() - interval '1 hour', now() + interval '1 hour', p_walk_ins => true);
select pg_temp.event(6, 1, 1, 'Evening 6', now() + interval '6 days', now() + interval '6 days 2 hours', p_capacity => 4);
select pg_temp.event(7, 3, 2, 'Evening 7', now() + interval '7 days', now() + interval '7 days 2 hours');

-- Taking a place ----------------------------------------------------------------------------------------------
select is(pg_temp.go(w.n, w.e), w.got, 'Going: ' || w.who) from (values
  (4, 1, 'CF225 host', 'the organiser'), (4, 2, 'CF225 host', 'the organiser, at a café without a card'), (4, 3, 'CF225 host', 'the organiser, with approval'),
  (4, 4, 'P0002 not_found', 'a man who runs an event for women'), (5, 1, 'CF164 verify', 'the co-host, not verified'), (4, 7, 'going', 'the organiser of another community'), (2, 1, 'going', 'a guest')) w(n, e, got, who);
select is(pg_temp.walk(w.n, 5), w.got, 'walking in: ' || w.who) from (values (4, 'CF225 host', 'the organiser'), (5, 'CF164 verify', 'the co-host, not verified'), (12, 'going', 'a guest who runs another community')) w(n, got, who);
select is(pg_temp.at(4, 1), null, 'and nothing is written');
select is(pg_temp.button(w.n, w.e), w.got, 'the button: ' || w.who) from (values
  (4, 1, 'null', 'the organiser'), (4, 5, 'null', 'the organiser of one that is on'), (5, 1, 'verify', 'the co-host, not verified'), (3, 4, 'going', 'a verified woman'), (4, 4, 'null', 'a man who runs an event for women'), (2, 1, 'youAreGoing', 'a guest')) w(n, e, got, who);
select is(pg_temp.as_person(4, format('select (p ->> ''organiser'') || '' '' || (p ->> ''going'') || '' '' || (p -> ''mine'')::text from public.event_page(%L) p', pg_temp.id('e', 1))), 'true 1 {"status": "none"}', 'the page says that they run it');

-- A place that is there all the same is in no number and no list --------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 1), pg_temp.uid(4), 'going');
update public.users set show_name = true where id in (pg_temp.uid(2), pg_temp.uid(4));
select is(pg_temp.going(1), '1 going, 9 left', 'a host is not counted');
select is(pg_temp.as_person(3, format('select string_agg(g.name, '', '') from public.event_shown_going(%L) g', pg_temp.id('e', 1))), 'Person02 Example', 'nor shown');
select is(private.give_up_host_places(pg_temp.id('a', 1), pg_temp.uid(4)), 1, 'as the migration does for who holds one today');
select is(pg_temp.at(4, 1), 'cancelled', 'and it is given up');
select is(private.give_up_host_places(pg_temp.id('a', 1), pg_temp.uid(4)), 0, 'once');

-- A guest becomes a host -----------------------------------------------------------------------------------------------
select is(string_agg(pg_temp.go(n, 6), ' ' order by n), 'going going going going waitlist waitlist', 'four places, and two wait') from generate_series(13, 18) n;
select pg_temp.go(13, 3), pg_temp.go(13, 7);
insert into public.event_rsvps (event_id, user_id, status, walk_in_at) values (pg_temp.id('e', 5), pg_temp.uid(13), 'going', now());
-- With a price: 1 for 13, who paid, and 2 where 13 is about to.
insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.uid(4), true, 'Example');
select is(pg_temp.as_person(4, format('select public.set_event_price(%L, 1500, ''until_24h'', ''Half back later.'', ''jazzcash'', ''Example'', ''0300 1234567'') ->> ''events''', pg_temp.id('e', e))), '1', 'a price') from (values (1), (2)) x(e);
select is(pg_temp.go(13, 1) || ' ' || pg_temp.go(13, 2), 'held held', 'two places to pay for');
update private.payments p set state = 'received', place = 'going', until = null where p.id = (pg_temp.pay(13, 1)).id;
update public.event_rsvps r set status = 'going' where r.event_id = pg_temp.id('e', 1) and r.user_id = pg_temp.uid(13);
delete from public.notifications;

insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 1), pg_temp.uid(13), 'co-host', 'Thirteen');
select is(pg_temp.at(13, w.e), w.got, w.what) from (values (6, 'cancelled', 'their place is given up'), (3, 'cancelled', 'and what they asked for'), (1, 'cancelled', 'and the one they paid'), (2, 'cancelled', 'and the one they were about to pay'),
  (5, 'going', 'not at an event that is on'), (7, 'going', 'nor at another community''s')) w(e, got, what);
select is(pg_temp.at(17, 6) || ' ' || pg_temp.at(18, 6), 'going waitlist', 'the first who waits moves up');
select is((select count(*) from public.notifications n where n.user_id = pg_temp.uid(17)), 1::bigint, 'and hears it');
select is((select concat_ws(' ', p.state, p.place, p.ended, p.refund, p.refund_why) from pg_temp.pay(13, 1) p), 'received gone cancelled owed rule', 'what they paid is settled by the refund rule');
select is((select concat_ws(' ', p.state, p.place, p.ended, p.refund) from pg_temp.pay(13, 2) p), 'released gone cancelled', 'what they had not paid is let go');
select is(pg_temp.go(13, 6), 'CF225 host', 'and they take no new one');

-- One who waits and becomes a host is passed, also if the row is still there
alter table public.community_roles disable trigger community_roles_no_place;
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 3), pg_temp.uid(18), 'co-host', 'Eighteen');
select pg_temp.event(8, 3, 1, 'Evening 8', now() + interval '6 days', now() + interval '6 days 2 hours', p_capacity => 4);
insert into public.event_rsvps (event_id, user_id, status, queued_at) select pg_temp.id('e', 8), pg_temp.uid(n), case when n > 17 then 'waitlist' else 'going' end::public.rsvp_status, case when n > 17 then now() - (30 - n) * interval '1 hour' end from generate_series(14, 19) n;
select is(pg_temp.as_person(14, format('select public.rsvp_cancel(%L) ->> ''status''', pg_temp.id('e', 8))), 'cancelled', 'somebody gives a place back');
select is(pg_temp.at(18, 8) || ' ' || pg_temp.at(19, 8), 'waitlist going', 'a host in the queue is passed');
alter table public.community_roles enable trigger community_roles_no_place;
update public.community_roles set role = 'organiser' where user_id = pg_temp.uid(18);
select is(pg_temp.at(18, 8), 'waitlist', 'another role in the same community is not becoming a host');
delete from public.community_roles where user_id = pg_temp.uid(18);
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 3), pg_temp.uid(18), 'co-host', 'Eighteen');
select is(pg_temp.at(18, 8), 'cancelled', 'and becoming one ends the wait');

-- An account that was deleted before this and is put back: its place comes back beside its role, and is given up.
alter table public.community_roles disable trigger community_roles_no_place;
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 3), pg_temp.uid(20), 'co-host', 'Twenty');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 7), pg_temp.uid(20), 'going'), (pg_temp.id('e', 1), pg_temp.uid(20), 'going');
select private.archive_account(pg_temp.uid(20));
alter table public.community_roles enable trigger community_roles_no_place;
select private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(20)));
select is(coalesce(pg_temp.at(20, 7), 'none') || ' ' || pg_temp.at(20, 1), 'cancelled going', 'a restored host has no place at their own event, and keeps the others');

-- How many came is without the hosts of then -----------------------------------------------------------------------------
select pg_temp.event(9, 1, 1, 'Evening 9', now() - interval '3 days', now() - interval '3 days' + interval '2 hours');
insert into public.visits (id, user_id, cafe_id, staff_id, code_window, drinks, event_id, created_at)
select pg_temp.id('9', n), pg_temp.uid(n), pg_temp.id('c', 1), pg_temp.id('f', 1), 257000 + n, 1, pg_temp.id('e', 9), now() - interval '3 days' from unnest(array[2, 4, 13, 16]) n;
insert into public.event_attendance (event_id, user_id, visit_id, created_at) select pg_temp.id('e', 9), pg_temp.uid(n), pg_temp.id('9', n), now() - interval '3 days' from unnest(array[2, 4, 13, 16]) n;
update public.community_roles set created_at = now() - interval '90 days' where user_id = pg_temp.uid(4);
select is(pg_temp.as_person(2, format('select public.event_page(%L) ->> ''attended''', pg_temp.id('e', 9))), '3', 'who became a host later was a guest then');

select * from finish();
rollback;
