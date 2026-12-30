-- Two at the same moment: two photos for the last place in a pile, and the nightly deletion of old check-ins beside a
-- check-in, the deletion of an account, and somebody who stays busy. As in test 217: two more sessions with dblink, and what
-- they write is really written, so it is cleared away at the start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select * from no_plan();

select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b2330000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b2330000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
  declare
    v_state text;
    v_detail text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      execute q;
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
      return btrim(v_state || ' ' || coalesce(v_detail, ''));
    end;
    return 'ok';
  end $$;
  create function pg_temp.add(n integer, k integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.add_page_photo(%L, %L)', pg_temp.uid(n) || '/' || pg_temp.uid(100 + k) || '.jpg', 'coffee'))
  $$;
  create function pg_temp.go(n integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.check_in(%L, %L)', pg_temp.uid(200), pg_temp.uid(1000 + n)))
  $$;
  create function pg_temp.gone(n integer) returns text language plpgsql as $$
  begin
    perform private.archive_account(pg_temp.uid(n));
    return 'gone';
  end $$;
  create function pg_temp.sweep() returns text language plpgsql as $$
  begin
    perform private.delete_old_check_ins();
    return 'swept';
  end $$;
$do$) from unnest(array['a', 'b']) c;

create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    do $in$ begin
      if to_regclass('storage.objects') is not null then
        perform set_config('storage.allow_delete_query', 'true', true);
        delete from storage.objects where name like 'b2330000%';
      end if;
    end $in$;
    delete from private.archived_accounts where user_id::text like 'b2330000%';
    delete from auth.users where id::text like 'b2330000%';
    delete from public.cafes where id::text like 'b2330000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92302330' || lpad(n::text, 4, '0') from generate_series(1, 5) n;
  insert into public.cafes (id, name, location, area, city, status, has_card)
  values (pg_temp.uid(200), 'Moment Café', extensions.st_point(32, 32, 4326)::extensions.geography, 'Moment Area', 'Momentville', 'live', false);
  do $in$ begin
    perform pg_temp.act(1, format('select public.accept_meeting_terms(%L, true)', private.meeting_terms_version()));
    if to_regclass('storage.objects') is not null then
      insert into storage.objects (bucket_id, name) select 'person-photos', pg_temp.uid(1) || '/' || pg_temp.uid(100 + k) || '.jpg' from generate_series(1, 4) k;
    end if;
  end $in$;
  insert into private.page_photos (user_id, path, position) select pg_temp.uid(1), pg_temp.uid(1) || '/' || pg_temp.uid(100 + k) || '.jpg', k from generate_series(1, 2) k;
  -- Forty days ago, and never left: the one from then is also the one that a check-in now ends.
  insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, counted)
  select pg_temp.uid(n), pg_temp.uid(300 + n), pg_temp.uid(200), now() - interval '40 days', now() - interval '40 days' + interval '2 hours', true from generate_series(2, 5) n;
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
-- Old check-ins, and what is kept of them.
create function pg_temp.old(n integer) returns text language sql as $$
  select (select count(*) from private.check_ins k where k.user_id = pg_temp.uid(n) and k.created_at < now() - interval '31 days')
         || ' old, ' || coalesce((select v.visits from private.kept_visits v where v.user_id = pg_temp.uid(n)), 0) || ' kept'
$$;

select is(pg_temp.race('pg_temp.add(1, 3)', 'pg_temp.add(1, 4)'), 'waited | ok | CF072 pile_full', 'two photos at once for the third place: one of them');
select is((select count(*) from private.page_photos p where p.user_id = pg_temp.uid(1)), 3::bigint, 'and three in the pile');

-- Somebody who stays busy: the others' go all the same, theirs the next night.
select dblink_exec('a', 'begin');
select is((select r from dblink('a', 'select pg_temp.go(2)') x(r text)), 'ok', 'somebody is checking in');
select is((select r from dblink('b', 'select pg_temp.sweep()') x(r text)), 'swept', 'the night does not stop at one person');
select dblink_exec('a', 'rollback');
select is(pg_temp.old(2) || '; ' || pg_temp.old(3), '1 old, 0 kept; 0 old, 1 kept', 'whose check-ins stay for a night, and only theirs');

select is(pg_temp.race('pg_temp.go(2)', 'pg_temp.sweep()'), 'waited | ok | swept', 'a check-in at that moment: both go well');
select is(pg_temp.old(2), '0 old, 1 kept', 'and the old one is gone');
select dblink_exec('a', $do$
  insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, counted)
  select pg_temp.uid(n), pg_temp.uid(310 + n), pg_temp.uid(200), now() - interval '41 days', now() - interval '41 days' + interval '2 hours', now() - interval '41 days', true from generate_series(4, 4) n
$do$);
select is(pg_temp.race('pg_temp.gone(4)', 'pg_temp.sweep()'), 'waited | gone | swept', 'an account that is being deleted: both go well');
select is((select count(*) from private.kept_visits v where v.user_id = pg_temp.uid(4)) + (select count(*) from private.kept_cafes c where c.user_id = pg_temp.uid(4)), 0::bigint, 'and nothing is kept of it');

select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;
select * from finish();
rollback;
