-- Two check-ins of one person at the same moment, from two phones or from one that asked twice. As in test 114: two
-- more sessions with dblink, the first holds its transaction open, the second waits, and what they write is really
-- written, so it is cleared away at the start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();

select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b2170000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b2170000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.go(n integer, p_cafe integer, p_id integer) returns text language plpgsql as $$
  declare
    r jsonb;
    v_state text;
    v_detail text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      r := public.check_in(pg_temp.uid(200 + p_cafe), pg_temp.uid(1000 + p_id));
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
      return btrim(v_state || ' ' || coalesce(v_detail, ''));
    end;
    return right(r ->> 'id', 3)::integer || ' at ' || right(r -> 'cafe' ->> 'name', 1) || case when (r ->> 'on')::boolean then ' on' else ' over' end;
  end $$;
  create function pg_temp.gone(n integer) returns text language plpgsql as $$
  begin
    perform private.archive_account(pg_temp.uid(n));
    return 'gone';
  end $$;
$do$) from unnest(array['a', 'b']) c;

create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from private.archived_accounts where user_id::text like 'b2170000%';
    delete from auth.users where id::text like 'b2170000%';
    delete from public.cafes where id::text like 'b2170000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92302170' || lpad(n::text, 4, '0') from generate_series(1, 6) n;
  insert into public.cafes (id, name, location, area, city, status, has_card)
  select pg_temp.uid(200 + n), 'Moment Café ' || n, extensions.st_point(31, 31, 4326)::extensions.geography, 'Moment Area', 'Momentville', 'live', false
    from generate_series(1, 8) n;
  commit;
$do$);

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
    v_waits := exists (select 1 from pg_locks l where l.locktype in ('transactionid', 'tuple') and not l.granted);
    exit when v_waits or dblink_is_busy('b') = 0;
  end loop;
  perform dblink_exec('a', 'commit');
  select r into v_second from dblink_get_result('b') x(r text);
  perform * from dblink_get_result('b') x(r text);
  return concat_ws(' | ', case when v_waits then 'waited' else 'did not wait' end, v_first, v_second);
end $$;
create function pg_temp.rows(n integer) returns text language sql as $$
  select count(*) || ' in all, ' || count(*) filter (where k.left_at is null) || ' on' from private.check_ins k where k.user_id = pg_temp.uid(n)
$$;

select is(pg_temp.race('pg_temp.go(1, 1, 1)', 'pg_temp.go(1, 1, 1)'), 'waited | 1 at 1 on | 1 at 1 on', 'the same call twice at once: the same answer');
select is(pg_temp.rows(1), '1 in all, 1 on', 'and one check-in');
select is((select m.visits from private.cafe_visit_months m where m.cafe_id = pg_temp.uid(201)), 1, 'that counts once');

select is(pg_temp.race('pg_temp.go(2, 1, 2)', 'pg_temp.go(2, 1, 3)'), 'waited | 2 at 1 on | 2 at 1 on', 'two phones at one café at once: one check-in');
select is(pg_temp.rows(2), '1 in all, 1 on', 'in the table too');

select is(pg_temp.race('pg_temp.go(3, 1, 4)', 'pg_temp.go(3, 2, 5)'), 'waited | 4 at 1 on | 5 at 2 on', 'two phones at two cafés at once: both are taken');
select is(pg_temp.rows(3), '2 in all, 1 on', 'and the first one ended');

select dblink_exec('a', $do$ do $$ begin perform pg_temp.go(4, n, 10 + n) from generate_series(1, 4) n; end $$ $do$);
select is(pg_temp.race('pg_temp.go(4, 5, 15)', 'pg_temp.go(4, 6, 16)'), 'waited | 15 at 5 on | CF220 day_limit', 'the fifth and a sixth café at once: five');
select is(pg_temp.rows(4), '5 in all, 1 on', 'and not six');

select is(pg_temp.race('pg_temp.gone(5)', 'pg_temp.go(5, 1, 20)'), 'waited | gone | 42501', 'a check-in while the account is being deleted: too late');
select is(pg_temp.race('pg_temp.go(6, 7, 21)', 'pg_temp.gone(6)'), 'waited | 21 at 7 on | gone', 'and one just before it');
select is((select concat_ws(' ', k.user_id::text, k.share::text, k.left_at is not null) from private.check_ins k where k.cafe_id = pg_temp.uid(207)), 't',
  'stays as a number of the café, without a name, and over');

select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;
select * from finish();
rollback;
