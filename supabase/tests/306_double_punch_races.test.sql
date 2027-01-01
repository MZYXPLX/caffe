-- The double punch when two counters are at it at the same moment (20270302100000_counter_double_punch.sql): never more
-- than 3 drinks of a guest at one event count double. One session cannot test a lock, so this file opens two more with
-- dblink, lets the first do its part and hold the transaction open, starts the second, sees that it waits, and only
-- then commits the first. What those sessions write is really written, so it is cleared away at the start and at the
-- end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b3060000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- The server asks for a password at its own address, which dblink wants for anybody but a superuser.
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;
select dblink_exec(c, 'set lock_timeout = ''15s''') from unnest(array['a', 'b']) c;

-- In both sessions: an order of person n with the code of a window, and its undo, in a few words.
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b3060000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.order(n integer, step integer, drinks integer) returns text language sql as $$
    select concat_ws(' ', r ->> 'status', r ->> 'drinks', r ->> 'punches_added', '+' || (r -> 'event' ->> 'doubled'))
      from public.staff_record_visit('tok-306',
             'caffe1:' || pg_temp.uid(2000 + n) || ':' || private.totp_code(decode(repeat('ab', 20), 'hex'), private.code_window(now()) + step), drinks) r
  $$;
  create function pg_temp.undo(n integer) returns text language sql as $$
    select concat_ws(' ', r ->> 'status', r ->> 'punches_removed')
      from public.staff_undo_visit('tok-306', (select v.id from public.visits v where v.user_id = pg_temp.uid(n) order by v.created_at desc limit 1)) r
  $$;
$do$) from unnest(array['a', 'b']) c;

create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.event_attendance where event_id = pg_temp.uid(501);
    delete from auth.users where id::text like 'b3060000%';
    delete from private.staff_shifts where cafe_id = pg_temp.uid(201);
    delete from public.counter_devices where cafe_id = pg_temp.uid(201);
    delete from public.cafe_staff where cafe_id = pg_temp.uid(201);
    delete from public.events where id = pg_temp.uid(501);
    delete from public.communities where id = pg_temp.uid(600);
    delete from public.cafes where id = pg_temp.uid(201);
    delete from public.brands where id = pg_temp.uid(101);
    commit;
  $do$)
$$;
select pg_temp.clear();

-- Three guests whose tickets were scanned at an event that is on, with a double punch.
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92303060' || lpad(n::text, 4, '0') from generate_series(1, 4) n;
  insert into public.devices (id, user_id, platform) select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android' from generate_series(1, 3) n;
  insert into private.device_secrets (device_id, totp_secret) select pg_temp.uid(2000 + n), decode(repeat('ab', 20), 'hex') from generate_series(1, 3) n;
  insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values (pg_temp.uid(101), 'Race Café', 12, '12 punches = 1 free drink', 20);
  insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
    (true, pg_temp.uid(201), pg_temp.uid(101), 'Race Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area 306', 'Test City 306', 'live');
  insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.uid(301), pg_temp.uid(201), 'Barista', 'barista');
  insert into public.counter_devices (id, cafe_id) values (pg_temp.uid(401), pg_temp.uid(201));
  insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
  values (private.secret_digest('tok-306'), pg_temp.uid(401), pg_temp.uid(201), pg_temp.uid(301), now(), now() + interval '12 hours');
  insert into public.communities (id, name, slug, kind, tag, area, often) values
    (pg_temp.uid(600), 'Race Readers', 'race-readers-306', 'Book circle', 'Books', 'Test Area 306', 'Every Thursday');
  insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
    (pg_temp.uid(501), pg_temp.uid(600), pg_temp.uid(201), 'On', now() - interval '1 hour', now() + interval '1 hour', 40, 'confirmed');
  insert into private.event_perks (event_id, cafe_id, perk) values (pg_temp.uid(501), pg_temp.uid(201), 'double_punch');
  insert into public.event_attendance (event_id, user_id, how) select pg_temp.uid(501), pg_temp.uid(n), 'scan' from generate_series(1, 3) n;
  commit;
$do$);

-- "waited" when the second could not go on before the first was done, then what each of them got.
create function pg_temp.race(first text, second text) returns text language plpgsql as $$
declare
  v_first text;
  v_second text;
  v_waits boolean := false;
begin
  perform dblink_exec('a', 'begin');
  select r into v_first from dblink('a', 'select ' || first) x(r text);
  perform dblink_send_query('b', 'select ' || second);
  for i in 1..50 loop
    perform pg_sleep(0.1);
    v_waits := exists (select 1 from pg_locks l where l.locktype = 'advisory' and not l.granted);
    exit when v_waits or dblink_is_busy('b') = 0;
  end loop;
  perform dblink_exec('a', 'commit');
  select r into v_second from dblink_get_result('b') x(r text);
  perform * from dblink_get_result('b') x(r text);
  return concat_ws(' | ', case when v_waits then 'waited' else 'did not wait' end, v_first, v_second);
end $$;

select is(pg_temp.race('pg_temp.order(1, -1, 2)', 'pg_temp.order(1, 0, 2)'), 'waited | recorded 2 4 +2 | recorded 2 3 +1',
  'two orders of one guest at the same moment: 3 drinks doubled, not 4');
select is(pg_temp.race('pg_temp.order(2, -1, 3)', 'pg_temp.order(2, 0, 3)'), 'waited | recorded 3 6 +3 | recorded 3 3',
  'the first takes them all: nothing is left for the second');
select is((select r from dblink('a', 'select pg_temp.order(3, -1, 3)') x(r text)), 'recorded 3 6 +3', 'a third guest has used theirs');
select is(pg_temp.race('pg_temp.undo(3)', 'pg_temp.order(3, 0, 2)'), 'waited | undone 6 | recorded 2 4 +2',
  'an order while the last one is undone gets the drinks that came back');
select is_empty($$ select v.user_id from public.visits v join public.punch_ledger p on p.visit_id = v.id and p.reason = 'event_perk'
   where v.event_id = pg_temp.uid(501) and v.undone_at is null group by 1 having sum(p.delta) > 3 $$, 'nobody has more than 3');
select is((select string_agg(k.punches::text, ' ' order by k.user_id) from public.cards k where k.brand_id = pg_temp.uid(101)), '7 9 4', 'and the cards add up');

select pg_temp.clear();
select is((select count(*)::int from auth.users where id::text like 'b3060000%'), 0, 'all cleared away');
select dblink_disconnect(c) from unnest(array['a', 'b']) c;
select * from finish();
rollback;
