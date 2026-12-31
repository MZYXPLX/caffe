-- Two phones at once: following while joining, and two organisers saving the photos. As in 114_share_locks.test.sql:
-- two more sessions, the first holds its transaction open until the second has been seen to wait. What they write is
-- really written, so it is cleared away at the start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1760000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b1760000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
  create function pg_temp.follow(n integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.follow_community(%L) ->> ''kind''', pg_temp.uid(100)))
  $$;
  create function pg_temp.join_it(n integer) returns text language sql as $$
    select pg_temp.act(n, format('insert into public.community_members (community_id, user_id) values (%L, %L) returning ''joined''', pg_temp.uid(100), pg_temp.uid(n)))
  $$;
  create function pg_temp.save(n integer, k integer) returns text language sql as $$
    select pg_temp.act(n, format('select ''saved '' || jsonb_array_length(public.save_community_page(%L, p_photos => array[%L], p_had => ''{}'') -> ''photos'')',
      pg_temp.uid(100), pg_temp.uid(100) || '/' || k || '.jpg'))
  $$;
$do$) from unnest(array['a', 'b']) c;

create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.communities where id = pg_temp.uid(100);
    delete from private.files_to_erase where bucket_id = 'community-pictures' and path like pg_temp.uid(100) || '/%';
    delete from auth.users where id::text like 'b1760000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '923001760' || lpad(n::text, 3, '0') from generate_series(1, 4) n;
  insert into public.communities (id, name, slug, kind, tag, area, often)
  values (pg_temp.uid(100), 'Turn Takers', 'turn-takers-176', 'Book circle', 'Books', 'Test Area', 'Weekly');
  insert into public.community_roles (community_id, user_id, role, display_name) values
    (pg_temp.uid(100), pg_temp.uid(3), 'organiser', 'Three'), (pg_temp.uid(100), pg_temp.uid(4), 'co-host', 'Four');
  insert into private.community_pictures (path, community_id, kind, added_by, stored_at)
  select pg_temp.uid(100) || '/' || k || '.jpg', pg_temp.uid(100), 'photo', pg_temp.uid(3), now() from generate_series(1, 2) k;
  commit;
$do$);

-- "waited" when the second could not go on before the first was done, then what each of them got.
create function pg_temp.race(first text, second text) returns text language plpgsql as $$
declare
  v_first text;
  v_second text;
  v_pid integer;
  v_waits boolean := false;
begin
  select r into v_pid from dblink('b', 'select pg_backend_pid()') x(r integer);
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
  select r from dblink('a', format('select (select count(*) from public.community_members m where m.user_id = %1$L) || '' '' || (select count(*) from public.community_followers f where f.user_id = %1$L)', pg_temp.uid(n))) x(r text)
$$;

select is(pg_temp.race('pg_temp.follow(1)', 'pg_temp.join_it(1)'), 'waited | follower | joined', 'joining while the same person follows');
select is(pg_temp.stands(1), '1 0', 'a member, and not a follower too');
select is(pg_temp.race('pg_temp.join_it(2)', 'pg_temp.follow(2)'), 'waited | joined | member', 'following while the same person joins');
select is(pg_temp.stands(2), '1 0', 'the same');
select is(pg_temp.race('pg_temp.save(3, 1)', 'pg_temp.save(4, 2)'), 'waited | saved 1 | CF210 changed', 'two organisers save their photos at once: the second is told');

select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;
select * from finish();
rollback;
