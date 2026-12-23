-- Phone numbers switched off: adding a customer by number and finding an organiser by one both say so, and
-- work again when the switch is on. Tests 09, 40 and 51 have the rules themselves. Invented numbers.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '840000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- As person n in the app, with more in the token when given. The answer, or the error's code and detail.
create function pg_temp.act(n integer, q text, more jsonb default '{}') returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated') || more)::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
end $$;

update private.sign_in_settings set phone_codes = false, test_logins = 'none';
insert into auth.users (id, email, phone, created_at, raw_app_meta_data, raw_user_meta_data)

insert into auth.users (id, phone) values (pg_temp.uid(1), '923008400001'), (pg_temp.uid(2), '923008400002');
insert into public.admins (user_id) values (pg_temp.uid(2));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Switch Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status)
values (pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Switch Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Switch Area', 'Lahore', 'live');
insert into public.cafe_staff (id, cafe_id, display_name) values (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista');
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('a7', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, expires_at)
values (private.secret_digest('tok-84'), pg_temp.id('a7', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now() + interval '1 hour');
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.id('a1', 1), 'Switch Readers', 'switch-readers', 'Book circle', 'Books', 'Switch Area', 'Every Thursday');
create function pg_temp.add(n integer) returns text language sql as $$
  select coalesce(public.staff_add_customer('tok-84', '0300 8400001', 1, pg_temp.id('ad', n)) #>> '{result,status}', '')
$$;
create function pg_temp.checked(n integer) returns text language sql as $$
  select public.staff_add_customer_check('tok-84', '0300 8400001', 1, pg_temp.id('ad', n)) ->> 'status'
$$;
create function pg_temp.organiser() returns text language sql as $$
  select pg_temp.act(2, format('select public.team_add_organiser(%L, ''+923008400001'', ''organiser'', ''One'')', pg_temp.id('a1', 1)))
$$;

update private.sign_in_settings set phone_codes = false;
select is(pg_temp.checked(1) || ' ' || pg_temp.add(1), 'phone_off phone_off', 'off: nobody is added by number');
select is((select count(*) from public.visits where user_id = pg_temp.uid(1)), 0::bigint, 'and nothing is written');
select throws_ok($$ select public.staff_add_customer_check('no such shift', '0300 8400001', 1, gen_random_uuid()) $$, 'CF003', null, 'a shift that ended is still said first');
select is(pg_temp.organiser(), 'CF100 phone_off', 'off: nobody is found by number');

update private.sign_in_settings set phone_codes = true;
select is(pg_temp.checked(1) || ' ' || pg_temp.add(1) || ' ' || pg_temp.organiser(), 'ok added ', 'on: all of it');
update private.sign_in_settings set phone_codes = false;
select is(pg_temp.checked(1) || ' ' || pg_temp.add(1), 'added added', 'off again: a repeat gets its first answer');
select is(pg_temp.checked(2) || ' ' || pg_temp.add(2), 'phone_off phone_off', 'a new one does not');
select throws_ok('select private.require_phone_codes()', 'CF100', null, 'the check for other jobs');

select * from finish();
rollback;
