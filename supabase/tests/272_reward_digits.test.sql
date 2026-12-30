-- The 4 digits of a reward (20270128120000_reward_digits.sql): who gets them, how long they work, that no two
-- customers of a brand have the same ones, that the counter redeems with them once and by the way a scan does,
-- one answer for every wrong try, the limit of a counter phone, and that ended rows go. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b2720000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    r := v_state;
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- Person n asks for reward r's digits from phone d (1000 + n unless said).
create function pg_temp.ask(n integer, r integer, d integer default null) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.my_reward_digits(%L, %L)', pg_temp.uid(r), pg_temp.uid(coalesce(d, 1000 + n))))::jsonb
$$;
create function pg_temp.type_in(tok text, digits text) returns jsonb language sql as $$
  select pg_temp.act(0, format('select public.staff_scan_digits(%L, %L)', tok, digits))::jsonb
$$;
create function pg_temp.redeem(tok text, payload text, r integer) returns text language sql as $$
  select pg_temp.act(0, format('select public.staff_redeem_reward(%L, %L, %L)', tok, payload, pg_temp.uid(r)))::jsonb ->> 'status'
$$;
create function pg_temp.pass(d integer, step integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.uid(d)
$$;
-- The digits of a reward end s seconds from now.
create function pg_temp.ends_in(r integer, s integer) returns void language sql as $$
  update private.reward_digits set expires_at = now() + make_interval(secs => s) where reward_id = pg_temp.uid(r)
$$;
create function pg_temp.wrong() returns bigint language sql as $$ select count(*) from private.digit_tries $$;

-- Persons 1 to 6, a phone each, and an old phone (1101) of person 1. Brand 1 is a chain (cafés 1 and 2), brand 2 has café 3.
insert into auth.users (id, phone) select pg_temp.uid(n), '9230272000' || lpad(n::text, 2, '0') from generate_series(1, 6) n;
update public.users set display_name = 'Sara Khan' where id = pg_temp.uid(1);
insert into public.devices (id, user_id, platform) select pg_temp.uid(1000 + n), pg_temp.uid(n), 'android' from generate_series(1, 6) n;
insert into public.devices (id, user_id, platform, revoked_at) values (pg_temp.uid(1101), pg_temp.uid(1), 'android', now());
insert into private.device_secrets (device_id, totp_secret)
select d.id, extensions.gen_random_bytes(20) from public.devices d where d.id::text like 'b2720000%';
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.uid(101), 'Chain Brand', 6, '6 punches = 1 free drink'), (pg_temp.uid(102), 'Small Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.uid(200 + n), pg_temp.uid(case n when 3 then 102 else 101 end), 'Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live' from generate_series(1, 3) n;
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista ' || n, 'barista' from generate_series(1, 3) n;
insert into public.counter_devices (id, cafe_id) select pg_temp.uid(400 + n), pg_temp.uid(200 + n) from generate_series(1, 3) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-272-' || n), pg_temp.uid(400 + n), pg_temp.uid(200 + n), pg_temp.uid(300 + n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
-- Rewards 501 to 507: two of person 1, then used, ended, undone, one each of persons 2 and 3. 508 is at the other brand.
insert into public.rewards (id, user_id, brand_id, cafe_id, reward_text, created_at, expires_at, redeemed_at, redeemed_cafe_id, redeemed_staff_id, voided_at)
select pg_temp.uid(500 + n), pg_temp.uid(case when n <= 5 then 1 when n = 8 then 1 else n - 4 end),
       pg_temp.uid(case n when 8 then 102 else 101 end), pg_temp.uid(case n when 8 then 203 else 201 end), '6 punches = 1 free drink', now() - interval '60 days',
       case n when 4 then now() else now() + interval '30 days' end,
       case n when 3 then now() end, case n when 3 then pg_temp.uid(201) end, case n when 3 then pg_temp.uid(301) end,
       case n when 5 then now() end
  from generate_series(1, 8) n;

-- The phone asks -------------------------------------------------------------------------------------------------
create temp table a as select pg_temp.ask(1, 501) as j;
select ok((select j ->> 'status' = 'ok' and j ->> 'digits' ~ '^[0-9]{4}$' from a), 'a ready reward gets 4 digits');
select is((select (j ->> 'expires_at')::timestamptz - now() from a), interval '2 minutes', 'they are good for 2 minutes');
select is((select (j ->> 'refresh_at')::timestamptz - now() from a), interval '90 seconds', 'and the phone asks again before they end');
select is(pg_temp.ask(1, 501), (select j from a), 'asking again gives the same ones');
select is(concat_ws(' ', pg_temp.ask(1, 503) ->> 'status', pg_temp.ask(1, 504) ->> 'status', pg_temp.ask(1, 505) ->> 'status',
                    pg_temp.ask(1, 506) ->> 'status', pg_temp.ask(1, 999) ->> 'status'),
          'none none none none none', 'none for a reward that is used, ended, undone, somebody else''s or not there');
select is(pg_temp.ask(1, 501, 1101) ->> 'status', 'none', 'none on an old phone, whose code has stopped');
select is(pg_temp.ask(1, 501, 1002) ->> 'status', 'none', 'none for another person''s phone');
select pg_temp.ends_in(501, 25);
select isnt(pg_temp.ask(1, 501) ->> 'digits', (select j ->> 'digits' from a), 'in the last 30 seconds there are new digits');
select is(pg_temp.type_in('tok-272-1', (select j ->> 'digits' from a)) ->> 'status', 'ok', 'and the old ones still work until they end');
select is((select count(*) from public.rewards where user_id = pg_temp.uid(1) and redeemed_at is null), 5::bigint, 'asking and typing use nothing up');

-- No two alike ----------------------------------------------------------------------------------------------------
-- Every even number is taken at brand 1, half of them by digits that ended a minute ago.
insert into private.reward_digits (brand_id, digits, reward_id, device_id, expires_at)
select pg_temp.uid(101), lpad(n::text, 4, '0'), pg_temp.uid(507), pg_temp.uid(1003), now() + case n % 4 when 0 then interval '1 minute' else interval '-1 minute' end
  from generate_series(0, 9998, 2) n on conflict do nothing;
create temp table drawn (digits text);
do $$
begin
  for i in 1..40 loop
    insert into drawn select pg_temp.ask(2, 506) ->> 'digits';
    perform pg_temp.ends_in(506, -60);
  end loop;
end $$;
select is((select concat_ws(' ', count(digits), count(distinct digits), count(*) filter (where digits::integer % 2 = 0)) from drawn), '40 40 0',
          'digits that somebody has, or had a minute ago, are never given');
delete from private.reward_digits where reward_id in (pg_temp.uid(506), pg_temp.uid(507));

-- The counter -----------------------------------------------------------------------------------------------------
create temp table b as select pg_temp.ask(1, 502) ->> 'digits' as digits;
create temp table t as select pg_temp.type_in('tok-272-2', (select digits from b)) as j;
select is((select concat_ws('|', j ->> 'status', j -> 'customer' ->> 'display_name', j -> 'card' ->> 'rewards_ready', j ->> 'reward_id', j ->> 'already_recorded') from t),
          'ok|Sara Khan|2|' || pg_temp.uid(502) || '|false', 'the digits open who it is, the card and that reward, at any café of the brand');
select is((select j ->> 'payload' from t), pg_temp.pass(1001), 'with the pass of the phone that shows them');
select is((select j - 'payload' - 'reward_id' from t), pg_temp.act(0, format('select public.staff_scan(%L, %L)', 'tok-272-2', pg_temp.pass(1001)))::jsonb,
          'the rest is what a scan answers');
select is(pg_temp.type_in('tok-272-3', (select digits from b)) ->> 'status', 'wrong_digits', 'not at another brand');
-- Two counters with the same digits, and a third with the scanned code.
create temp table u as select pg_temp.type_in('tok-272-1', (select digits from b)) as j;
select is(pg_temp.redeem('tok-272-1', (select j ->> 'payload' from u), 502), 'redeemed', 'the first tap redeems');
select is(pg_temp.redeem('tok-272-2', (select j ->> 'payload' from t), 502), 'already_redeemed', 'the second counter does not');
select is(pg_temp.redeem('tok-272-2', pg_temp.pass(1001), 502), 'already_redeemed', 'nor does the code scanned at that moment');
select is(pg_temp.type_in('tok-272-2', (select digits from b)) ->> 'status', 'wrong_digits', 'the digits go with the reward');
select is(pg_temp.ask(1, 502) ->> 'status', 'none', 'and the phone gets no more of them');

-- "Add instead", and the order that filled the card seconds ago.
create temp table c as select pg_temp.type_in('tok-272-1', pg_temp.ask(1, 501) ->> 'digits') as j;
select is(pg_temp.act(0, format('select public.staff_record_visit(%L, %L, 2)', 'tok-272-1', (select j ->> 'payload' from c)))::jsonb ->> 'status',
          'recorded', 'drinks can be added instead');
select is(pg_temp.act(0, format('select public.staff_record_visit(%L, %L, 2)', 'tok-272-1', (select j ->> 'payload' from c)))::jsonb ->> 'repeat',
          'true', 'once');
create temp table d as select pg_temp.type_in('tok-272-1', pg_temp.ask(1, 501) ->> 'digits') as j;
select is((select j ->> 'payload' || ' ' || (j ->> 'already_recorded') from d), pg_temp.pass(1001, 1) || ' false',
          'straight after an order the digits open the reward, not that order');
select is(pg_temp.redeem('tok-272-1', (select j ->> 'payload' from d), 501), 'redeemed', 'and it can be redeemed');

-- Gone with the reward or the phone ---------------------------------------------------------------------------------
create temp table e as select pg_temp.ask(2, 506) ->> 'digits' as digits;
update public.rewards set voided_at = now() where id = pg_temp.uid(506);
select is(pg_temp.type_in('tok-272-1', (select digits from e)) ->> 'status', 'wrong_digits', 'gone when the order is undone');
update public.rewards set voided_at = null, expires_at = now() where id = pg_temp.uid(506);
select is(pg_temp.type_in('tok-272-1', (select digits from e)) ->> 'status', 'wrong_digits', 'gone when the reward ends');
update public.rewards set expires_at = now() + interval '1 day' where id = pg_temp.uid(506);
update public.devices set revoked_at = now() where id = pg_temp.uid(1002);
select is(pg_temp.type_in('tok-272-1', (select digits from e)) ->> 'status', 'wrong_digits', 'gone when they sign in on a new phone');
update public.devices set revoked_at = null where id = pg_temp.uid(1002);
select pg_temp.ends_in(506, 0);
select is(pg_temp.type_in('tok-272-1', (select digits from e)) ->> 'status', 'wrong_digits', 'gone when their 2 minutes are over');

-- Wrong tries -------------------------------------------------------------------------------------------------------
delete from private.digit_tries;
create temp table g as select pg_temp.ask(3, 507) ->> 'digits' as digits;
create temp table bad as select lpad(((digits::integer + n) % 10000)::text, 4, '0') as digits from g, generate_series(1, 9) n;
select is((select string_agg(distinct pg_temp.type_in('tok-272-1', digits)::text, ',') from bad), '{"status": "wrong_digits"}', 'nothing but wrong digits is said');
select is(pg_temp.type_in('tok-272-1', (select digits from g)) ->> 'status', 'ok', 'good ones work after 9 wrong ones');
select is(pg_temp.type_in('tok-272-1', null) ->> 'status', 'wrong_digits', 'no digits count as wrong ones');
select is(pg_temp.type_in('tok-272-1', (select digits from g)),
          jsonb_build_object('status', 'wait', 'try_again_at', now() + interval '15 minutes'), 'after 10 the counter phone waits, with good ones too');
select is(pg_temp.wrong(), 10::bigint, 'waiting is not a try');
select is(pg_temp.type_in('tok-272-2', (select digits from g)) ->> 'status', 'ok', 'another counter phone does not');
select is(pg_temp.redeem('tok-272-1', pg_temp.pass(1003), 507), 'redeemed', 'and a scan works all the while');
update private.digit_tries set tried_at = now() - interval '15 minutes' where id = (select min(id) from private.digit_tries);
select is(pg_temp.type_in('tok-272-1', '0000') ->> 'status', 'wrong_digits', 'the wait ends 15 minutes after the first of the ten');
select is(pg_temp.act(0, $$select public.staff_scan_digits('no such shift', '1234')$$), 'CF003', 'a shift that has ended is told so');

-- Ended rows go -----------------------------------------------------------------------------------------------------
select pg_temp.ends_in(507, -599);
select private.clean_reward_digits();
select is((select count(*) from private.reward_digits where reward_id = pg_temp.uid(507)), 1::bigint, 'ended digits rest for 10 minutes');
select pg_temp.ends_in(507, -600);
update private.digit_tries set tried_at = now() - interval '15 minutes';
select private.clean_reward_digits();
select is((select count(*) from private.reward_digits where reward_id = pg_temp.uid(507)) + pg_temp.wrong(), 0::bigint, 'then they go, and old tries too');
select is((select concat_ws(' | ', j.schedule, j.command, j.active) from cron.job j where j.jobname = 'commotion-reward-digits'),
          '*/10 * * * * | select private.clean_reward_digits() | t', 'every 10 minutes');

-- Closed ------------------------------------------------------------------------------------------------------------
select is((select string_agg(pg_temp.act(n, q), ',') from unnest(array[0, 1]) n, unnest(array[
             'select count(*) from private.reward_digits', 'select count(*) from private.digit_tries', 'select private.clean_reward_digits()']) q),
          '42501,42501,42501,42501,42501,42501', 'nobody reads the tables or runs the job');
select is(pg_temp.act(0, format('select public.my_reward_digits(%L, %L)', pg_temp.uid(501), pg_temp.uid(1001))), '42501', 'signed out there are no digits to ask for');

select * from finish();
rollback;
