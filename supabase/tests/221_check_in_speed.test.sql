-- The two calls that are asked often, with 10,000 check-ins, 20,000 friendships and a person with 200 friends, 40 of them
-- at a café: along the indexes, never through a whole table (20270123100000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('22100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
insert into auth.users (id, phone) select pg_temp.uid(n), '9230221' || lpad(n::text, 5, '0') from generate_series(1, 1000) n;
insert into public.cafes (id, name, location, area, city, status, has_card)
select pg_temp.uid(2000 + n), 'Speed Café ' || n, extensions.st_point(31, 31, 4326)::extensions.geography, 'Speed Area', 'Speedville', 'live', false
  from generate_series(1, 50) n;
-- A thousand people with ten check-ins each in 30 days. The last one of every fifth is on now, and shown.
insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, share, counted)
select pg_temp.uid(p), gen_random_uuid(), pg_temp.uid(2001 + (p * 7 + k) % 50), t.at, t.at + interval '2 hours',
       case when k > 0 then t.at + interval '1 hour' end, true, true
  from generate_series(1, 1000) p cross join generate_series(0, 9) k
 cross join lateral (select now() - make_interval(days => 3 * k + case when p % 5 = 0 then 0 else 1 end, mins => 5) as at) t;
insert into private.friends (person_a, person_b) select pg_temp.uid(1), pg_temp.uid(n) from generate_series(2, 201) n;
insert into private.friends (person_a, person_b) select pg_temp.uid(n), pg_temp.uid(n + k) from generate_series(2, 980) n, generate_series(1, 20) k;
analyze private.check_ins;
analyze private.friends;

create function pg_temp.reads() returns bigint language sql as $$
  select coalesce(sum(s.seq_scan), 0)::bigint from pg_stat_xact_all_tables s
   where s.schemaname = 'private' and s.relname in ('check_ins', 'friends')
$$;
-- What a call answers, how long the quickest of five took, and how often a table was read from end to end.
create function pg_temp.timed(q text, out answer jsonb, out ms numeric, out whole_reads bigint) language plpgsql as $$
declare
  t timestamptz;
  v_before constant bigint := pg_temp.reads();
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  for i in 1..5 loop
    t := clock_timestamp();
    execute q into answer;
    ms := least(ms, extract(epoch from clock_timestamp() - t) * 1000);
  end loop;
  whole_reads := pg_temp.reads() - v_before;
end $$;

create temporary table took as
  select 'friends_at_cafes' as call, * from pg_temp.timed('select public.friends_at_cafes()')
  union all select 'check_in', * from pg_temp.timed(
    'select public.check_in((select c.id from public.cafes c where c.city = ''Speedville'' order by random() limit 1), gen_random_uuid())')
  union all select 'my_check_in', * from pg_temp.timed('select public.my_check_in()')
  union all select 'explore_cafes', * from pg_temp.timed('select to_jsonb(count(*)) from public.explore_cafes(''Speedville'')');

select cmp_ok((select count(*) from private.check_ins), '>', 10000::bigint, 'ten thousand check-ins, and those just made');
select is(jsonb_array_length((select t.answer -> 'friends' from took t where t.call = 'friends_at_cafes')), 40, 'forty of two hundred friends are somewhere');
select is(t.whole_reads, 0::bigint, t.call || ' reads no table from end to end') from took t where t.call <> 'explore_cafes';
select cmp_ok(t.ms, '<', 200::numeric, t.call || ' is quick') from took t where t.call <> 'explore_cafes';

-- The plan of the statement inside friends_at_cafes itself.
create function pg_temp.plan() returns text language plpgsql as $$
declare
  r record;
  v_plan text := '';
begin
  for r in execute 'explain (analyze, buffers, summary) ' || (
    select replace(regexp_replace(regexp_replace(p.prosrc, '^.*return \(\s*', ''), '\);\s*end;\s*$', ''), 'v_user', quote_literal(pg_temp.uid(1)) || '::uuid')
      from pg_proc p where p.oid = 'public.friends_at_cafes()'::regprocedure)
  loop
    v_plan := v_plan || r."QUERY PLAN" || E'\n';
  end loop;
  return v_plan;
end $$;
create temporary table planned as select pg_temp.plan() as plan;
select matches((select plan from planned), 'check_ins_now_key', 'each friend is looked up along the index');
select doesnt_match((select plan from planned), 'Seq Scan on (check_ins|friends)', 'and nothing is read whole');

-- For the pull request only.
do $$
declare
  l text;
begin
  for l in select t.call || ' ' || round(t.ms, 2) || ' ms, whole reads ' || t.whole_reads from took t loop
    raise warning 'PLAN %', l;
  end loop;
  for l in select regexp_split_to_table(plan, E'\n') from planned loop
    raise warning 'PLAN %', l;
  end loop;
end $$;

select * from finish();
rollback;
