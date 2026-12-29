-- Limits on wrong tries at the counter: wrong PINs per counter phone, over everyone on its list,
-- and wrong codes per customer phone. Both end by themselves, and neither touches anybody else.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Helpers -------------------------------------------------------------------
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('43000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n int) returns uuid language sql immutable as $$
  select ('5a430000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create table pg_temp.kept (k text primary key, v text);
grant all on pg_temp.kept to anon, authenticated;
create function pg_temp.got(p_k text) returns text language sql stable as $$
  select v from pg_temp.kept where k = p_k
$$;
create function pg_temp.login(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
-- The status of one try, and the shift token kept when there is one.
create function pg_temp.unlock(p_phone text, n int, p_pin text) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.counter_unlock(pg_temp.got(p_phone), pg_temp.staff(n), p_pin);
  if r.shift_token is not null then
    insert into pg_temp.kept values ('shift', r.shift_token) on conflict (k) do update set v = excluded.v;
  end if;
  return r.status;
end $$;
create function pg_temp.scan(p_pass text) returns text language sql as $$
  select coalesce(a.v ->> 'reason', a.v ->> 'status')
    from (select public.staff_scan(pg_temp.got('shift'), pg_temp.got(p_pass)) as v) a
$$;
-- The same try many times over, one after another. How many of them gave this answer.
create function pg_temp.unlocks(p_phone text, n int, p_pin text, p_times int, p_answer text) returns int
language plpgsql as $$
declare v_same int := 0;
begin
  for i in 1 .. p_times loop
    if pg_temp.unlock(p_phone, n, p_pin) = p_answer then v_same := v_same + 1; end if;
  end loop;
  return v_same;
end $$;
create function pg_temp.scans(p_pass text, p_times int, p_answer text) returns int language plpgsql as $$
declare v_same int := 0;
begin
  for i in 1 .. p_times loop
    if pg_temp.scan(p_pass) = p_answer then v_same := v_same + 1; end if;
  end loop;
  return v_same;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as postgres) ------------------------------------------------------
-- 1 owns the café. 2 and 3 are customers. Ten people have a PIN, 1000 and their number.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230043000' || lpad(n::text, 2, '0') from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text) values
  ('b4300000-0000-4000-8000-000000000001', 'Limit Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, status) values
  (true, 'c4300000-0000-4000-8000-000000000001', 'b4300000-0000-4000-8000-000000000001', 'Limit Café',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live');
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role)
select pg_temp.staff(n), 'c4300000-0000-4000-8000-000000000001', case n when 1 then pg_temp.uid(1) end,
       'Person ' || n, case n when 1 then 'owner' else 'barista' end::public.staff_role
  from generate_series(1, 10) n;
insert into private.staff_pins (cafe_staff_id, pin_hash)
select pg_temp.staff(n), extensions.crypt((1000 + n)::text, extensions.gen_salt('bf', 4)) from generate_series(1, 10) n;

select pg_temp.login(1);
insert into pg_temp.kept
select 'phone1', counter_secret from public.register_counter_device('c4300000-0000-4000-8000-000000000001');
insert into pg_temp.kept
select 'phone2', counter_secret from public.register_counter_device('c4300000-0000-4000-8000-000000000001');
select pg_temp.login(2);
insert into pg_temp.kept select 'device2', device_id::text from public.register_device('android');
select pg_temp.login(3);
insert into pg_temp.kept select 'device3', device_id::text from public.register_device('android');
select pg_temp.as_postgres();
insert into pg_temp.kept
select 'pass' || n, 'caffe1:' || d.device_id || ':' || private.totp_code(d.totp_secret, private.code_window(now()))
  from generate_series(2, 3) n
  join private.device_secrets d on d.device_id = pg_temp.got('device' || n)::uuid;
-- A code that none of the three windows takes.
insert into pg_temp.kept
select 'wrong2', 'caffe1:' || d.device_id || ':' || (
         select c.code from (values ('000000'), ('000001'), ('000002'), ('000003')) c(code)
          where c.code not in (select private.totp_code(d.totp_secret, private.code_window(now()) + s)
                                 from generate_series(-1, 1) s)
          order by c.code limit 1)
  from private.device_secrets d where d.device_id = pg_temp.got('device2')::uuid;

-- Nobody reads the counts -----------------------------------------------------------
select ok(not has_table_privilege(r, t, 'select') and not has_table_privilege(r, t, 'insert')
      and not has_table_privilege(r, t, 'delete'), r || ' cannot use ' || t)
  from (values ('anon'), ('authenticated')) x(r),
       (values ('private.counter_pin_failures'), ('private.pass_failures')) y(t);

-- Wrong PINs on one phone ---------------------------------------------------------------
-- Four each for seven people blocks nobody by the older rule.
select pg_temp.login_anon();
select is((select sum(pg_temp.unlocks('phone1', n, '0000', 4, 'wrong_pin'))::int from generate_series(1, 7) n), 28,
  'PIN: four wrong ones each are counted, and block nobody');
select is(pg_temp.unlock('phone1', 8, '0000'), 'wrong_pin', 'PIN: the 29th wrong one on this phone');
select is(pg_temp.unlock('phone1', 9, '1009'), 'ok', 'PIN: a right one still opens a shift');
select is(pg_temp.unlock('phone1', 8, '0000'), 'wrong_pin', 'PIN: the 30th, after somebody else got in');
select is(pg_temp.unlock('phone1', 10, '1010'), 'locked',
  'PIN: then the phone takes none, not even the right one of somebody who has not tried');
select is((select locked_until from public.counter_unlock(pg_temp.got('phone1'), pg_temp.staff(10), '1010')),
  now() + interval '6 hours', 'PIN: the answer says when it ends');
select is(pg_temp.unlock('phone2', 10, '1010'), 'ok', 'PIN: another phone of the café is not blocked');

select pg_temp.as_postgres();
select is((select count(*)::int from private.counter_pin_failures), 30, 'PIN: a refused try is not counted again');
update private.counter_pin_failures set failed_at = now() - interval '6 hours';
select pg_temp.login_anon();
select is(pg_temp.unlock('phone1', 10, '1010'), 'ok', 'PIN: six hours later the phone takes PINs again');
select is(pg_temp.unlock('phone1', 10, '0000'), 'wrong_pin', 'PIN: and counts from the start');
select pg_temp.as_postgres();
select is((select count(*)::int from private.counter_pin_failures), 1, 'PIN: old tries are cleared');

-- Wrong codes for one customer's phone ------------------------------------------------
select is((select p.provolatile::text from pg_proc p where p.oid = 'public.staff_scan(text, text)'::regprocedure), 'v',
  'code: a scan may write, so the API gives it a transaction that can');
select pg_temp.login_anon();
select is(pg_temp.scans('wrong2', 29, 'code'), 29,
  'code: wrong ones are refused');
select is(pg_temp.scan('pass2'), 'ok', 'code: a right one is taken after 29');
select is(pg_temp.scan('wrong2'), 'code', 'code: the 30th wrong one');
select is(pg_temp.scan('pass2'), 'code', 'code: then even the right one is refused');
select is(public.staff_record_visit(pg_temp.got('shift'), pg_temp.got('pass2'), 1),
  '{"status": "invalid_pass", "reason": "code"}'::jsonb, 'code: and gives no punch');
select is(public.staff_redeem_reward(pg_temp.got('shift'), pg_temp.got('pass2'), gen_random_uuid()),
  '{"status": "invalid_pass", "reason": "code"}'::jsonb, 'code: and redeems nothing');
select is(pg_temp.scan('pass3'), 'ok', 'code: another customer is not blocked');

select pg_temp.as_postgres();
update private.pass_failures set failed_at = now() - interval '10 minutes';
select pg_temp.login_anon();
select is(pg_temp.scan('pass2'), 'ok', 'code: ten minutes later the right one is taken again');
select is(public.staff_record_visit(pg_temp.got('shift'), pg_temp.got('pass2'), 1) ->> 'status', 'recorded',
  'code: and gives the punch');

select pg_temp.as_postgres();
select * from finish();
rollback;
