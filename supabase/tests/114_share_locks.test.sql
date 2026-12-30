-- Two things at the same moment: shares, undos and redeems of the same punches, from two phones at once. One
-- session cannot test a lock, so this file opens two more with dblink, lets the first do its part and hold the
-- transaction open, starts the second, sees that it waits, and only then commits the first. What those sessions
-- write is really written, so it is cleared away at the start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1140000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- The server asks for a password at its own address, which dblink wants for anybody but a superuser.
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;

-- In both sessions: ids, and what person n gets for a call, or "code word" of the refusal.
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b1140000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
  declare
    r text;
    v_state text;
    v_detail text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      execute q into r;
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
      r := btrim(v_state || ' ' || coalesce(v_detail, ''));
    end;
    return r;
  end $$;
  create function pg_temp.share(n integer, friend integer, punches integer, request integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.share_punches(%L, %L, %L, %L)', pg_temp.uid(1000 + n),
      jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(friend), 'punches', punches)),
      array(select r.id from public.rewards r where r.user_id = pg_temp.uid(n) and r.voided_at is null), pg_temp.uid(request)))
  $$;
  create function pg_temp.undo(n integer) returns text language sql as $$
    select u ->> 'status' || coalesce(' ' || (u ->> 'shared_back') || ' ' || (u ->> 'shared_kept'), '')
      from public.staff_undo_visit('tok-114', pg_temp.uid(1000 + n)) u
  $$;
  create function pg_temp.redeem(n integer) returns text language sql as $$
    select public.staff_redeem_reward('tok-114',
             'caffe1:' || pg_temp.uid(2000 + n) || ':' || private.totp_code(decode(repeat('ab', 20), 'hex'), private.code_window(now())),
             (select r.id from public.rewards r where r.user_id = pg_temp.uid(n))) ->> 'status'
  $$;
$do$) from unnest(array['a', 'b']) c;

create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.flags where cafe_id = pg_temp.uid(201);
    delete from auth.users where id::text like 'b1140000%';
    delete from private.punch_shares where cafe_id = pg_temp.uid(201);
    delete from private.staff_shifts where cafe_id = pg_temp.uid(201);
    delete from public.counter_devices where cafe_id = pg_temp.uid(201);
    delete from public.cafe_staff where cafe_id = pg_temp.uid(201);
    delete from public.cafes where id = pg_temp.uid(201);
    delete from public.brands where id = pg_temp.uid(101);
    commit;
  $do$)
$$;
select pg_temp.clear();

-- Twenty people, all friends with those they need, each with an order of so many drinks on a card of 6.
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92301140' || lpad(n::text, 4, '0') from generate_series(1, 30) n;
  insert into public.devices (id, user_id, platform) select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android' from generate_series(1, 30) n;
  insert into private.device_secrets (device_id, totp_secret) select pg_temp.uid(2000 + n), decode(repeat('ab', 20), 'hex') from generate_series(1, 30) n;
  insert into private.friends (person_a, person_b) select pg_temp.uid(a), pg_temp.uid(b) from generate_series(1, 30) a, generate_series(1, 30) b where a < b;
  insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Lock Brand', 6, 'One free drink');
  insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
  values (true, pg_temp.uid(201), pg_temp.uid(101), 'Lock Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Lock Area', 'Lockville', 'live');
  insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.uid(301), pg_temp.uid(201), 'Barista', 'barista');
  insert into public.counter_devices (id, cafe_id) values (pg_temp.uid(401), pg_temp.uid(201));
  insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
  values (private.secret_digest('tok-114'), pg_temp.uid(401), pg_temp.uid(201), pg_temp.uid(301), now(), now() + interval '1 hour');
  create temp table orders as select * from (values (1, 2), (4, 2), (6, 2), (8, 2), (10, 5), (11, 1), (12, 5), (13, 1), (14, 6), (16, 6), (18, 2), (19, 2)) o(n, drinks);
  insert into public.visits (id, user_id, cafe_id, staff_id, drinks, code_window)
  select pg_temp.uid(1000 + o.n), pg_temp.uid(o.n), pg_temp.uid(201), pg_temp.uid(301), o.drinks, 1 from orders o;
  do $$ begin
    perform private.punch_card(pg_temp.uid(o.n), b, pg_temp.uid(201), pg_temp.uid(1000 + o.n), pg_temp.uid(301), o.drinks, now())
       from orders o, public.brands b where b.id = pg_temp.uid(101);
  end $$;
  insert into private.visit_results (visit_id, result) select pg_temp.uid(1000 + o.n), '{}' from orders o;
  drop table orders;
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
-- What a share answered, short: how many punches and whether it was a repeat.
create function pg_temp.short(t text) returns text language sql as $$
  select string_agg(case when p like '{%' then 'shared ' || (p::jsonb ->> 'punches') || case when (p::jsonb ->> 'repeat')::boolean then ' before' else '' end else p end, ' | ' order by o)
    from unnest(string_to_array(t, ' | ')) with ordinality x(p, o)
$$;
-- "3/6 +1" is 3 punches on a card of 6 and one reward that was not voided.
create function pg_temp.cards(variadic people integer[]) returns text language sql as $$
  select string_agg((private.card_state(pg_temp.uid(n), pg_temp.uid(101)) ->> 'punches')
           || coalesce('+' || nullif((select count(*) from public.rewards r where r.user_id = pg_temp.uid(n) and r.voided_at is null), 0), ''), ' ' order by o)
    from unnest(people) with ordinality x(n, o)
$$;

select is(pg_temp.short(pg_temp.race('pg_temp.share(1, 2, 1, 501)', 'pg_temp.share(1, 3, 1, 502)')), 'waited | shared 1 | CF240 already_shared', 'one order shared twice at once: once, also with a punch left in it');
select is(pg_temp.cards(1, 2, 3), '1 1 0', 'and it is with the first friend only');

select is(pg_temp.short(pg_temp.race('pg_temp.share(4, 5, 2, 503)', 'pg_temp.share(4, 5, 2, 503)')), 'waited | shared 2 | shared 2 before', 'the same request twice at once: once');
select is(pg_temp.cards(4, 5), '0 2', 'and 2 punches, not 4');

select is(pg_temp.short(pg_temp.race('pg_temp.share(6, 7, 2, 504)', 'pg_temp.undo(6)')), 'waited | shared 2 | undone 2 0', 'an undo while the payer shares takes them back from the friend');
select is(pg_temp.cards(6, 7), '0 0', 'nobody has them');
select is((select string_agg(n.title, ', ') from public.notifications n where n.user_id in (pg_temp.uid(6), pg_temp.uid(7)) and n.kind = 'visit_undone'),
  'A visit was undone at Lock Café, A visit was undone at Lock Café', 'and both are told');

select is(pg_temp.short(pg_temp.race('pg_temp.undo(8)', 'pg_temp.share(8, 9, 2, 505)')), 'waited | undone | 55000 undone', 'a share while the barista undoes comes too late');
select is(pg_temp.cards(8, 9), '0 0', 'nobody has them');

-- 11 shares 1 with 10, who has 5: a reward.
select ok((select r from dblink('a', 'select pg_temp.share(11, 10, 1, 506)') x(r text)) like '{%', '10 has a reward');
select is(pg_temp.race('pg_temp.redeem(10)', 'pg_temp.undo(11)'), 'waited | redeemed | undone 0 1', 'an undo while the friend collects leaves the reward');
select is(pg_temp.cards(10, 11), '0+1 0', 'collected');
select is((select count(*)::int from public.flags where kind = 'share_kept' and user_id = pg_temp.uid(10)), 1, 'and flags it');

select ok((select r from dblink('a', 'select pg_temp.share(13, 12, 1, 507)') x(r text)) like '{%', '12 has a reward');
select is(pg_temp.race('pg_temp.undo(13)', 'pg_temp.redeem(12)'), 'waited | undone 1 0 | not_found', 'collecting while the barista undoes comes too late');
select is(pg_temp.cards(12, 13), '5 0', 'the friend has their own 5');

select is(pg_temp.short(pg_temp.race('pg_temp.redeem(14)', 'pg_temp.share(14, 15, 1, 508)')), 'waited | redeemed | CF112 not_enough', 'sharing out of a card while its reward is collected comes too late');
select is(pg_temp.cards(14, 15), '0+1 0', 'the punches are in the drink');

select is(pg_temp.short(pg_temp.race('pg_temp.share(16, 17, 1, 509)', 'pg_temp.redeem(16)')), 'waited | shared 1 | not_found', 'collecting a reward while its card is shared out of comes too late');
select is(pg_temp.cards(16, 17), '5 1', 'the reward is gone and the punches are there');

select is(pg_temp.short(pg_temp.race('pg_temp.share(18, 19, 2, 510)', 'pg_temp.share(19, 18, 2, 511)')), 'waited | shared 2 | shared 2', 'two friends sharing with each other at once');
select is(pg_temp.cards(18, 19), '2 2', 'swap their punches');
select is((select count(*)::int from pg_locks l where l.locktype = 'advisory'), 0, 'and no lock is left');

select is((select count(*)::int from public.cards c where c.brand_id = pg_temp.uid(101)
            and c.punches <> (select sum(l.delta) from public.punch_ledger l where l.user_id = c.user_id and l.brand_id = c.brand_id)), 0, 'every card is the sum of its ledger');

select pg_temp.clear();
select is((select count(*)::int from auth.users where id::text like 'b1140000%'), 0, 'all cleared away');
select dblink_disconnect(c) from unnest(array['a', 'b']) c;
select * from finish();
rollback;
