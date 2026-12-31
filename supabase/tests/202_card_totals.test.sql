-- What the team and a café read about who asked for a punch card, and the team's list of cafés (20270120100000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;
create function pg_temp.asks(p_args text default '') returns jsonb language sql as $$
  select pg_temp.act(9, 'select public.team_card_asks(' || p_args || ')')::jsonb
$$;
-- The team's list: "total: names".
create function pg_temp.cafes(p_args text) returns text language sql as $$
  select (j ->> 'total') || ': ' || coalesce((select string_agg(x.c ->> 'name', ', ' order by x.n)
                                               from jsonb_array_elements(j -> 'cafes') with ordinality x(c, n)), '')
    from (select pg_temp.act(9, 'select public.team_cafes(' || p_args || ')')::jsonb as j) q
$$;

-- 1 to 4 are customers, 5 owns café 204, 9 is on the team.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300202000' || n from generate_series(1, 9) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Oakline', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, short_name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), case n when 4 then pg_temp.uid(100) end, name, short,
       extensions.st_point(30, 30, 4326)::extensions.geography, 'Total Area', 'Totalville', status::public.cafe_status, n = 4
  from (values (1, 'Zyx Café Juniper', 'Jay', 'live'), (2, 'Zyx Fernhouse', null, 'live'), (3, 'Zyx Fern Corner', null, 'draft'),
               (4, 'Zyx Oakline', null, 'live')) v(n, name, short, status);
insert into public.cafe_staff (cafe_id, user_id, display_name, role) values
  (pg_temp.uid(204), pg_temp.uid(5), 'Omar', 'owner'), (pg_temp.uid(204), null, 'Hina', 'barista');
insert into public.cafe_staff (cafe_id, user_id, display_name, role, removed_at) values (pg_temp.uid(204), null, 'Sana', 'barista', now());

do $$ begin
  perform pg_temp.act(n, format('select public.ask_for_card(%L)', pg_temp.uid(c)))
     from (values (1, 201), (2, 201), (3, 201), (1, 202), (4, 202)) v(n, c);
end $$;
-- Asked in earlier months, by people whose accounts are gone; and before café 204 got its card.
insert into private.card_ask_months (cafe_id, month, asks) values
  (pg_temp.uid(202), '2026-10-01', 2), (pg_temp.uid(202), '2026-11-01', 4), (pg_temp.uid(204), '2026-10-01', 7);

-- Only the team ------------------------------------------------------------------------------------------
select is(pg_temp.act(n, 'select public.team_card_asks()'), '42501', 'person ' || n || ' reads no totals') from unnest(array[0, 1, 5]) n;
select is(pg_temp.act(n, 'select public.team_cafes()'), '42501', 'person ' || n || ' reads no list') from unnest(array[0, 1, 5]) n;

-- Who asked, as numbers ------------------------------------------------------------------------------------
select is((select string_agg(format('%s %s %s', x.c ->> 'name', x.c ->> 'asked', x.c ->> 'waiting'), ', ' order by x.n)
             from jsonb_array_elements(pg_temp.asks() -> 'cafes') with ordinality x(c, n) where x.c ->> 'city' = 'Totalville'),
  'Zyx Fernhouse 8 2, Zyx Oakline 7 0, Zyx Café Juniper 3 3', 'the most asked first: all who asked, and who would be told');
select is((select x.c -> 'months' from jsonb_array_elements(pg_temp.asks() -> 'cafes') x(c) where x.c ->> 'name' = 'Zyx Fernhouse'),
  jsonb_build_array(jsonb_build_object('month', to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM'), 'asked', 2),
    '{"month": "2026-11", "asked": 4}'::jsonb, '{"month": "2026-10", "asked": 2}'::jsonb), 'per month, the newest first');
select is(pg_temp.asks()::text ~ '20200000-0000-4000-8000-00000000000[1-9]', false, 'and never who');

create temporary table chosen as select pg_temp.asks(format('array[%L, %L, %L]::uuid[]', pg_temp.uid(201), pg_temp.uid(202), pg_temp.uid(203))) as j;
select is((select format('%s %s', j ->> 'total', j ->> 'people') from chosen), '3 4', 'for chosen cafés: somebody who asked at two of them is one person');
select is((select format('%s %s %s', x ->> 'asked', x ->> 'waiting', x -> 'months') from chosen, jsonb_array_elements(j -> 'cafes') x
            where x ->> 'name' = 'Zyx Fern Corner'), '0 0 []', 'one nobody asked for is there too');
select is((select string_agg(x ->> 'name', ', ') from jsonb_array_elements(pg_temp.asks(format('array[%L, %L]::uuid[], 1, 1', pg_temp.uid(201), pg_temp.uid(202))) -> 'cafes') x),
  'Zyx Café Juniper', 'in pages');

-- The list of cafés ------------------------------------------------------------------------------------------
select is(pg_temp.cafes($$'zyx'$$), '4: Zyx Café Juniper, Zyx Fern Corner, Zyx Fernhouse, Zyx Oakline', 'by name, drafts too');
select is(pg_temp.cafes($$'zyx', true$$), '1: Zyx Oakline', 'with a card');
select is(pg_temp.cafes($$'zyx', false$$), '3: Zyx Café Juniper, Zyx Fern Corner, Zyx Fernhouse', 'without one');
select is(pg_temp.cafes($$'cafe jun'$$), '1: Zyx Café Juniper', 'accents do not matter, and the start of a word is enough');
select is(pg_temp.cafes($$'jay'$$), '1: Zyx Café Juniper', 'the short name counts');
select is(pg_temp.cafes($$'zyx', null, 2, 2$$), '4: Zyx Fernhouse, Zyx Oakline', 'the second page');
select is(pg_temp.cafes($$'zyx', null, 4, 2$$), '4: ', 'past the end');
select is(pg_temp.cafes($$'zyx%'$$), pg_temp.cafes($$'zyx'$$), 'signs are no wildcards');
select is(pg_temp.act(9, 'select public.team_cafes() ->> ''total''')::bigint, (select count(*) from public.cafes), 'without a search it has every café');
select is((select string_agg(format('%s %s %s %s %s %s', x ->> 'name', coalesce(x ->> 'brand', 'none'), x ->> 'status', x ->> 'staff', x ->> 'has_owner', x ->> 'asked'), ', '
             order by x ->> 'name') from jsonb_array_elements(pg_temp.act(9, 'select public.team_cafes(''zyx'')')::jsonb -> 'cafes') x
            where x ->> 'name' in ('Zyx Fernhouse', 'Zyx Oakline')),
  'Zyx Fernhouse none live 0 false 8, Zyx Oakline Oakline live 2 true 7', 'brand, status, who works there now, and how many asked');

-- The café itself ---------------------------------------------------------------------------------------------
select is(pg_temp.act(5, format('select public.owner_cafe(%L) ->> ''asked_for_card''', pg_temp.uid(204))), '7', 'an owner sees the number');
select is(pg_temp.act(5, format('select public.owner_cafe(%L) -> ''punch_card'' ->> ''slots''', pg_temp.uid(204))), '6', 'beside what was there before');

select * from finish();
rollback;
