-- Who runs a community takes no place at its events and is in no number, and gives up what they hold when they become a host
-- (docs/contracts/events-access.md, "Hosts"). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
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

-- Two at once: a place, and becoming a host. As in 176_community_locks.test.sql.
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b2570000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.go(n integer) returns text language plpgsql as $$
  declare
    r text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      r := public.rsvp_going(pg_temp.uid(200)) ->> 'status';
    exception when others then
      get stacked diagnostics r = pg_exception_detail;
    end;
    perform set_config('request.jwt.claims', '', true);
    return r;
  end $$;
  create function pg_temp.host(n integer) returns text language plpgsql as $$
  begin
    insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.uid(100), pg_temp.uid(n), 'co-host', 'Example');
    return 'a host';
  end $$;
$do$) from unnest(array['a', 'b']) c;
create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.events where id = pg_temp.uid(200);
    delete from public.communities where id = pg_temp.uid(100);
    delete from public.cafes where id = pg_temp.uid(300);
    delete from auth.users where id::text like 'b2570000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '923002570' || lpad(n::text, 3, '0') from generate_series(1, 3) n;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 8, now(), now(), false from generate_series(1, 3) n;
  insert into public.cafes (id, name, location, area, status) values (pg_temp.uid(300), 'Example Rooms', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'live');
  insert into public.communities (id, name, slug, kind, tag, area, often)
  values (pg_temp.uid(100), 'Turn Takers', 'turn-takers-257', 'Book circle', 'Books', 'Test Area', 'Weekly');
  insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.uid(100), pg_temp.uid(3), 'organiser', 'Three');
  insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
  values (pg_temp.uid(200), pg_temp.uid(100), pg_temp.uid(300), 'Evening', now() + interval '2 days', now() + interval '2 days 2 hours', 10, 'confirmed');
  commit;
$do$);
create function pg_temp.race(first text, second text) returns text language plpgsql as $$
declare
  v_first text;
  v_second text;
  v_pid integer;
  v_waits boolean := false;
begin
  select pid into v_pid from dblink('b', 'select pg_backend_pid()') x(pid integer);
  perform dblink_exec('a', 'begin');
  select r into v_first from dblink('a', 'select ' || first) x(r text);
  perform dblink_send_query('b', 'select ' || second);
  for i in 1..50 loop
    perform pg_sleep(0.1);
    v_waits := exists (select 1 from pg_locks l where l.pid = v_pid and not l.granted);
    exit when v_waits or dblink_is_busy('b') = 0;
  end loop;
  perform dblink_exec('a', 'commit');
  select r into v_second from dblink_get_result('b') x(r text);
  perform * from dblink_get_result('b') x(r text);
  return concat_ws(' | ', case when v_waits then 'waited' else 'did not wait' end, v_first, v_second);
end $$;
create function pg_temp.stands(n integer) returns text language sql as $$
  select r from dblink('a', format('select coalesce((select v.status::text from public.event_rsvps v where v.user_id = %L), ''none'')', ('b2570000-0000-4000-8000-' || lpad(n::text, 12, '0')))) x(r text)
$$;
select is(pg_temp.race('pg_temp.go(1)', 'pg_temp.host(1)'), 'waited | going | a host', 'becoming a host while taking a place');
select is(pg_temp.stands(1), 'cancelled', 'the place is given up');
select dblink_exec('a', $do$delete from public.community_roles where user_id = pg_temp.uid(1)$do$);
select is(pg_temp.race('pg_temp.host(2)', 'pg_temp.go(2)'), 'waited | a host | host', 'taking a place while becoming a host');
select is(pg_temp.stands(2), 'none', 'there is none');
select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;

select * from finish();
rollback;
