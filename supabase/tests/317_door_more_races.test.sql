-- A scan at the moment when something else happens to the event or to the guest (docs/contracts/door.md): the event is cancelled,
-- a verification is taken back, a person is banned, and somebody else who pays deletes their account. Two and three sessions
-- with dblink, as in 295. What they write is really written, and is cleared away at the start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b', 'c']) c;
-- A test that waits for something nobody lets go of fails, instead of never ending.
select dblink_exec(c, 'set lock_timeout = ''20s''') from unnest(array['a', 'b', 'c']) c;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b3170000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.said(n integer, q text) returns text language plpgsql as $$
  declare
    r text;
    v_state text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      execute q into r;
    exception when others then
      get stacked diagnostics r = pg_exception_detail, v_state = returned_sqlstate;
      r := case when v_state = '40P01' then 'stopped' else coalesce(nullif(r, ''), sqlerrm) end;
    end;
    perform set_config('request.jwt.claims', '', true);
    return r;
  end $$;
  -- The code of guest n is always the same here, so that two sessions can show it. Event e is 200 + e.
  create function pg_temp.code(n integer) returns text language sql immutable as $$ select 'CT1.' || upper(md5('317 ' || n)) $$;
  create function pg_temp.scan(e integer, n integer, try integer) returns text language sql as $$
    select pg_temp.said(1, format('select s ->> ''status'' from public.scan_ticket(%L, %L, %L) s', pg_temp.uid(200 + e), pg_temp.code(n), pg_temp.uid(500 + try)))
  $$;
  create function pg_temp.cancel(e integer) returns text language sql as $$
    select pg_temp.said(2, format('select ''cancelled'' from public.cancel_event(%L, '''') c where c ? ''cancelled''', pg_temp.uid(200 + e)))
  $$;
  create function pg_temp.take_back(n integer) returns text language sql as $$
    select pg_temp.said(50, format('select ''taken back'' from public.take_back_verification(%L, ''Example'')', pg_temp.uid(n)))
  $$;
  create function pg_temp.ban(n integer) returns text language sql as $$
    select pg_temp.said(50, format('select ''banned'' from public.team_ban_person(%L, ''Example'')', pg_temp.uid(n)))
  $$;
  create function pg_temp.give_up(n integer) returns text language sql as $$ select 'gave up ' || private.give_up_places(pg_temp.uid(n), false) $$;
  create function pg_temp.go_away(n integer) returns text language plpgsql as $$
  begin
    perform private.archive_account(pg_temp.uid(n));
    return 'gone';
  exception when deadlock_detected then
    return 'stopped';
  end $$;
  -- The event with a price begins soon, and the scan settles the payments the host has not looked at. The time moves in the
  -- same transaction, so that no job of the server is there before it.
  create function pg_temp.late_scan(e integer, n integer, try integer) returns text language plpgsql as $$
  begin
    update public.events set starts_at = now() + interval '20 minutes', ends_at = now() + interval '2 hours' where id = pg_temp.uid(200 + e);
    return pg_temp.scan(e, n, try);
  end $$;
$do$) from unnest(array['a', 'b', 'c']) c;
create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.event_attendance where event_id::text like 'b3170000%';
    delete from public.events where id::text like 'b3170000%';
    delete from public.communities where id = pg_temp.uid(100);
    delete from public.cafes where id = pg_temp.uid(300);
    -- A ban keeps a hash of each sign-in on purpose; other files count them.
    delete from private.banned_identities b where b.hash in (select private.identity_hash(i.provider, i.provider_id)
      from private.account_bans x, private.account_identities(x.user_id) i where x.user_id::text like 'b3170000%');
    delete from private.account_bans where user_id::text like 'b3170000%';
    delete from public.admins where user_id::text like 'b3170000%';
    delete from auth.users where id in (select a.stand_in from private.archived_accounts a where a.user_id::text like 'b3170000%');
    delete from private.archived_accounts where user_id::text like 'b3170000%';
    delete from auth.users where id::text like 'b3170000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
-- 1 and 2 are the hosts, 50 is the team. Events 1 and 2 are cancelled, at 3 something happens to the guests, 4 and 5 have a price.
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '923003170' || lpad(n::text, 3, '0') from generate_series(1, 50) n where n < 25 or n = 50;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 8, now(), now(), false from generate_series(1, 24) n;
  insert into public.admins (user_id) values (pg_temp.uid(50));
  insert into public.cafes (id, name, location, area, status) values (pg_temp.uid(300), 'Example Rooms', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'live');
  insert into public.communities (id, name, slug, kind, tag, area, often)
  values (pg_temp.uid(100), 'Turn Takers', 'turn-takers-317', 'Book circle', 'Books', 'Test Area', 'Weekly');
  insert into public.community_roles (community_id, user_id, role, display_name) values
    (pg_temp.uid(100), pg_temp.uid(1), 'organiser', 'One'), (pg_temp.uid(100), pg_temp.uid(2), 'co-host', 'Two');
  insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
  select pg_temp.uid(200 + e), pg_temp.uid(100), pg_temp.uid(300), 'Evening ' || e, now() + case when e > 3 then interval '5 days' else interval '10 minutes' end,
         now() + case when e > 3 then interval '5 days 2 hours' else interval '2 hours' end, 12, 'confirmed' from generate_series(1, 5) e;
  insert into public.event_rsvps (event_id, user_id, status) select pg_temp.uid(200 + e), pg_temp.uid(n), 'going'
    from (values (1, 3), (2, 4), (3, 5), (3, 6), (3, 7), (3, 8), (3, 9), (3, 10)) x(e, n);
  insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.uid(1), true, 'Example');
  do $$
  declare
    x record;
    v text;
  begin
    for x in select e from generate_series(4, 5) e loop
      v := pg_temp.said(1, format('select ''set'' from public.set_event_price(%L, 1500, ''until_24h'', ''Half back later.'', ''jazzcash'', ''Sana Example'', ''0300 1234567'')', pg_temp.uid(200 + x.e)));
      if v is distinct from 'set' then raise exception 'no price: %', v; end if;
    end loop;
    -- Three pay for each, one after the other, and the host looks at none of it.
    for x in select * from (values (1, 4, 11), (2, 4, 12), (3, 4, 13), (4, 5, 14), (5, 5, 15), (6, 5, 16)) y(i, e, n) order by i loop
      v := pg_temp.said(x.n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.uid(200 + x.e)));
      if v is distinct from 'held' then raise exception 'no place: %', v; end if;
      update private.payments p set held_at = now() - interval '1 hour' + x.i * interval '1 minute' where p.user_id = pg_temp.uid(x.n);
      v := pg_temp.said(x.n, format('select public.start_payment_proof(%L)::text', pg_temp.uid(200 + x.e)));
      perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
      perform public.finish_payment_proof((v::jsonb ->> 'id')::uuid, v::jsonb ->> 'path');
      perform set_config('request.jwt.claims', '', true);
    end loop;
  end $$;
  insert into private.event_tickets (code_hash, event_id, user_id, expires_at)
  select private.secret_digest(pg_temp.code(n)), pg_temp.uid(200 + e), pg_temp.uid(n), now() + interval '1 hour'
    from (values (1, 3), (2, 4), (3, 5), (3, 6), (3, 7), (3, 8), (3, 9), (3, 10), (4, 11), (5, 14)) x(e, n);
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
create function pg_temp.one(q text) returns text language sql as $$ select r from dblink('a', q) x(r text) $$;

-- Is somebody in, and do they have the place?
create function pg_temp.stands(n integer) returns text language sql as $$
  select pg_temp.one(format($q$select concat_ws(', ', case when exists (select 1 from public.event_attendance a where a.user_id = pg_temp.uid(%1$s)) then 'in' else 'not in' end,
    coalesce((select r.status::text from public.event_rsvps r where r.user_id = pg_temp.uid(%1$s)), 'no place'))$q$, n))
$$;

-- The event is cancelled.
select is(pg_temp.race('pg_temp.scan(1, 3, 1)', 'pg_temp.cancel(1)'), 'waited | in | cancelled', 'a ticket is scanned while the event is cancelled: in, and cancelled then');
select is(pg_temp.race('pg_temp.cancel(2)', 'pg_temp.scan(2, 4, 2)'), 'waited | cancelled | cancelled', 'the other way round nobody is let in');
select is(pg_temp.stands(3) || ' / ' || pg_temp.stands(4), 'in, going / not in, going', 'one row, for the first');

-- The guest.
select is(pg_temp.race('pg_temp.scan(3, 5, 3)', 'pg_temp.take_back(5)'), 'waited | in | taken back', 'a verification is taken back while the ticket is scanned');
select is(pg_temp.stands(5), 'in, going', 'who is in keeps the place');
select is(pg_temp.race('pg_temp.take_back(6)', 'pg_temp.scan(3, 6, 4)'), 'waited | taken back | out_of_date', 'the other way round the ticket does not work any more');
select is(pg_temp.stands(6), 'not in, cancelled', 'and the place is free');
select is(pg_temp.race('pg_temp.scan(3, 7, 5)', 'pg_temp.give_up(7)'), 'waited | in | gave up 0', 'places are taken away while the ticket is scanned: asked again after the wait');
select is(pg_temp.stands(7), 'in, going', 'who is in keeps the place here too');
select is(pg_temp.race('pg_temp.give_up(8)', 'pg_temp.scan(3, 8, 6)'), 'waited | gave up 1 | gave_up', 'and the other way round');
select is(regexp_replace(pg_temp.race('pg_temp.scan(3, 9, 7)', 'pg_temp.ban(9)'), '^(did not wait|waited) . ', ''), 'in | banned', 'a person is banned while the ticket is scanned');
select is(regexp_replace(pg_temp.race('pg_temp.ban(10)', 'pg_temp.scan(3, 10, 8)'), '^(did not wait|waited) . ', ''), 'banned | out_of_date', 'the other way round the ticket does not work any more');
select is(left(pg_temp.stands(9), 3) || ' / ' || pg_temp.stands(10), 'in, / not in, no place', 'one row, for the first');

-- The scan settles the payments the host has not looked at, and writes to everybody who made one. One of them goes.
select is(pg_temp.race('pg_temp.late_scan(4, 11, 9)', 'pg_temp.go_away(12)'), 'waited | in | gone', 'somebody else who pays deletes their account during the scan');
select is(pg_temp.stands(11) || ' / ' || pg_temp.stands(13), 'in, going / not in, going', 'the guest is in, and the third has the place');

-- The worst moment: the scan has the event and waits before the payment of 15, who has been locked by the deletion, which waits
-- for the event. The server stops one of the two; asked again with the same id it is as if nothing had been.
create function pg_temp.worst() returns text language plpgsql as $$
declare
  v_a integer;
  v_b integer;
  r_a text;
  r_b text;
begin
  select pid into v_a from dblink('a', 'select pg_backend_pid()') x(pid integer);
  select pid into v_b from dblink('b', 'select pg_backend_pid()') x(pid integer);
  perform dblink_exec('c', 'begin');
  perform * from dblink('c', 'select p.id::text from private.payments p where p.user_id = pg_temp.uid(14) for update') x(id text);
  perform dblink_send_query('a', 'select pg_temp.late_scan(5, 14, 10)');
  for i in 1..50 loop
    perform pg_sleep(0.1);
    exit when exists (select 1 from pg_locks l where l.pid = v_a and not l.granted);
  end loop;
  perform dblink_send_query('b', 'select pg_temp.go_away(15)');
  for i in 1..50 loop
    perform pg_sleep(0.1);
    exit when exists (select 1 from pg_locks l where l.pid = v_b and not l.granted);
  end loop;
  perform dblink_exec('c', 'commit');
  select r into r_a from dblink_get_result('a') x(r text);
  perform * from dblink_get_result('a') x(r text);
  select r into r_b from dblink_get_result('b') x(r text);
  perform * from dblink_get_result('b') x(r text);
  return r_a || ' | ' || r_b;
end $$;
select matches(pg_temp.worst(), '^(stopped . gone|in . stopped|in . gone)$', 'at the worst moment one of the two is stopped, never both');
select is(pg_temp.one('select pg_temp.late_scan(5, 14, 10)'), 'in', 'the phone asks again with the same id: in');
select is(pg_temp.stands(14) || ' / ' || pg_temp.stands(16), 'in, going / not in, going', 'one row, and the third has the place');
select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b', 'c']) c;

select * from finish();
rollback;
