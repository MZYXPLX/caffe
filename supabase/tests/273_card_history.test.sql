-- Who gave the punches in a card's history (10.3), which reward a notice is about, and a first Going that comes once.
-- docs/contracts/pushes.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claims', case when n is null then '{"role":"anon"}' else json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  execute 'set local role ' || case when n is null then 'anon' else 'authenticated' end;
  begin
    execute q into r;
  exception when others then
    r := sqlstate;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  select pg_temp.uid(n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'history' || n || '@example.com', now(), now() from generate_series(1, 5) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Example Coffee', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
  values (true, pg_temp.uid(201), pg_temp.uid(101), 'Example Coffee', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Old Town', 'Nowville', 'live');
-- 301 is a barista with two names, 302 has one, 303's account is gone, 304 is the owner, person 5.
insert into public.cafe_staff (id, cafe_id, user_id, role, display_name) values
  (pg_temp.uid(301), pg_temp.uid(201), null, 'barista', '  Bilal Example '),
  (pg_temp.uid(302), pg_temp.uid(201), null, 'barista', 'Usman'),
  (pg_temp.uid(303), pg_temp.uid(201), null, 'barista', 'Former staff'),
  (pg_temp.uid(304), pg_temp.uid(201), pg_temp.uid(5), 'owner', 'Hina Example');

create sequence pg_temp.windows start 9000;
create temporary table made (what text, id uuid);
create function pg_temp.scan(what text, n integer, staff integer, drinks integer) returns void language plpgsql as $$
declare
  c public.cafes;
  b public.brands;
  r jsonb;
begin
  select * into c from public.cafes where id = pg_temp.uid(201);
  select * into b from public.brands where id = c.brand_id;
  r := private.record_visit_core(c, b, pg_temp.uid(staff), pg_temp.uid(n), 'pass', null, nextval('pg_temp.windows'), drinks, null);
  insert into private.visit_results (visit_id, result) values ((r ->> 'visit_id')::uuid, r);
  insert into made values (what, (r ->> 'visit_id')::uuid);
end $$;
-- "first: Bilal -" is the visit made as "first", given by Bilal and never undone.
create function pg_temp.names(n integer) returns text language sql as $$
  select coalesce(string_agg(m.what || ': ' || coalesce(x ->> 'given_by', '-') || ' ' || coalesce(x ->> 'undone_by', '-'), ', ' order by m.what), 'none')
    from jsonb_array_elements(pg_temp.act(n, 'select coalesce(jsonb_agg(b), ''[]'') from public.my_visit_baristas() b')::jsonb) x
    join made m on m.id = (x ->> 'visit_id')::uuid
$$;

select pg_temp.scan('a', 1, 301, 1), pg_temp.scan('b', 1, 302, 2), pg_temp.scan('c', 1, 303, 1), pg_temp.scan('d', 1, 304, 1), pg_temp.scan('e', 2, 301, 1);
update public.visits set undone_at = now(), undone_staff_id = pg_temp.uid(302) where id = (select id from made where what = 'b');
update public.visits set undone_at = now(), undone_staff_id = pg_temp.uid(303) where id = (select id from made where what = 'd');

-- By whom -------------------------------------------------------------------------------------------
select is(pg_temp.names(1), 'a: Bilal -, b: Usman Usman, c: - -, d: Hina -', 'the first word on the badge, and nothing for somebody whose account is gone');
select is(pg_temp.names(2), 'e: Bilal -', 'each person their own visits');
select is(pg_temp.names(3), 'none', 'none without any');
select is(pg_temp.names(5), 'none', 'and not those they gave to others');
select is(pg_temp.act(null, 'select count(*)::text from public.my_visit_baristas()'), '42501', 'nobody who is signed out');
select is(pg_temp.act(1, format('select private.badge_name(%L)', pg_temp.uid(301))), '42501', 'no name for a barista somebody names');
select is(pg_temp.act(1, 'select string_agg(k, '' '' order by k) from (select jsonb_object_keys(to_jsonb(b)) k from (select * from public.my_visit_baristas() limit 1) b) x'), 'given_by undone_by visit_id', 'nothing else of the barista');
select is(pg_temp.act(1, 'select count(*)::text from public.cafe_staff'), '0', 'whose row stays closed');

-- Which reward ----------------------------------------------------------------------------------------
create function pg_temp.about(n integer, p_kind text) returns text language sql as $$
  select string_agg(concat_ws(' ', x.target ->> 'screen', x.target ->> 'cafeId' = pg_temp.uid(201)::text, x.target ->> 'rewardId' = split_part(x.source_key, ':', 2)), ', ')
    from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = p_kind
$$;
select pg_temp.scan('f', 3, 301, 13);
select is(pg_temp.about(3, 'reward_ready'), 'reward t', 'two full cards: one notice, which opens the page of the rewards');
select is((select count(distinct x.target ->> 'rewardId') from public.notifications x where x.user_id = pg_temp.uid(3)), 0::bigint, 'and names none of the two');
update public.rewards set expires_at = now() + interval '5 days' where user_id = pg_temp.uid(3);
select private.tell_rewards_ending();
select is(pg_temp.about(3, 'reward_ending'), 'reward t t, reward t t', 'also when they end soon');
-- Shared punches that fill a friend's card.
insert into private.friends (person_a, person_b) values (least(pg_temp.uid(3), pg_temp.uid(4)), greatest(pg_temp.uid(3), pg_temp.uid(4)));
select pg_temp.scan('g', 4, 301, 5), pg_temp.scan('h', 3, 301, 2);
select is(pg_temp.about(3, 'punches'), 'card t', 'punches on a card that is not full open the card');
select ok(pg_temp.act(3, format('select public.share_punches(%L, %L, ''{}'', gen_random_uuid())', (select id from made where what = 'h'),
  jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(4), 'punches', 1)))) like '{%', '3 sends 4 the last one');
select is((select x.target ->> 'rewardId' from public.notifications x where x.user_id = pg_temp.uid(4) and x.kind = 'reward_ready'),
  (select r.id::text from public.rewards r where r.user_id = pg_temp.uid(4)), 'a card that a friend filled: the notice has that reward');

-- A first Going, once -----------------------------------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(401), 'Example Circle', 'example-circle-273', 'Book circle', 'Books', 'Old Town', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
  select pg_temp.uid(500 + n), pg_temp.uid(401), pg_temp.uid(201), 'Example night ' || n, now() + interval '3 days', now() + interval '3 days 2 hours', 20, 'confirmed' from generate_series(1, 2) n;
create function pg_temp.asks(n integer) returns text language sql as $$ select pg_temp.act(n, 'select public.notice_ask_due()::text') $$;
select is(pg_temp.asks(5), 'false', 'nothing yet: not asked');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.uid(501), pg_temp.uid(5), 'going');
select is(pg_temp.asks(5), 'true', 'the first Going');
update public.event_rsvps set status = 'cancelled' where user_id = pg_temp.uid(5);
select is(pg_temp.asks(5), 'false', 'cancelled');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.uid(501), pg_temp.uid(5), 'going')
  on conflict (event_id, user_id) do update set status = excluded.status;
select is(pg_temp.asks(5), 'false', 'going again to the same one is no first Going');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.uid(502), pg_temp.uid(5), 'going');
select is(pg_temp.asks(5), 'false', 'nor is another one');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.uid(502), pg_temp.uid(4), 'pending');
update public.event_rsvps set status = 'going' where user_id = pg_temp.uid(4);
select is((select again from public.event_rsvps where user_id = pg_temp.uid(4)), false, 'let in after asking: that is a first one');

select * from finish();
rollback;
