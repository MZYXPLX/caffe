-- C2: the look and the opening date of the sample cafés. The refusals; the spread of buildings and
-- paints; that no café opened after its first visit; that a loaded world can be dressed later, twice,
-- with nothing else changing. Every name here is invented.
-- One snapshot for the whole test, as in test 24: the scheduled jobs run in this database too.
begin isolation level repeatable read;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- As in test 20.
create function pg_temp.snap() returns table (tbl text, line jsonb) language plpgsql as $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('public', 'private') or (n.nspname, c.relname) = ('auth', 'users'))
  loop
    return query execute format('select %L::text, to_jsonb(x) from %I.%I x', t.nspname || '.' || t.relname, t.nspname, t.relname);
  end loop;
end $$;

-- 26 cafés: the nine of test 22, and 17 more in two areas, so that one area has more than eight.
create function pg_temp.load() returns jsonb language sql as $$
  select private.sample_load(
    (select jsonb_agg(jsonb_build_object('osm_type', 'node', 'osm_id', i, 'name', name, 'lat', 31.40 + i * 0.005, 'lon', 74.25 + i * 0.005,
        'area', area, 'brand', brand, 'opening_hours', hours) order by i)
       from (select * from (values (1, 'Grove Coffee', 'Gulberg', null, null), (2, 'Oakline', 'DHA', 'Oakline', 'Mo-Su 08:00-00:00'),
               (3, 'Oakline Model Town', 'Model Town', 'Oakline', null), (4, 'Juniper', 'Gulberg', null, 'Mo-Su 16:00-02:00'),
               (5, 'Maple''s Corner', 'Johar Town', null, 'Mo-Fr 08:00-22:00; Sa-Su 10:00-23:00'), (6, 'Lantern', 'Anarkali', null, null),
               (7, 'Copper Kettle', 'Gulberg', null, null), (8, 'Fig and Fennel', 'DHA', null, 'Mo-Su 09:00-23:00'),
               (9, 'Paper Boat', 'Johar Town', null, null)) a(i, name, area, brand, hours)
             union all
             select n, 'Test Room ' || n, case when n <= 19 then 'Gulberg' else 'DHA' end, null, null from generate_series(10, 26) n) t),
    '[{"name": "Dog Ear Readers", "kind": "book club"}, {"name": "Slow Mile Crew", "kind": "run club"},
      {"name": "Table Eight", "kind": "social meetup"}, {"name": "Second Draft", "kind": "writing group"},
      {"name": "Rook and Pawn", "kind": "board games"}]', 1)
$$;
create temp view mine as
  select c.*, (select min(v.created_at) from public.visits v where v.cafe_id = c.id) as first_visit
    from public.cafes c join private.sample_rows s on s.kind = 'cafe' and s.id = c.id;

insert into auth.users (id, phone) values ('95000000-0000-4000-8000-000000000001', '923000000501');

-- Refusals ---------------------------------------------------------------------
select throws_ok('select private.sample_dress_cafes()', '42501', 'this database is not marked as a test database', 'refuses without the mark');
insert into private.test_database default values;
select throws_ok('select private.sample_dress_cafes()', '55000', 'the sample world is not loaded', 'refuses before the world is loaded');
select is_empty($$
  select r.role from (values ('anon'), ('authenticated')) r(role)
   where has_function_privilege(r.role, 'private.sample_dress_cafes(integer)', 'execute')
$$, 'no app role can call it');

select private.refresh_cafe_scores();
create temp table before as select * from pg_temp.snap();
select is(pg_temp.load() -> 'cafe', '26', '26 cafés');
select throws_ok('select private.sample_dress_cafes(null)', '22023', 'give a seed number', 'refuses without a seed number');
select is_empty($$ select * from before where tbl <> 'public.cafe_scores' except select * from pg_temp.snap() $$, 'every row from before the load is unchanged, the seeded cafés included');

-- The look. Taken in turn, 26 cafés give each of 8 buildings 3 or 4 times and each of 6 paints 4 or 5.
select results_eq($$ select count(*), min(n), max(n) from (select count(*) as n from mine group by building) t $$,
  'values (8::bigint, 3::bigint, 4::bigint)', 'a fresh load is dressed: all eight buildings, 3 or 4 cafés each');
select results_eq($$ select count(*), min(n), max(n) from (select count(*) as n from mine group by paint) t $$,
  'values (6::bigint, 4::bigint, 5::bigint)', 'all six paints, 4 or 5 cafés each');
select is_empty($$ select area from mine group by area
  having count(distinct building) <> least(count(*), 8) or count(distinct paint) <> least(count(*), 6) $$,
  'in an area no building comes back before all eight are used, and no paint before all six');
select ok((select max(n) > 8 from (select count(*) as n from mine group by area) t), 'one area is large enough to need them all');
select is_empty('select id from mine where look_changed_at is not null', 'the look counts as first added');

-- The opening date.
select is_empty('select id from mine where live_at is null or live_at >= first_visit', 'every café opened before its first visit');
select ok((select count(first_visit) > 15 from mine), 'and most have visits');
select is((select count(*) from mine where live_at > now() - interval '30 days'), 3::bigint, 'one in eight is new: 3 of 26');
select is_empty($$ select id from mine where live_at not between now() - interval '29 days' and now() - interval '2 days'
  and live_at not between now() - interval '426 days' and now() - interval '60 days' $$, 'the rest opened 2 to 14 months ago');

-- Names, and what is left alone.
select results_eq('select name, short_name from mine where short_name is not null', $$ values ('Oakline Model Town', 'Oakline') $$,
  'only a name that begins with its brand gets a short form');
select is_empty('select id from mine where description is not null or phone is not null', 'no description and no phone number is made up');

-- What the app reads.
select is_empty($$
  select m.id from mine m left join public.explore_cafes('Lahore') e on e.id = m.id
   where (e.building, e.paint, e.short_name, e.is_new) is distinct from
         (m.building, m.paint, coalesce(m.short_name, m.name), m.live_at > now() - interval '30 days')
$$, 'explore_cafes gives the look, the short name and new');
select is_empty($$
  select m.id from mine m cross join lateral (select public.cafe_page(m.id) -> 'cafe' as page) p
   where (p.page ->> 'building', p.page ->> 'paint') is distinct from (m.building::text, m.paint::text)
$$, 'and so does cafe_page');

-- A world that was loaded before this function existed, with a test account's history --------------
create temp table dressed as select * from pg_temp.snap();
update public.cafes c set building = 'cornerShop', paint = 'brick', live_at = c.created_at, short_name = null where c.id in (select id from mine);
update public.cafes c set look_changed_at = null where c.id in (select id from mine);
select ok(private.sample_adopt('+923000000501') is not null, 'a test account gets a history');
create temp table plain as select * from pg_temp.snap();

select is(private.sample_dress_cafes() - 'changed', '{"cafes": 26, "new": 3, "short_names": 1}', 'a loaded world can be dressed later');
create temp table later as select * from pg_temp.snap();
select is_empty($$ select * from plain where tbl <> 'public.cafes' except all select * from later $$, 'no row outside the cafés changes, the history included');
select is_empty($$ select * from later except all select * from plain where tbl <> 'public.cafes' except all select * from dressed where tbl = 'public.cafes' $$,
  'and the cafés come out as a fresh load gives them');
select is(private.sample_dress_cafes(), '{"cafes": 26, "changed": 0, "new": 3, "short_names": 1}', 'a second call has nothing to change');
select is_empty('(select * from later except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from later)',
  'and changes nothing');

-- Another seed --------------------------------------------------------------------
create temp table first_look as select id, building, paint from mine;
select ok((private.sample_dress_cafes(2) ->> 'changed')::integer > 0, 'another seed number changes cafés');
select ok((select count(*) >= 13 from mine m join first_look f using (id) where (m.building, m.paint) <> (f.building, f.paint)),
  'at least half of them look different');
select is_empty('select id from mine where live_at >= first_visit or look_changed_at is not null', 'by the same rules');

-- Unload ---------------------------------------------------------------------------
select is(private.sample_unload(), '{"kept": {}}', 'unload keeps nothing');
select is_empty('(select * from before except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from before)',
  'and leaves every table as before');
select throws_ok('select private.sample_dress_cafes()', '55000', 'the sample world is not loaded', 'after it there is nothing to dress');

select * from finish();
rollback;
