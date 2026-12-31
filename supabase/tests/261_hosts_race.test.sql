-- Two at once: taking a place, and becoming a host. One session cannot test a lock, so two more are opened with dblink, as in
-- 176 and 254. A file of its own: 257 switches a trigger off and on, which keeps community_roles locked until that file ends, and
-- the two here would wait for it for ever. What they write is really written, and is cleared away at the start and at the end.
-- Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;
-- A test that waits for something nobody lets go of fails, instead of never ending.
select dblink_exec(c, 'set lock_timeout = ''20s''') from unnest(array['a', 'b']) c;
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
