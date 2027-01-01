-- Two hosts at the same moment (docs/contracts/door.md): one gets "in", the other "used", and nobody is recorded twice. One
-- session cannot test a lock, so two more are opened with dblink, as in 261. What they write is really written, and is cleared
-- away at the start and at the end. Names are invented.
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
    select ('b2950000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.said(n integer, q text) returns text language plpgsql as $$
  declare
    r text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      execute q into r;
    exception when others then
      get stacked diagnostics r = pg_exception_detail;
      r := coalesce(nullif(r, ''), sqlerrm);
    end;
    perform set_config('request.jwt.claims', '', true);
    return r;
  end $$;
  -- The code of guest n is always the same here, so that two sessions can show it.
  create function pg_temp.code(n integer) returns text language sql immutable as $$ select 'CT1.' || upper(md5('295 ' || n)) $$;
  create function pg_temp.scan(host integer, n integer, try integer) returns text language sql as $$
    select pg_temp.said(host, format('select s ->> ''status'' from public.scan_ticket(%L, %L, %L) s', pg_temp.uid(200), pg_temp.code(n), pg_temp.uid(try)))
  $$;
  create function pg_temp.mark(host integer, n integer) returns text language sql as $$
    select pg_temp.said(host, format('select m ->> ''how'' from public.mark_guest(%L, %L, true) m', pg_temp.uid(200), private.door_key(pg_temp.uid(200), pg_temp.uid(host), pg_temp.uid(n))))
  $$;
  create function pg_temp.leave(n integer) returns text language sql as $$
    select pg_temp.said(n, format('select r ->> ''status'' from public.rsvp_cancel(%L) r', pg_temp.uid(200)))
  $$;
  create function pg_temp.walk(n integer) returns text language sql as $$
    select pg_temp.said(n, format('select r ->> ''status'' from public.walk_in(%L) r', pg_temp.uid(200)))
  $$;
  create function pg_temp.let_in(host integer, n integer, try integer) returns text language sql as $$
    select pg_temp.said(host, format('select concat_ws('' '', s ->> ''status'', s ->> ''can_let_in'') from public.scan_ticket(%L, %L, %L, true) s', pg_temp.uid(200), pg_temp.code(n), pg_temp.uid(try)))
  $$;
  create function pg_temp.go_away(n integer) returns text language plpgsql as $$
  begin
    perform private.archive_account(pg_temp.uid(n));
    return 'gone';
  end $$;
$do$) from unnest(array['a', 'b']) c;
create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.event_attendance where event_id = pg_temp.uid(200);
    delete from public.events where id = pg_temp.uid(200);
    delete from public.communities where id = pg_temp.uid(100);
    delete from public.cafes where id = pg_temp.uid(300);
    delete from auth.users where id in (select a.stand_in from private.archived_accounts a where a.user_id::text like 'b2950000%');
    delete from private.archived_accounts where user_id::text like 'b2950000%';
    delete from auth.users where id::text like 'b2950000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '923002950' || lpad(n::text, 3, '0') from generate_series(1, 9) n;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 8, now(), now(), false from generate_series(1, 9) n;
  insert into public.cafes (id, name, location, area, status) values (pg_temp.uid(300), 'Example Rooms', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'live');
  insert into public.communities (id, name, slug, kind, tag, area, often)
  values (pg_temp.uid(100), 'Turn Takers', 'turn-takers-295', 'Book circle', 'Books', 'Test Area', 'Weekly');
  insert into public.community_roles (community_id, user_id, role, display_name) values
    (pg_temp.uid(100), pg_temp.uid(1), 'organiser', 'One'), (pg_temp.uid(100), pg_temp.uid(2), 'co-host', 'Two');
  insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, walk_ins)
  values (pg_temp.uid(200), pg_temp.uid(100), pg_temp.uid(300), 'Evening', now() + interval '10 minutes', now() + interval '2 hours', 6, 'confirmed', true);
  insert into public.event_rsvps (event_id, user_id, status) select pg_temp.uid(200), pg_temp.uid(n), 'going' from generate_series(3, 8) n;
  insert into private.event_tickets (code_hash, event_id, user_id, expires_at)
  select private.secret_digest(pg_temp.code(n)), pg_temp.uid(200), pg_temp.uid(n), now() + interval '1 hour' from generate_series(3, 8) n;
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

select is(pg_temp.race('pg_temp.scan(1, 3, 501)', 'pg_temp.scan(2, 3, 502)'), 'waited | in | used', 'two hosts scan the same ticket at the same moment');
select is(pg_temp.one('select count(*) || '' '' || max(set_by::text) from public.event_attendance where user_id = pg_temp.uid(3)'), '1 b2950000-0000-4000-8000-000000000001', 'one row, by the first');
select is(pg_temp.race('pg_temp.scan(1, 4, 503)', 'pg_temp.scan(1, 4, 503)'), 'waited | in | in', 'one phone asks twice for the same reading: the same answer');
select is(pg_temp.race('pg_temp.scan(1, 5, 504)', 'pg_temp.mark(2, 5)'), 'waited | in | scan', 'one scans while the other marks by hand: it stays a scan');
select is(pg_temp.race('pg_temp.mark(2, 6)', 'pg_temp.scan(1, 6, 505)'), 'waited | hand | used', 'and the other way round');
select is(pg_temp.race('pg_temp.scan(1, 7, 506)', 'pg_temp.leave(7)'), 'waited | in | scanned', 'a guest gives up the place while the ticket is scanned: it is too late');
select is(pg_temp.race('pg_temp.leave(8)', 'pg_temp.scan(1, 8, 507)'), 'waited | cancelled | gave_up', 'the ticket is scanned while the guest gives up the place');
select is(pg_temp.race('pg_temp.let_in(1, 8, 508)', 'pg_temp.walk(9)'), 'waited | in | full', 'the last place: one is let in while another walks in');
select is(pg_temp.one('select count(*)::text from public.event_rsvps where event_id = pg_temp.uid(200) and status = ''going'''), '6', 'and nobody is one too many');
select dblink_exec('a', $do$delete from public.event_attendance where user_id = pg_temp.uid(3)$do$);
select is(pg_temp.race('pg_temp.go_away(3)', 'pg_temp.scan(1, 3, 509)'), 'waited | gone | out_of_date', 'an account is deleted while its ticket is scanned');
select is(pg_temp.race('pg_temp.scan(1, 4, 510)', 'pg_temp.go_away(4)'), 'waited | used | gone', 'and the other way round');
select is(pg_temp.one('select count(*)::text from public.event_attendance a where a.event_id = pg_temp.uid(200)'), '5', 'who came stays counted');
select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;

select * from finish();
rollback;
