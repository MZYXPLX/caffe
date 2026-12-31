-- Somebody who no longer works at a café: the PIN goes at once, and a name without an account a year later. What they did
-- at the counter stays counted (20270217100000_taken_off_is_erased.sql).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('34200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.step() returns text language sql as $$
  select concat_ws(' ', s.step, s.error) from private.daily_step('former_staff') s
$$;
create function pg_temp.names() returns text language sql as $$
  select string_agg(f.display_name, ', ' order by f.id) from public.cafe_staff f where f.cafe_id = pg_temp.uid(200)
$$;
create function pg_temp.has_pin(n integer) returns boolean language sql as $$
  select exists (select 1 from private.staff_pins p where p.cafe_staff_id = pg_temp.uid(n))
$$;
-- As the team on its page.
create function pg_temp.team(q text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  execute q;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300342000' || n from generate_series(1, 4) n;
insert into public.admins (user_id) values (pg_temp.uid(1));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Former Brand', 8, 'A free drink');
insert into public.cafes (id, has_card, brand_id, name, location, area, status) values
  (pg_temp.uid(200), true, pg_temp.uid(100), 'Former Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live');
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, created_at) values
  (pg_temp.uid(301), pg_temp.uid(200), null, 'Asma', 'barista', now() - interval '5 years'),
  (pg_temp.uid(302), pg_temp.uid(200), null, 'Babar', 'barista', now() - interval '5 years'),
  (pg_temp.uid(303), pg_temp.uid(200), null, 'Dania', 'barista', now() - interval '5 years'),
  (pg_temp.uid(304), pg_temp.uid(200), pg_temp.uid(2), 'Ehsan', 'barista', now() - interval '5 years'),
  (pg_temp.uid(305), pg_temp.uid(200), pg_temp.uid(3), 'Farah', 'owner', now() - interval '5 years'),
  (pg_temp.uid(306), pg_temp.uid(200), null, 'Ghazi', 'barista', now() - interval '5 years');
select pg_temp.team(format('select public.set_staff_pin(%L, %L)', pg_temp.uid(300 + n), '482' || n)) from generate_series(1, 6) n;
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window) select pg_temp.uid(4), pg_temp.uid(200), pg_temp.uid(301), 2, k from generate_series(1, 3) k;

-- The PIN -----------------------------------------------------------------------------------------------------------
select pg_temp.team(format('update public.cafe_staff set removed_at = now() where id = %L', pg_temp.uid(300 + n))) from unnest(array[1, 2, 4, 6]) n;
select is((select string_agg(pg_temp.has_pin(300 + n)::text, ' ' order by n) from generate_series(1, 6) n), 'false false true false true false',
  'the PIN of whoever is taken off the list goes at once, also with an account of their own; the others keep theirs');
select is(pg_temp.names(), 'Asma, Babar, Dania, Ehsan, Farah, Ghazi', 'the names stay for now');

-- The name ----------------------------------------------------------------------------------------------------------
update public.cafe_staff set removed_at = now() - interval '12 months' where id in (pg_temp.uid(301), pg_temp.uid(304));
update public.cafe_staff set removed_at = now() - interval '12 months' + interval '1 second' where id in (pg_temp.uid(302), pg_temp.uid(306));
select is(pg_temp.step(), 'former_staff', 'the nightly step goes well');
select is(pg_temp.names(), 'Former staff, Babar, Dania, Ehsan, Farah, Ghazi',
  '12 months later the name goes. Not: a second earlier, who works there, who has an account');
select is(pg_temp.step(), 'former_staff', 'a second time at once');
select is(pg_temp.names(), 'Former staff, Babar, Dania, Ehsan, Farah, Ghazi', 'changes nothing');
select is((select count(*) || ' ' || sum(v.drinks) from public.visits v where v.staff_id = pg_temp.uid(301)), '3 6', 'what they did at the counter stays counted');
select is((select f.removed_at from public.cafe_staff f where f.id = pg_temp.uid(301)), now() - interval '12 months', 'and when they left');

-- Back in time --------------------------------------------------------------------------------------------------------
select pg_temp.team(format('update public.cafe_staff set removed_at = null where id = %L', pg_temp.uid(306)));
update public.cafe_staff set removed_at = now() - interval '12 months' where id = pg_temp.uid(302);
select pg_temp.step();
select is(pg_temp.names(), 'Former staff, Former staff, Dania, Ehsan, Farah, Ghazi', 'somebody who came back keeps the name; two without a name are no trouble');
select ok(not pg_temp.has_pin(306), 'they need a new PIN');
select pg_temp.team(format('select public.set_staff_pin(%L, %L)', pg_temp.uid(306), '7391'));
select ok(pg_temp.has_pin(306), 'which the team gives them');

-- Very many ------------------------------------------------------------------------------------------------------------
insert into public.cafe_staff (cafe_id, display_name, role, created_at, removed_at)
select pg_temp.uid(200), 'Barista ' || k, 'barista', now() - interval '5 years', now() - interval '12 months' - k * interval '1 minute' from generate_series(1, 2000) k;
select is(pg_temp.step(), 'former_staff', 'thousands in one night');
select is((select count(*) from public.cafe_staff f where f.display_name like 'Barista %'), 0::bigint, 'all of them');

select ok(not has_function_privilege('authenticated', 'private.forget_former_staff()', 'execute')
      and not has_function_privilege('anon', 'private.forget_former_staff()', 'execute'), 'nobody calls it from the app');
select * from finish();
rollback;
