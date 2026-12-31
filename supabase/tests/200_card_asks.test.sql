-- "Ask for a punch card here" (20270120100000): once per person and café, and nobody reads who asked.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- What a query answers, or "code word" of the refusal. As person n in the app; 0 signed out.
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
create function pg_temp.ask(n integer, c integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.ask_for_card(%L)', pg_temp.uid(c)))
$$;
create function pg_temp.asked(c integer) returns integer language sql as $$ select private.card_asked(pg_temp.uid(c)) $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300200000' || n from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Grove Coffee', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), case n when 3 then pg_temp.uid(100) end, name,
       extensions.st_point(30, 30, 4326)::extensions.geography, 'Ask Area', 'Askville', status::public.cafe_status, n = 3
  from (values (1, 'Fernhouse', 'live'), (2, 'Juniper', 'live'), (3, 'Grove Coffee', 'live'), (4, 'Oakline', 'draft')) v(n, name, status);

-- Signed out -------------------------------------------------------------------------------------------
select is(pg_temp.ask(0, 201), '42501', 'nobody asks signed out');
select is(pg_temp.act(0, 'select public.my_card_asks()'), '42501', 'nor reads what they asked for');

-- Asking -----------------------------------------------------------------------------------------------
select is(pg_temp.act(1, 'select public.my_card_asks()'), '{}', 'nothing asked for yet');
select is(pg_temp.ask(1, 201), array[pg_temp.uid(201)]::text, 'the first tap');
select is(pg_temp.ask(1, 201), array[pg_temp.uid(201)]::text, 'the second gets the same answer');
select is(pg_temp.asked(201), 1, 'and counts once');
select is(pg_temp.ask(1, 202), array[pg_temp.uid(201), pg_temp.uid(202)]::text, 'another café');
select is(pg_temp.ask(2, 201), array[pg_temp.uid(201)]::text, 'another person, who sees their own only');
select is(pg_temp.act(1, 'select public.my_card_asks()'), array[pg_temp.uid(201), pg_temp.uid(202)]::text, 'the app keeps them as a set');
select is((select string_agg(format('%s %s %s', c.name, k.month = date_trunc('month', now() at time zone 'Asia/Karachi')::date, k.asks), ', ' order by c.name)
             from private.card_ask_months k join public.cafes c on c.id = k.cafe_id), 'Fernhouse t 2, Juniper t 1', 'counted in this month in Lahore');

select is(pg_temp.ask(1, 203), '55000 has_card', 'it has a card');
select is(pg_temp.ask(1, 204), 'P0002 not_found', 'people cannot see it yet');
select is(pg_temp.ask(1, 299), 'P0002 not_found', 'no such café');
select is(pg_temp.act(1, 'select public.ask_for_card(null)'), 'P0002 not_found', 'no café at all');
select is(pg_temp.asked(203) + pg_temp.asked(204), 0, 'and none of these counts');

update public.cafes set brand_id = pg_temp.uid(100), has_card = true where id = pg_temp.uid(202);
select is(pg_temp.ask(1, 202), array[pg_temp.uid(201), pg_temp.uid(202)]::text, 'whoever asked before gets the same answer once it has its card');
select is(pg_temp.ask(2, 202), '55000 has_card', 'and nobody else can ask any more');

select is(pg_temp.act(1, $$select string_agg(x ->> 'cafe', ', ' order by x ->> 'cafe') from jsonb_array_elements(public.my_data() -> 'card_requests') x$$),
  'Fernhouse, Juniper', 'they are in a person''s own copy of their data');

-- An account that goes ------------------------------------------------------------------------------------
do $$ begin perform private.archive_account(pg_temp.uid(2)); end $$;
select is((select count(*) from private.card_asks a where a.cafe_id = pg_temp.uid(201)), 1::bigint, 'their own row goes with them');
select is(pg_temp.asked(201), 2, 'the number stays');
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(2))), '[]'::jsonb, 'an account that comes back');
select is(pg_temp.act(2, 'select public.my_card_asks()'), array[pg_temp.uid(201)]::text, 'has asked as before');
select is(pg_temp.asked(201), 2, 'and is not counted again');

-- Old visits, as numbers -----------------------------------------------------------------------------------
select private.add_cafe_visit(pg_temp.uid(201), t.at)
  from unnest(array['2025-11-30 18:59+00', '2025-11-30 19:00+00', '2025-12-31 18:59+00']::timestamptz[]) t(at);
select private.add_cafe_visit(pg_temp.uid(201));
select is((select string_agg(k.month || ' ' || k.visits, ', ' order by k.month) from private.cafe_visit_months k where k.month < '2026-01-01'),
  '2025-11-01 1, 2025-12-01 2', 'by month in Lahore');
select is((select sum(k.visits) from private.cafe_visit_months k where k.cafe_id = pg_temp.uid(201)), 4::bigint, 'each check-in once');

-- Nobody through the API -----------------------------------------------------------------------------------
select is_empty($$
  select r.role, t.name from (values ('anon'), ('authenticated')) r(role),
         (values ('private.card_asks'), ('private.card_ask_months'), ('private.cafe_visit_months')) t(name)
   where has_table_privilege(r.role, t.name, 'select, insert, update, delete')
      or not (select c.relrowsecurity from pg_class c where c.oid = t.name::regclass)
$$, 'the app reads and writes none of the tables');
select is_empty($$
  select r.role, f.name from (values ('anon'), ('authenticated')) r(role), (values ('private.card_asked(uuid)'),
         ('private.tell_card_asks()'), ('private.add_cafe_visit(uuid, timestamptz)')) f(name)
   where has_function_privilege(r.role, f.name, 'execute')
$$, 'and calls none of the helpers');
select is_empty($$
  select p.oid::regprocedure from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('ask_for_card', 'my_card_asks', 'team_card_asks', 'team_cafes', 'team_give_card')
     and has_function_privilege('anon', p.oid, 'execute')
$$, 'signed out nobody calls any of it');

select * from finish();
rollback;
