-- The world of the journeys (350 to 355): that of the hangouts, and a counter at café 2, Copper Pot, whose card has 6 cups.
-- Its owner is person 39, who made the counter phone's code on their own phone. Barista 1 has the PIN 2222, barista 2 3333,
-- the owner is number 3 with 1111. Persons 1 to 9 have a phone with a code. Names are invented.
\ir hangouts_world.inc

insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.uid(301), pg_temp.uid(202), null, 'Barista One', 'barista'), (pg_temp.uid(302), pg_temp.uid(202), null, 'Barista Two', 'barista'),
  (pg_temp.uid(303), pg_temp.uid(202), pg_temp.uid(39), 'The Owner', 'owner');
-- As the Commotion team's server does it.
create function pg_temp.pin(n integer, p_pin text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
  perform public.set_staff_pin(pg_temp.uid(300 + n), p_pin);
end $$;
select pg_temp.pin(1, '2222'), pg_temp.pin(2, '3333'), pg_temp.pin(3, '1111');
create temporary table counter as
select pg_temp.act(0, format('select to_jsonb(x) from public.use_counter_code(%L) x',
         pg_temp.act(39, format('select public.make_counter_code(%L)', pg_temp.uid(202)))::jsonb ->> 'code'))::jsonb ->> 'counter_secret' as secret;
create temporary table phones as
select n, pg_temp.act(n, 'select to_jsonb(x) from public.register_device_on_sign_in(''android'') x')::jsonb ->> 'device_id' as device from generate_series(1, 9) n;

-- The counter phone, on which nobody is signed in. A shift starts with a PIN; what follows is done by whoever started last.
create temporary table shift (id serial, token text);
create function pg_temp.starts(n integer, p_pin text) returns text language plpgsql as $$
declare
  r text := pg_temp.act(0, format('select to_jsonb(x) from public.counter_unlock(%L, %L, %L) x', (select secret from counter), pg_temp.uid(300 + n), p_pin));
begin
  if r not like '{%' then return r; end if;
  if r::jsonb ->> 'status' = 'ok' then insert into shift (token) values (r::jsonb ->> 'shift_token'); end if;
  return concat_ws(' ', r::jsonb ->> 'status', r::jsonb ->> 'attempts_left');
end $$;
create function pg_temp.token() returns text language sql as $$ select token from shift order by id desc limit 1 $$;
-- The code on the phone of person n now, or that many windows of 30 seconds ago.
create function pg_temp.pass(n integer, ago integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()) - ago)
    from private.device_secrets s join phones p on p.device = s.device_id::text where p.n = pass.n
$$;
-- Everything happens at one moment: what was scanned is put into the past instead, so that the phone shows another code.
create function pg_temp.next_code() returns void language sql as $$
  update public.visits v set code_window = v.code_window - 1000, created_at = v.created_at - interval '1 minute'
$$;
-- "ok 4/6 +1": what the counter says, and the card and the rewards ready that it shows.
create function pg_temp.says(r text) returns text language sql as $$
  select case when r like '{%' then concat_ws(' ', r::jsonb ->> 'status', (r::jsonb #>> '{card,punches}') || '/' || (r::jsonb #>> '{card,slots}'),
                                              '+' || nullif(r::jsonb #>> '{card,rewards_ready}', '0'), case when (r::jsonb ->> 'already_recorded')::boolean then 'again' end)
              else coalesce(r, 'null') end
$$;
create function pg_temp.scan(n integer, ago integer default 0) returns text language sql as $$
  select pg_temp.says(pg_temp.act(0, format('select public.staff_scan(%L, %L)', pg_temp.token(), pg_temp.pass(n, ago))))
$$;
create function pg_temp.add(n integer, drinks integer) returns text language sql as $$
  select pg_temp.says(pg_temp.act(0, format('select public.staff_record_visit(%L, %L, %L)', pg_temp.token(), pg_temp.pass(n), drinks)))
$$;
create function pg_temp.visit(n integer) returns uuid language sql as $$ select v.id from public.visits v where v.user_id = pg_temp.uid(n) order by v.created_at desc, v.code_window desc limit 1 $$;
create function pg_temp.undo(n integer) returns text language sql as $$
  select pg_temp.says(pg_temp.act(0, format('select public.staff_undo_visit(%L, %L)', pg_temp.token(), pg_temp.visit(n))))
$$;
-- The free drink of person n that waits the longest, and the counter giving it.
create function pg_temp.drink(n integer) returns uuid language sql as $$
  select r.id from public.rewards r where r.user_id = pg_temp.uid(n) and r.redeemed_at is null and r.voided_at is null order by r.created_at, r.id limit 1
$$;
create function pg_temp.gives(n integer, reward uuid) returns text language sql as $$
  select pg_temp.says(pg_temp.act(0, format('select public.staff_redeem_reward(%L, %L, %L)', pg_temp.token(), pg_temp.pass(n), reward)))
$$;
-- What the app of person n reads: the card, and the free drinks that wait.
create function pg_temp.wallet(n integer) returns text language sql as $$
  select coalesce(pg_temp.act(n, 'select string_agg(c.punches || coalesce(''/'' || c.slots, ''''), '', '') from public.cards c'), 'no card') || ', '
      || pg_temp.act(n, 'select count(*) from public.rewards r where r.redeemed_at is null and r.voided_at is null') || ' waiting'
$$;
