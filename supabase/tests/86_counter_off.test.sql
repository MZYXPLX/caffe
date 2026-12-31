-- Turning counter mode off on the counter phone (20270118100000): an owner's PIN does, nobody else's does,
-- and wrong ones count with those at the start of a shift. Names and PINs are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '860000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

insert into auth.users (id, created_at, raw_app_meta_data) select pg_temp.id('00', n), now(), '{"provider": "apple"}' from generate_series(1, 4) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Off Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Off Café ' || n, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Off Area', 'Lahore', 'draft'
  from generate_series(1, 2) n;
-- 1 Boss, 2 her co-owner with no PIN yet, 3 a barista, 4 the other café's owner, 5 an owner who left.
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, removed_at) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), pg_temp.id('00', 1), 'Boss', 'owner', null),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 1), pg_temp.id('00', 2), 'Partner', 'owner', null),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 1), null, 'Barista', 'barista', null),
  (pg_temp.id('f1', 4), pg_temp.id('c1', 2), pg_temp.id('00', 3), 'Boss Two', 'owner', null),
  (pg_temp.id('f1', 5), pg_temp.id('c1', 1), pg_temp.id('00', 4), 'Boss Before', 'owner', now());

-- As the Commotion team's server does it.
create function pg_temp.pin(n integer, p_pin text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
  perform public.set_staff_pin(pg_temp.id('f1', n), p_pin);
end $$;
select pg_temp.pin(1, '1010'), pg_temp.pin(3, '3030'), pg_temp.pin(4, '4040');

-- Two counter phones at café 1, one at café 2.
create temp table phone as
select n, d.device_id, d.secret from (values (1, 1), (2, 1), (3, 2)) v(n, cafe),
  lateral private.new_counter_device(pg_temp.id('c1', cafe), null) d;

-- The answer in one line, or the error's code. As the counter phone: nobody is signed in on it.
create function pg_temp.off(p_phone integer, n integer, p_pin text) returns text language plpgsql as $$
declare
  v_secret text := (select secret from phone where phone.n = p_phone);
  v_staff uuid := pg_temp.id('f1', n);
  r record;
  v text;
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  begin
    select * into r from public.counter_turn_off(v_secret, v_staff, p_pin);
    v := concat_ws(' ', r.status, r.attempts_left, case when r.locked_until > now() then 'until' end);
  exception when others then
    v := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  return v;
end $$;
create function pg_temp.unlock(p_phone integer, n integer, p_pin text) returns text language sql as $$
  select concat_ws(' ', u.status, u.attempts_left) from phone, public.counter_unlock(phone.secret, pg_temp.id('f1', n), p_pin) u where phone.n = p_phone
$$;
create function pg_temp.is_on(p_phone integer) returns boolean language sql as $$
  select d.revoked_at is null and exists (select 1 from private.counter_device_secrets k where k.counter_device_id = d.id)
    from phone join public.counter_devices d on d.id = phone.device_id where phone.n = p_phone
$$;

-- Not a barista, nor anybody from elsewhere -----------------------------------------------------
select is(pg_temp.off(1, 3, '3030'), 'not_owner', 'a barista''s right PIN is refused');
select is(pg_temp.off(1, 3, '0000'), 'not_owner', 'and a wrong one in the same words');
select ok(not exists (select 1 from private.staff_pin_failures where cafe_staff_id = pg_temp.id('f1', 3) and failed_count > 0)
      and not exists (select 1 from private.counter_pin_failures), 'and is not tried at all');
select is(pg_temp.off(1, 4, '4040'), 'CF002', 'the owner of another café has no say here');
select is(pg_temp.off(1, 5, '1010'), 'CF002', 'nor an owner who left');
select is(pg_temp.off(1, 2, '0000'), 'no_pin', 'an owner with no PIN yet is told so');
select is(pg_temp.off(9, 1, '1010'), 'CF001', 'and a phone that is no counter gets nothing');
select ok(pg_temp.is_on(1), 'after all that it is still the counter');

-- One count with the start of a shift -------------------------------------------------------------
select is(pg_temp.off(1, 1, '0000'), 'wrong_pin 4', 'a wrong PIN is counted');
select is(pg_temp.unlock(1, 1, '0000'), 'wrong_pin 3', 'and the start of a shift counts on from it');
select is(pg_temp.off(1, 1, '0000') || ', ' || pg_temp.off(2, 1, '0000'), 'wrong_pin 2, wrong_pin 1', 'on another phone too');
select is(pg_temp.off(1, 1, '0000'), 'locked 0 until', 'the fifth locks them');
select is(pg_temp.off(1, 1, '1010'), 'locked 0 until', 'and then their right PIN is refused');
select is(pg_temp.unlock(1, 1, '1010'), 'locked 0', 'for a shift as well');
select is((select count(*) from private.counter_pin_failures f join phone on phone.device_id = f.counter_device_id where phone.n = 1), 4::bigint,
  'they count for the phone, a refused try does not');
select ok(pg_temp.is_on(1), 'it is still the counter');
update private.staff_pin_failures set locked_until = now() where cafe_staff_id = pg_temp.id('f1', 1);

-- The owner turns it off ----------------------------------------------------------------------------
create temp table shift as
  select u.shift_token from phone, public.counter_unlock(phone.secret, pg_temp.id('f1', 3), '3030') u where phone.n = 1;
select is(pg_temp.off(1, 1, '1010'), 'ok', 'the owner''s PIN turns it off');
select ok(not pg_temp.is_on(1), 'the phone is revoked and its secret is gone');
select is((select d.revoked_by from public.counter_devices d join phone on phone.device_id = d.id where phone.n = 1), pg_temp.id('00', 1), 'by her');
select throws_ok($$ select public.counter_staff((select secret from phone where n = 1)) $$, 'CF001', null, 'it is no counter any more');
select throws_ok($$ select * from public.counter_shift((select shift_token from shift)) $$, 'CF003', null, 'the shift on it has ended');
select is((select count(*) from private.staff_shifts sh join phone on phone.device_id = sh.counter_device_id where phone.n = 1 and sh.ended_at is null), 0::bigint,
  'and no other is left open');
select is(pg_temp.off(1, 1, '1010'), 'CF001', 'it cannot be turned off twice');
select ok(pg_temp.is_on(2) and pg_temp.is_on(3), 'the other phones are still counters');

select pg_temp.pin(2, '2020');
select is(pg_temp.off(2, 2, '0000') || ', ' || pg_temp.off(2, 2, '2020'), 'wrong_pin 4, ok', 'another owner of the café can too');
select ok(not exists (select 1 from private.staff_pin_failures where cafe_staff_id = pg_temp.id('f1', 2)), 'and the right PIN clears the count');

select is(pg_temp.off(3, 4, null), 'wrong_pin 4', 'nothing typed is a wrong PIN');
select ok(not has_function_privilege('anon', 'public.revoke_counter_device(uuid)', 'execute'), 'nothing else is open to a phone with nobody signed in');

select * from finish();
rollback;
