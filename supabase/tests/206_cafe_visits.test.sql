-- The visits people see at a café, for the 30 whole days up to yesterday and from 10 on, "popular" from the same visits, and
-- "busy" (20270121110000, 20270123130000). No number moves with one visit of today.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

-- One area of 10 cafés: 1 to 6 have a card, 7 had one until it was taken away, 8 to 10 never.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300206000' || n from generate_series(1, 2) n;
insert into public.brands (id, name, card_slots, reward_text) select pg_temp.uid(100 + n), 'Visit Brand ' || n, 8, 'A free drink' from generate_series(1, 7) n;
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, card_since)
select pg_temp.uid(200 + n), case when n <= 7 then pg_temp.uid(100 + n) end, 'Visit Café ' || lpad(n::text, 2, '0'),
       extensions.st_point(31, 31, 4326)::extensions.geography, 'Visit Area', 'Visitville', 'live', n <= 7,
       case when n in (3, 4) then now() - interval '5 days' when n <= 7 then now() - interval '90 days' end
  from generate_series(1, 10) n;
insert into public.cafe_staff (id, cafe_id, display_name) select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista' from generate_series(1, 7) n;
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(4), 'Visit Readers', 'visit-readers-206', 'Book circle', 'Books', 'Visit Area', 'Every day');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.uid(5), pg_temp.uid(4), pg_temp.uid(201), 'Evening', now() - interval '1 hour', now() + interval '1 hour', 20, 'confirmed');

create sequence pg_temp.windows;
create function pg_temp.visits(p_cafe integer, p_count integer, p_ago interval, p_drinks integer default 1, p_undone boolean default false) returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, event_id, code_window, created_at, undone_at, undone_staff_id)
  select pg_temp.uid(1), pg_temp.uid(200 + p_cafe), pg_temp.uid(300 + p_cafe), p_drinks, case when p_drinks = 0 then pg_temp.uid(5) end,
         nextval('pg_temp.windows'), now() - p_ago, case when p_undone then now() - p_ago end, case when p_undone then pg_temp.uid(300 + p_cafe) end
    from generate_series(1, p_count)
$$;
-- Café 1: 12 visits, one of them for 5 drinks. Not counted: older than 30 days, undone, and a scan without a drink.
select pg_temp.visits(1, 11, interval '1 day 1 minute'), pg_temp.visits(1, 1, interval '10 days', 5), pg_temp.visits(1, 3, interval '31 days'),
       pg_temp.visits(1, 2, interval '1 day 1 minute', 1, true), pg_temp.visits(1, 4, interval '1 day 1 minute', 0);
select pg_temp.visits(2, 9, interval '1 day 1 minute');
-- Today, which counts tomorrow: ten at café 1, nine at café 2.
select pg_temp.visits(1, 10, interval '1 second'), pg_temp.visits(2, 9, interval '1 second');
-- 3 and 4 got their card five days ago.
select pg_temp.visits(3, 15, interval '6 days'), pg_temp.visits(3, 10, interval '4 days'), pg_temp.visits(4, 30, interval '6 days');
-- Another month, and still within 30 days: the first moment of the first of them. And a second before it.
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
select pg_temp.uid(1), pg_temp.uid(c), pg_temp.uid(c + 100), 1, nextval('pg_temp.windows'),
       (date_trunc('day', now() at time zone 'Asia/Karachi') - interval '30 days') at time zone 'Asia/Karachi' - ago
  from (values (206, interval '0', 11), (205, interval '1 second', 20)) v(c, ago, n), generate_series(1, v.n);
select pg_temp.visits(7, 40, interval '1 day 1 minute');
update public.cafes set has_card = false where id = pg_temp.uid(207);

create function pg_temp.seen(p_field text) returns text language sql as $$
  select string_agg(right(c ->> 'name', 2) || ' ' || (c ->> p_field), ', ' order by c ->> 'name')
    from jsonb_array_elements(pg_temp.act(0, 'select public.explore_map(''Visitville'')')::jsonb) c where c ->> p_field not in ('0', 'false')
$$;
select is(pg_temp.seen('visits_30_days'), '01 12, 03 10, 06 11', 'visits that count, from 10 on, for somebody signed out too');
select is(pg_temp.act(0, 'select public.explore_map(''Visitville'')')::jsonb -> 1 -> 'visits_30_days', 'null'::jsonb, 'nine is not said, and that there is something is not either');
select is(pg_temp.seen('check_ins_last_hour'), '01 10', 'busy is by the same visits: ten in the last hour, and of nine nothing is said');
select is(pg_temp.seen('popular_place'), '01 1, 03 3, 06 2', 'the places are by the visits up to yesterday, from ten on');
create temporary table was as select public.explore_map('Visitville')::jsonb as map;
select pg_temp.visits(1, 1, interval '0'), pg_temp.visits(3, 1, interval '0'), pg_temp.visits(5, 1, interval '0');
select is(public.explore_map('Visitville')::jsonb, (select map from was), 'one more visit today, at a busy café, a popular one and a quiet one: nothing on the map moves');
select is(pg_temp.seen('is_popular'), '01 true, 03 true, 06 true', 'the top three of an area with 10 cafés of either kind');
select is(pg_temp.act(n, format('select public.cafe_page(%L) -> ''cafe'' ->> ''visits_30_days''', pg_temp.uid(200 + c))), v, format('the page of café %s, person %s', c, n))
  from (values (0, 1, '12'), (2, 1, '12'), (0, 2, ''), (0, 8, '')) t(n, c, v);
select is(pg_temp.act(0, format('select public.cafe_page(%L) -> ''cafe''', pg_temp.uid(201)))::jsonb, pg_temp.act(0, 'select public.explore_map(''Visitville'')')::jsonb -> 0, 'the page says what the map says');

-- An order is one visit, and an undone one none.
select pg_temp.visits(2, 1, interval '1 day 1 minute', 20);
select is(pg_temp.seen('visits_30_days'), '01 12, 02 10, 03 10, 06 11', 'the tenth visit shows');
update public.visits set undone_at = created_at, undone_staff_id = pg_temp.uid(302) where cafe_id = pg_temp.uid(202) and drinks = 20;
select is(pg_temp.seen('visits_30_days'), '01 12, 03 10, 06 11', 'undone, it goes again');

-- Nine cafés are too few for "popular"; the visits still show.
update public.cafes set status = 'paused' where id = pg_temp.uid(210);
select is(pg_temp.seen('is_popular') is null and pg_temp.seen('visits_30_days') = '01 12, 03 10, 06 11', true, 'an area with nine cafés has none');

-- A card that comes back starts from nothing.
update public.cafes set has_card = false where id = pg_temp.uid(201);
select is(pg_temp.seen('visits_30_days'), '03 10, 06 11', 'without its card a café has no such visits');
update public.cafes set has_card = true where id = pg_temp.uid(201);
select is(pg_temp.seen('visits_30_days'), '03 10, 06 11', 'and with a new one they start again');
select pg_temp.visits(1, 10, interval '0');
select is(pg_temp.seen('visits_30_days'), '03 10, 06 11', 'those of today are not said yet');
-- As if all this moment had been a day earlier: the new card, and the visits with it, 11 with the one from before.
update public.visits set created_at = created_at - interval '1 day' where cafe_id = pg_temp.uid(201) and created_at = now();
update public.cafes set card_since = card_since - interval '1 day' where id = pg_temp.uid(201);
select is(pg_temp.seen('visits_30_days'), '01 11, 03 10, 06 11', 'from that day on, and only those');

-- Some cafés only.
select is((select string_agg(right(name, 2) || ' ' || popular_place, ', ') from public.explore_cafes('Visitville', null, array[pg_temp.uid(203), pg_temp.uid(202)])), '03 3',
  'a few cafés have the places they have on the whole map');
select is((select count(*) from public.explore_cafes('Visitville', null, '{}')), 0::bigint, 'none asked, none given');
select is((select count(*) from public.explore_cafes('Visitville')), 9::bigint, 'and not asking is the whole city');
select ok(not has_table_privilege(r, 'private.cafe_visits', 'select'), r || ' cannot read the visits') from unnest(array['anon', 'authenticated']) r;

select * from finish();
rollback;
