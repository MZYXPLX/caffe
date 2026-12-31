-- What a scan says of the last hour at this café (20270128160000_scan_last_visit.sql): the newest visit and the rewards
-- redeemed, so that a counter phone whose try got no answer goes by the visit and not by the number of punches. Also that
-- it says nothing of other cafés, of other people or of last week, and that the rest of the answer is as it was. Names are
-- invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b2760000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.as_counter(q text) returns jsonb language plpgsql as $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  execute q into r;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- The code person n's phone shows, step windows from now.
create function pg_temp.pass(n integer, step integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.uid(1000 + n)
$$;
create function pg_temp.scan(n integer, cafe integer default 1, step integer default 1) returns jsonb language sql as $$
  select pg_temp.as_counter(format('select public.staff_scan(%L, %L)', 'tok-276-' || cafe, pg_temp.pass(n, step)))
$$;
create function pg_temp.add(n integer, drinks integer, step integer, cafe integer default 1) returns jsonb language sql as $$
  select pg_temp.as_counter(format('select public.staff_record_visit(%L, %L, %s)', 'tok-276-' || cafe, pg_temp.pass(n, step), drinks))
$$;
-- "4, 2 drinks": the punches on the card and the last visit.
create function pg_temp.says(s jsonb) returns text language sql as $$
  select concat_ws(', ', s -> 'card' ->> 'punches', coalesce((s -> 'last_visit' ->> 'drinks') || ' drinks', 'no visit'))
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '9230276000' || lpad(n::text, 2, '0') from generate_series(1, 4) n;
update public.users set display_name = 'Sara Khan' where id = pg_temp.uid(1);
insert into public.devices (id, user_id, platform) select pg_temp.uid(1000 + n), pg_temp.uid(n), 'android' from generate_series(1, 4) n;
insert into private.device_secrets (device_id, totp_secret)
select d.id, extensions.gen_random_bytes(20) from public.devices d where d.id::text like 'b2760000%';
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Chain Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.uid(200 + n), pg_temp.uid(101), 'Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live' from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista ' || n, 'barista' from generate_series(1, 2) n;
insert into public.counter_devices (id, cafe_id) select pg_temp.uid(400 + n), pg_temp.uid(200 + n) from generate_series(1, 2) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-276-' || n), pg_temp.uid(400 + n), pg_temp.uid(200 + n), pg_temp.uid(300 + n), now(), now() + interval '12 hours'
  from generate_series(1, 2) n;
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(2));

-- The newest visit here ------------------------------------------------------------------------------------------
select is(pg_temp.scan(1) -> 'last_visit', 'null'::jsonb, 'nobody was here yet');
select is(pg_temp.scan(1) -> 'redeemed_rewards', '[]'::jsonb, 'and redeemed nothing');

-- An Add lands and its answer is lost. The punch goes to a friend: the number is as before, the visit is there.
create temp table seen as select pg_temp.scan(1) as before;
create temp table visit as select (pg_temp.add(1, 1, 0) ->> 'visit_id')::uuid as id;
select is(pg_temp.says(pg_temp.scan(1)), '1, 1 drinks', 'one drink');
grant select on visit to public;
do $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.share_punches((select id from visit), jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(2), 'punches', 1)), '{}', gen_random_uuid());
  perform set_config('role', 'postgres', true);
end $$;
select is(pg_temp.scan(1) #> '{card,punches}', (select before #> '{card,punches}' from seen), 'the punch went to a friend: the card says the same as before it');
select is(pg_temp.says(pg_temp.scan(1)), '0, 1 drinks', 'and the visit says that it was added');
select is(pg_temp.says(pg_temp.scan(2)), '1, no visit', 'the friend was not here');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.scan(1) -> 'last_visit') k), array['at', 'drinks'], 'when and how many, and nothing else of it');
select is((pg_temp.scan(1) #>> '{last_visit,at}')::timestamptz, (select created_at from public.visits where id = (select id from visit)), 'its own time');

select is(pg_temp.scan(1, 2) -> 'last_visit', 'null'::jsonb, 'the other café of the chain is told nothing of it');
select is(pg_temp.scan(3) -> 'last_visit', 'null'::jsonb, 'nor is anybody else''s scan');

-- The newest of two, and what was undone does not count.
update public.visits set created_at = now() - interval '20 minutes' where id = (select id from visit);
create temp table second as select (pg_temp.add(1, 3, -1) ->> 'visit_id')::uuid as id;
select is(pg_temp.says(pg_temp.scan(1)), '3, 3 drinks', 'the newest one');
select is(pg_temp.as_counter(format('select public.staff_undo_visit(%L, %L)', 'tok-276-1', (select id from second))) ->> 'status', 'undone', 'it is undone');
select is(pg_temp.says(pg_temp.scan(1)), '0, 1 drinks', 'the one before it again');
update public.visits set created_at = now() - interval '61 minutes' where id = (select id from visit);
select is(pg_temp.scan(1) -> 'last_visit', 'null'::jsonb, 'an hour later nothing is said of it');

-- What was redeemed here -----------------------------------------------------------------------------------------
insert into public.rewards (id, user_id, brand_id, cafe_id, reward_text, expires_at, created_at)
select pg_temp.uid(500 + n), pg_temp.uid(3), pg_temp.uid(101), pg_temp.uid(201), '6 punches = 1 free drink', now() + interval '30 days', now() - interval '3 days'
  from generate_series(1, 3) n;
select is(pg_temp.as_counter(format('select public.staff_redeem_reward(%L, %L, %L)', 'tok-276-1', pg_temp.pass(3), pg_temp.uid(501))) ->> 'status', 'redeemed', 'one is redeemed here');
select is(pg_temp.as_counter(format('select public.staff_redeem_reward(%L, %L, %L)', 'tok-276-2', pg_temp.pass(3), pg_temp.uid(502))) ->> 'status', 'redeemed', 'one at the other café');
update public.rewards set voided_at = now() where id = pg_temp.uid(503);
select is(pg_temp.scan(3) -> 'redeemed_rewards', jsonb_build_array(pg_temp.uid(501)), 'the one redeemed here, and not the one that was taken back');
select is(pg_temp.scan(3) #> '{card,rewards}', '[]'::jsonb, 'none of the three is on the card');
select is(pg_temp.scan(1) -> 'redeemed_rewards', '[]'::jsonb, 'nothing of it for another customer');
update public.rewards set redeemed_at = now() - interval '61 minutes' where id = pg_temp.uid(501);
select is(pg_temp.scan(3) -> 'redeemed_rewards', '[]'::jsonb, 'nor an hour later');

-- The rest of the answer, for apps that know neither --------------------------------------------------------------
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.scan(1)) k),
  array['already_recorded', 'card', 'customer', 'events', 'first_visit', 'is_staff_here', 'last_visit', 'max_drinks', 'member_since', 'new_card_slots', 'phone_masked', 'redeemed_rewards', 'status', 'xp_drinks_left'],
  'the answer is what it was, and these two');
select is((select string_agg(r, ', ' order by r) from unnest(array['anon', 'authenticated', 'service_role']) r where has_function_privilege(r, 'public.staff_scan(text, text)', 'execute')),
  'anon, authenticated, service_role', 'who may call it is as it was');

select * from finish();
rollback;
