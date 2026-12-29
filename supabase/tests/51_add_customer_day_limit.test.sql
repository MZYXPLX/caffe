-- At most 50 customers a day are added by number at one café (M12), and a café with no owner left:
-- its counter phone keeps working, and the team can turn it off. All cafés and people are invented.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '510000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.check_number(tok text, n integer) returns jsonb language sql as $$
  select public.staff_add_customer_check(tok, '0300 5100' || lpad(n::text, 3, '0'), 1, gen_random_uuid())
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '923005100' || lpad(n::text, 3, '0') from generate_series(1, 55) n;
insert into public.admins (user_id) values (pg_temp.uid(55));
insert into public.brands (id, name, card_slots, reward_text)
values (pg_temp.id('b1', 1), 'Limit Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Limit Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Limit Area', 'Lahore', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), null, 'Barista', 'barista'),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 2), null, 'Barista', 'barista'),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 1), pg_temp.uid(54), 'Owner', 'owner');
insert into public.counter_devices (id, cafe_id) select pg_temp.id('d1', n), pg_temp.id('c1', n) from generate_series(1, 2) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-51-' || n), pg_temp.id('d1', n), pg_temp.id('c1', n), pg_temp.id('f1', n), now(), now() + interval '1 hour'
  from generate_series(1, 2) n;

-- 49 added today, one of them undone, person 1 twice; and one by pass, which is no add.
insert into public.visits (user_id, cafe_id, staff_id, drinks, method)
select pg_temp.uid(n), pg_temp.id('c1', 1), pg_temp.id('f1', 1), 1, 'phone' from generate_series(1, 49) n;
insert into public.visits (user_id, cafe_id, staff_id, drinks, method)
values (pg_temp.uid(1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), 1, 'phone');
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window)
values (pg_temp.uid(51), pg_temp.id('c1', 1), pg_temp.id('f1', 1), 1, 510000);
update public.visits set undone_at = now(), undone_staff_id = staff_id where user_id = pg_temp.uid(49);
select is(pg_temp.check_number('tok-51-1', 60) ->> 'status', 'ok', 'after 49 customers a new number is taken');
insert into public.visits (user_id, cafe_id, staff_id, drinks, method)
values (pg_temp.uid(50), pg_temp.id('c1', 1), pg_temp.id('f1', 1), 1, 'phone');
select is(pg_temp.check_number('tok-51-1', 60), '{"status": "day_limit", "max_customers": 50}'::jsonb, 'after 50 it is refused, the undone one counted');
select is(pg_temp.check_number('tok-51-1', 52) ->> 'status', 'day_limit', 'also a number that has an account');
select is(pg_temp.check_number('tok-51-1', 3) ->> 'status', 'ok', 'but not one added today already');
select is(pg_temp.check_number('tok-51-1', 54) ->> 'status', 'staff_here', 'the other refusals come first');
select is(pg_temp.check_number('tok-51-2', 60) ->> 'status', 'ok', 'another café of the brand counts its own');
select is((select count(*) from auth.users where phone = '923005100060'), 0::bigint, 'the check makes no account');
update public.visits set created_at = created_at - interval '1 day' where user_id = pg_temp.uid(50);
select is(pg_temp.check_number('tok-51-1', 60) ->> 'status', 'ok', 'yesterday''s do not count');

-- A café with no owner left ---------------------------------------------------------------------------
select pg_temp.login(55);
select lives_ok($$ select public.set_staff_pin(pg_temp.id('f1', 1), '4821') $$, 'the barista has a PIN');
reset role;
create temporary table phone (counter_device_id uuid, counter_secret text);
grant select, insert on phone to anon, authenticated;
select pg_temp.login(54);
insert into phone select * from public.register_counter_device(pg_temp.id('c1', 1));
select is((select count(*) from phone), 1::bigint, 'the owner sets up a counter phone');
reset role;
update public.cafe_staff set removed_at = now() where id = pg_temp.id('f1', 3);
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is((select u.status from phone p, public.counter_unlock(p.counter_secret, pg_temp.id('f1', 1), '4821') u), 'ok', 'with no owner left a barista still unlocks it');
reset role;
select isnt((select last_used_at from public.counter_devices where id = (select counter_device_id from phone)), null, 'and it shows when it was last used');
select pg_temp.login(1);
select throws_ok($$ select public.revoke_counter_device((select counter_device_id from phone)) $$, '42501', null, 'a customer cannot turn it off');
select pg_temp.login(54);
select throws_ok($$ select public.revoke_counter_device((select counter_device_id from phone)) $$, '42501', null, 'nor the owner who left');
select pg_temp.login(55);
select is((select count(*) from public.counter_devices where cafe_id = pg_temp.id('c1', 1) and revoked_at is null), 2::bigint, 'the team sees the café''s phones');
select lives_ok($$ select public.revoke_counter_device((select counter_device_id from phone)) $$, 'and turns one off');
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok($$ select public.counter_staff((select counter_secret from phone)) $$, 'CF001', null, 'that phone is no counter any more');
reset role;
select is((select count(*) from public.counter_devices where cafe_id = pg_temp.id('c1', 1)), 2::bigint, 'its row is kept');

select * from finish();
rollback;
