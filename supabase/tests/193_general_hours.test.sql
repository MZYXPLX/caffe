-- The hours of cafés whose hours we do not know: one row for all of them, which the team changes (20270119110000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('19300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
  return r;
end $$;
create function pg_temp.week(p_day text) returns jsonb language sql immutable as $$
  select jsonb_object_agg(d, p_day::jsonb) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d
$$;

-- 1 is on the team, 2 is a customer. Café 1 has a card and no hours, 2 its own hours, 3 none at all, 4 seven empty days.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300193000' || n from generate_series(1, 2) n;
insert into public.admins (user_id) values (pg_temp.uid(1));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Hour Brand', 6, 'One free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, hours)
select pg_temp.uid(200 + n), case when n = 1 then pg_temp.uid(100) end, 'Hour Café ' || n,
       extensions.st_point(31, 31, 4326)::extensions.geography, 'Hour Area', 'Hourville', 'live', n = 1, h::jsonb
  from (values (1, '{}'), (2, '{"mon": [["08:00", "17:00"]], "tue": []}'), (3, '{}'),
               (4, '{"mon": [], "tue": [], "wed": [], "thu": [], "fri": [], "sat": [], "sun": []}')) v(n, h);

create function pg_temp.shown() returns text language sql as $$
  select string_agg(format('%s %s', e.hours_confirmed, case when e.hours = (select g.hours from private.general_hours g) then 'general' else 'own' end), ', ' order by e.name)
    from public.explore_cafes('Hourville') e
$$;
select is((select hours from private.general_hours), pg_temp.week('[["12:00", "00:00"]]'), '12 pm to 12 am every day to begin with');
select is(pg_temp.shown(), 'f general, t own, f general, f general', 'general where we know nothing, and said so');
select is((select hours from public.explore_cafes('Hourville') where name = 'Hour Café 2'), '{"mon": [["08:00", "17:00"]], "tue": []}'::jsonb, 'a café''s own hours as they are');
select is(pg_temp.act(0, $$select (public.cafe_page(pg_temp.uid(203)) -> 'cafe') ->> 'hours_confirmed'$$), 'false', 'the café page says it too');

-- Changed in one place.
select is(coalesce(pg_temp.act(1, format('select public.team_set_general_hours(%L)', pg_temp.week('[["18:00", "03:00"]]'))), ''), '', 'the team changes them for Ramadan');
select is(pg_temp.act(1, 'select public.team_general_hours() -> ''hours'' ->> ''fri'''), '[["18:00", "03:00"]]', 'and reads them back');
select is(pg_temp.shown(), 'f general, t own, f general, f general', 'every such café follows at once');
select is(pg_temp.act(1, format('select public.team_set_general_hours(%L)', h)), '22023 hours', 'refused: ' || coalesce(h, 'nothing'))
  from unnest(array[null, '{}', '[]', '{"mon": [["12:00", "00:00"]]}', pg_temp.week('"12 to 12"')::text, pg_temp.week('[["12:00"]]')::text,
    pg_temp.week('[["12:00", "24:00"]]')::text, pg_temp.week('[["9:00", "17:00"]]')::text,
    ((pg_temp.week('[]') - 'mon') || '{"someday": []}')::text]) h;
select is(private.week_ok(pg_temp.week('[["09:00", "12:00"], ["15:00", "23:30"]]') || '{"sun": []}'), true, 'two sittings and a day off are fine');
select is(pg_temp.act(2, format('select public.team_set_general_hours(%L)', pg_temp.week('[]'))), '42501', 'a customer cannot');
select is(pg_temp.act(2, 'select public.team_general_hours()'), '42501', 'nor read them there');
select ok(not has_function_privilege('anon', 'public.team_set_general_hours(jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.team_general_hours()', 'execute')
  and not has_table_privilege('authenticated', 'private.general_hours', 'select, insert, update, delete'), 'signed out nobody asks');

-- Events ask the café's own hours, as before: unknown ones stand in nobody's way.
select lives_ok($$select private.check_event_time(pg_temp.uid(201), date_trunc('day', now()) + interval '2 days', date_trunc('day', now()) + interval '2 days 2 hours')$$,
  'an event at a café whose hours we do not know, at 5 in the morning');

select * from finish();
rollback;
