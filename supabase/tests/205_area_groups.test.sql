-- Which group a neighbourhood belongs to: by its name, and as the team corrects it (20270121100000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
  return coalesce(r, '');
end $$;

select is(private.area_group_name(a), g, format('%s is %s', a, g)) from (values
  ('Gulberg', 'Gulberg'), ('Gulberg II', 'Gulberg'), ('Gulberg III', 'Gulberg'), ('Gulberg 3', 'Gulberg'), ('Gulberg-III', 'Gulberg'), ('Gulberg V', 'Gulberg'),
  ('DHA Phase 5', 'DHA'), ('DHA Phase 11', 'DHA'), ('DHA phase VI', 'DHA'), ('DHA Phase 5, Block C', 'DHA'), ('Phase 6, DHA', 'DHA'), ('DHA Ph 5', 'DHA'),
  ('Johar Town Block G1', 'Johar Town'), ('Johar Town G1 Block', 'Johar Town'), ('Model Town C Block', 'Model Town'), ('Model Town Block C', 'Model Town'),
  ('Bahria Town Sector C', 'Bahria Town'), ('Askari 10', 'Askari'), ('Canal View III', 'Canal View'),
  ('Model Town', 'Model Town'), ('Garden Town', 'Garden Town'), ('Cantt', 'Cantt'), ('Mall Road', 'Mall Road'), ('Model Town Extension', 'Model Town Extension'),
  ('Main Block Road', 'Main Block Road'), ('Phase 5', 'Phase 5'), ('Block C', 'Block C'), ('III', 'III')) v(a, g);
select is(private.area_group(null), null, 'nowhere is in no group');

-- 1 is on the team, 2 is a customer.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300205000' || n from generate_series(1, 2) n;
insert into public.admins (user_id) values (pg_temp.uid(1));
insert into public.cafes (id, name, location, area, city, status)
select pg_temp.uid(100 + n), 'Group Café ' || n, extensions.st_point(31, 31, 4326)::extensions.geography, a, 'Groupville', s::public.cafe_status
  from (values (1, 'North III', 'live'), (2, 'North III', 'live'), (3, 'Cavalry Ground', 'live'), (4, 'North II', 'draft')) v(n, a, s);

create function pg_temp.groups() returns text language sql as $$
  select string_agg(format('%s: %s %s%s', g ->> 'group', g ->> 'area', g ->> 'cafes', case when (g ->> 'corrected')::boolean then ' corrected' else '' end), ', ' order by n)
    from jsonb_array_elements(pg_temp.act(1, $q$select public.team_area_groups('Groupville')$q$)::jsonb) with ordinality t(g, n)
$$;
select is(pg_temp.groups(), 'Cavalry Ground: Cavalry Ground 1, North: North II 1, North: North III 2', 'the team sees every neighbourhood with its group');
select is(pg_temp.act(1, $$select public.team_set_area_group('Cavalry Ground', '  Cantt ', 'Groupville')$$), '', 'and corrects one');
select is(pg_temp.groups(), 'Cantt: Cavalry Ground 1 corrected, North: North II 1, North: North III 2', 'which holds at once');
select is(private.area_group('Cavalry Ground', 'Groupville'), 'Cantt', 'for whoever asks the one function');
select is(private.area_group('Cavalry Ground'), 'Cavalry Ground', 'in that city only');
select is(pg_temp.act(1, $$select public.team_set_area_group('Cavalry Ground', 'South', 'Groupville')$$), '', 'the team changes its mind');
select is(private.area_group('Cavalry Ground', 'Groupville'), 'South', 'and the last word counts');
select is(pg_temp.act(1, $$select public.team_set_area_group('Cavalry Ground', ' ', 'Groupville')$$), '', 'an empty group');
select is(private.area_group('Cavalry Ground', 'Groupville'), 'Cavalry Ground', 'is its name again');
select is(pg_temp.act(1, $$select public.team_set_area_group('Nowhere', 'North', 'Groupville')$$), 'P0002 area', 'a neighbourhood without cafés');
select is(pg_temp.act(1, format('select public.team_set_area_group(''North II'', %L, ''Groupville'')', repeat('n', 61))), '22023 group', 'too long');
select is(pg_temp.act(2, q), '42501', 'only the team: ' || q) from unnest(array['select public.team_area_groups()', 'select public.team_set_area_group(''North II'', ''North'', ''Groupville'')']) q;
select is((select string_agg(f, ', ') from unnest(array['public.team_area_groups(text)', 'public.team_set_area_group(text, text, text)', 'private.area_group(text, text)', 'private.area_group_name(text)']) f
  where has_function_privilege('anon', f, 'execute')), null, 'signed out nobody asks');
select ok(not has_table_privilege('authenticated', 'private.area_groups', 'select, insert, update, delete'), 'and the table is the server''s');

select * from finish();
rollback;
