-- "Can't find your café? Tell us", and the team's list of what people named (20270121130000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20800000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.tell(n integer, p_name text, p_area text default null) returns text language sql as $$
  select pg_temp.act(n, format('select public.tell_missing_cafe(%L, %L)', p_name, p_area))
$$;
create function pg_temp.team() returns jsonb language sql as $$ select pg_temp.act(1, 'select public.team_missing_cafes()')::jsonb $$;
create function pg_temp.answer(p_key text, p_answer text, p_cafe uuid default null) returns text language sql as $$
  select pg_temp.act(1, format('select public.team_answer_missing_cafe(%L, %L, %L)', p_key, p_answer, p_cafe))
$$;
-- "Quietfern 2: Gulberg 2" for each name on the list, in its order.
create function pg_temp.open() returns text language sql as $$
  select string_agg((o ->> 'name') || ' ' || (o ->> 'people') || coalesce(': ' || (select string_agg((a ->> 'area') || ' ' || (a ->> 'people'), ' ' order by m)
           from jsonb_array_elements(o -> 'areas') with ordinality s(a, m)), ''), ', ' order by n)
    from jsonb_array_elements(pg_temp.team() -> 'open') with ordinality t(o, n)
$$;

-- 1 is on the team, 2 to 6 are customers whom nobody has verified.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300208000' || n from generate_series(1, 6) n;
insert into public.admins (user_id) values (pg_temp.uid(1));

-- One name, however it is written ---------------------------------------------------------------------------
select is(pg_temp.tell(2, 'Quietfern', 'Gulberg') || pg_temp.tell(3, '  Quiet   Fern ', 'gulberg') || pg_temp.tell(4, 'quietfern ') || pg_temp.tell(6, 'Quietfern', 'Gulberg') || pg_temp.tell(4, 'Juniper', 'Model Town'), '', 'people name a café');
select is(pg_temp.open(), 'Quietfern 4: Gulberg 3, Juniper 1: Model Town 1', 'the most asked first, with where');
select is(pg_temp.tell(4, 'QUIET-FERN', 'DHA') || pg_temp.open(), 'Quietfern 4: Gulberg 3 DHA 1, Juniper 1: Model Town 1', 'the same person again counts once, and may add where');
select is((select string_agg(name || ' ' || coalesce(area, '-'), ', ' order by name) from private.missing_cafe_asks where user_id = pg_temp.uid(3)), 'Quiet Fern gulberg', 'spaces are tidied');
select is(pg_temp.act(3, $$select string_agg(concat_ws(' ', x ->> 'name', x ->> 'area', (x ->> 'at')::timestamptz = now()), ', ') from jsonb_array_elements(public.my_data() -> 'missing_cafes') x$$),
  'Quiet Fern gulberg t', 'a person''s own copy of their data has what they named, where and when, and nobody else''s');
select is(pg_temp.act(1, $$select public.my_data() -> 'missing_cafes'$$), '[]', 'or an empty list');
select is(private.cafe_key('Café Ünder'), 'cafeunder', 'accents do not make another name');
select ok(private.cafe_key('چائے خانہ') <> '' and private.cafe_key('چائے خانہ') = private.cafe_key('چائےخانہ'), 'nor does another alphabet stand in the way');
select is(pg_temp.team() -> 'open' -> 0 ->> 'key', 'quietfern', 'the team answers by this');
select ok(pg_temp.team()::text !~ '20800000|92300208', 'nobody is named, by number or otherwise');

-- What is refused ----------------------------------------------------------------------------------------
insert into private.blocked_words (word) values ('rudeword208');
select is(pg_temp.tell(2, n, a), e, format('%s, %s', left(coalesce(n, 'null'), 12), left(coalesce(a, 'null'), 12))) from (values
  ('', null, '22023 name'), ('   ', null, '22023 name'), (null, null, '22023 name'), ('?!', null, '22023 name'), (repeat('n', 81), null, '22023 name'),
  (repeat('n', 80), repeat('a', 60), ''), ('Grove Coffee', repeat('a', 61), '22023 area'), ('Rudeword208 Coffee', null, 'CF073 words'), ('Grove Coffee', 'rudeword208', 'CF073 words')) v(n, a, e);
delete from private.missing_cafe_asks where char_length(name) = 80;
select is(pg_temp.act(0, 'select public.tell_missing_cafe(''Grove Coffee'')'), '42501', 'signed out nobody can');
insert into private.chat_counts (user_id, what, n) values (pg_temp.uid(5), 'missing_cafes_day', 19);
select is(pg_temp.tell(5, 'Lantern') || ', ' || pg_temp.tell(5, 'Oakline'), ', CF122 day', 'twenty in a day');
select is(pg_temp.act(2, q), '42501', 'only the team: ' || q) from unnest(array['select public.team_missing_cafes()', 'select public.team_answer_missing_cafe(''quietfern'', ''added'')']) q;

-- The team's answers -------------------------------------------------------------------------------------
insert into public.cafes (id, name, location, area, city, status)
values (pg_temp.uid(100), 'Quiet Fern', extensions.st_point(31, 31, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'draft'),
       (pg_temp.uid(101), 'Quietfern Roof', extensions.st_point(31, 31, 4326)::extensions.geography, 'DHA Phase 5', 'Lahore', 'live');
select is((select string_agg((m ->> 'name') || ' ' || (m ->> 'area'), ', ' order by n) from jsonb_array_elements(pg_temp.team() -> 'open' -> 0 -> 'matches') with ordinality t(m, n)),
  'Quiet Fern Gulberg III, Quietfern Roof DHA Phase 5', 'cafés it may be, the same name first');
select is(pg_temp.answer('quietfern', 'added', pg_temp.uid(100)) || pg_temp.open(), 'Juniper 1: Model Town 1, Lantern 1', 'added: off the list');
select is((select concat_ws(' ', a ->> 'name', a ->> 'people', a ->> 'answer', a #>> '{cafe,name}') from jsonb_array_elements(pg_temp.team() -> 'answered') a), 'Quietfern 4 added Quiet Fern', 'and among the answered');
update private.missing_cafe_answers set answered_at = now() - interval '1 hour';
update private.missing_cafe_asks set asked_at = now() - interval '2 hours';
select is(pg_temp.open(), 'Juniper 1: Model Town 1, Lantern 1', 'an hour later still');
select is(pg_temp.tell(2, 'Quietfern') || pg_temp.open(), 'Juniper 1: Model Town 1, Lantern 1, Quietfern 1: Gulberg 1', 'somebody names it again: it is back, with who asked since');
select is(pg_temp.team() #>> '{open,2,added_before,cafe,name}', 'Quiet Fern', 'and says what was added');
select is(pg_temp.team() -> 'answered', '[]'::jsonb, 'in one list at a time');
select is(pg_temp.answer('juniper', 'not_a_cafe') || pg_temp.open(), 'Lantern 1, Quietfern 1: Gulberg 1', 'not a café');
update private.missing_cafe_answers set answered_at = now() - interval '1 hour' where key = 'juniper';
select is(pg_temp.tell(3, 'Juniper') || pg_temp.open(), 'Lantern 1, Quietfern 1: Gulberg 1', 'stays off, whoever names it');
select is(pg_temp.answer('juniper', 'open') || pg_temp.open(), 'Juniper 2: Model Town 1, Lantern 1, Quietfern 1: Gulberg 1', 'until the team takes that back');
select is(pg_temp.answer('juniper', 'added') || pg_temp.open(), 'Lantern 1, Quietfern 1: Gulberg 1', 'added without saying which');
select is(pg_temp.answer(k, a, c), e, concat_ws(' ', k, a, c)) from (values
  ('quietfern', 'maybe', null::uuid, '22023 answer'), ('quietfern', null, null, '22023 answer'), ('quietfern', 'not_a_cafe', pg_temp.uid(100), '22023 answer'),
  ('nobody', 'added', null, 'P0002 name'), ('quietfern', 'added', pg_temp.uid(999), 'P0002 cafe')) v(k, a, c, e);
select pg_temp.answer('quietfern', 'added', pg_temp.uid(100));
delete from public.cafes where id = pg_temp.uid(100);
select is((select answer || ' ' || coalesce(cafe_id::text, 'no café') from private.missing_cafe_answers where key = 'quietfern'), 'added no café', 'a café that is gone is no longer pointed to');

-- A deleted account ----------------------------------------------------------------------------------------
select is(pg_temp.open(), 'Lantern 1', 'one name is left, by one person');
select private.archive_account(pg_temp.uid(5));
select is(coalesce(pg_temp.open(), 'none') || ' ' || (pg_temp.team() ->> 'open_total'), 'none 0', 'who takes it along');
select is((select count(*) from private.missing_cafe_asks where user_id = pg_temp.uid(5)), 0::bigint, 'nothing of theirs is left');

select ok(not has_table_privilege(r, t, 'select, insert, update, delete'), r || ' cannot touch ' || t)
  from unnest(array['anon', 'authenticated']) r, unnest(array['private.missing_cafe_asks', 'private.missing_cafe_answers']) t;
select ok(not has_function_privilege('anon', f, 'execute'), 'signed out nobody calls ' || f)
  from unnest(array['public.tell_missing_cafe(text, text)', 'public.team_missing_cafes()', 'public.team_answer_missing_cafe(text, text, uuid)']) f;

select * from finish();
rollback;
