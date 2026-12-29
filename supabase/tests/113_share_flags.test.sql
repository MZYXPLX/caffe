-- The patterns in shared punches the team hears about (20261231140000_share_flags.sql), the nightly job that
-- looks for them, and the data export. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1130000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
insert into auth.users (id, phone) select pg_temp.uid(n), '92301130' || lpad(n::text, 4, '0') from generate_series(1, 40) n;
update public.users u set display_name = 'P' || lpad(n::text, 2, '0') || ' Example' from generate_series(1, 40) n where u.id = pg_temp.uid(n);
insert into public.admins (user_id) values (pg_temp.uid(40));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Flag Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
values (true, pg_temp.uid(201), pg_temp.uid(101), 'Flag Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Flag Area', 'Flagville', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.uid(301), pg_temp.uid(201), 'Barista', 'barista');
-- Only the record counts here, so the cards are left alone. d: days ago, at noon in Lahore; 0 is today.
create function pg_temp.gave(a integer, b integer, d integer, n integer default 1) returns void language sql as $$
  insert into private.punch_shares (request_id, brand_id, cafe_id, from_user, to_user, punches, created_at)
  values (gen_random_uuid(), pg_temp.uid(101), pg_temp.uid(201), pg_temp.uid(a), pg_temp.uid(b), n,
          (date_trunc('day', now() at time zone 'Asia/Karachi') - make_interval(days => d) + interval '12 hours') at time zone 'Asia/Karachi')
$$;
create function pg_temp.flags(p_kind text) returns text language sql as $$
  select coalesce(string_agg((u.n)::text || ' ' || f.detail::text, ' | ' order by u.n, f.created_at, f.id), '-')
    from public.flags f cross join lateral (select right(f.user_id::text, 2)::integer as n) u
   where f.kind = p_kind and f.status = 'open' and f.user_id::text like 'b1130000%'
$$;

-- 1 to 2 to 3 to 1, on five days.
select pg_temp.gave(1, 2, 1), pg_temp.gave(2, 3, 2), pg_temp.gave(3, 1, 3), pg_temp.gave(1, 2, 4), pg_temp.gave(2, 1, 5),
       pg_temp.gave(1, 3, 6), pg_temp.gave(3, 2, 7), pg_temp.gave(3, 1, 1);
-- 4 and 5 give to each other, on four days and today; 6 gives to 7 every day and gets nothing.
select pg_temp.gave(4, 5, d), pg_temp.gave(5, 4, d) from generate_series(0, 3) d;
select pg_temp.gave(6, 7, d) from generate_series(1, 7) d;
-- 10 is generous with many: that is no ring.
select pg_temp.gave(10, 10 + d, d), pg_temp.gave(10 + d, 10, d) from generate_series(1, 7) d;
select private.find_share_flags();
select is(pg_temp.flags('share_ring'), '1 {"days": 5, "people": 2, "punches": 6}', 'one flag for a ring, on one of its people');
select private.find_share_flags();
select is((select count(*)::int from public.flags where kind = 'share_ring' and user_id::text like 'b1130000%'), 1, 'a second run adds nothing');
update public.flags set status = 'dismissed', resolved_at = now() where kind = 'share_ring';
select private.find_share_flags();
select is(pg_temp.flags('share_ring'), '-', 'nor after the team answered it');

-- Receiving far more than one buys.
create function pg_temp.bought(p_n integer, p_drinks integer) returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
  values (pg_temp.uid(p_n), pg_temp.uid(201), pg_temp.uid(301), p_drinks, 100 + p_n, now() - interval '3 days')
$$;
select is(pg_temp.flags('share_receiver'), '-', '9 punches in a month are not many');
select pg_temp.gave(20 + d, 30, d, 2) from generate_series(1, 5) d;
select pg_temp.gave(21, 31, 9, 10), pg_temp.gave(21, 32, 9, 10), pg_temp.gave(21, 33, 40, 10), pg_temp.gave(21, 34, 0, 10), pg_temp.gave(21, 35, 9, 10);
select pg_temp.bought(30, 3), pg_temp.bought(31, 4);
update private.punch_shares set taken_back = punches, taken_back_at = now() where to_user = pg_temp.uid(35);
select private.find_share_flags();
select is(pg_temp.flags('share_receiver'), '30 {"bought": 3, "people": 5, "received": 10} | 32 {"bought": 0, "people": 1, "received": 10}',
  '10 or more in 30 days, and 3 times what they bought; not today''s, older ones or those an undo took back');
select private.find_share_flags();
select is((select count(*)::int from public.flags where kind = 'share_receiver' and user_id::text like 'b1130000%'), 2, 'a second run adds nothing');

-- The team's queue --------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(40), 'role', 'authenticated')::text, true);
select is((select jsonb_build_object('customer', f -> 'customer', 'cafe', f -> 'cafe', 'barista', f -> 'barista')
             from jsonb_array_elements(public.team_flags() -> 'open') f where f ->> 'kind' = 'share_receiver' and f ->> 'customer' = 'P30'),
  '{"customer": "P30", "cafe": null, "barista": null}'::jsonb, 'in the queue, about a person and no café');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(30), 'role', 'authenticated')::text, true);
select throws_ok('select public.team_flags()', '42501', null, 'which the person cannot read');
select set_config('request.jwt.claims', '', true);
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'flags_kind_check' and conrelid = 'public.flags'::regclass)
  ~ 'large_order.*organiser_staff.*review_burst.*same_customer.*share_kept.*share_receiver.*share_ring', 'the kinds there were are still allowed');

-- The job ------------------------------------------------------------------------------------------------------
select is((select schedule || ' ' || command from cron.job where jobname = 'commotion-share-flags'), '42 19 * * * select private.share_flags_job()', 'once a night');
select is((select step || coalesce(error, '') from private.share_flags_job()), 'find_share_flags', 'its run is in the log');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f)
  from unnest(array['anon', 'authenticated']) r,
       unnest(array['private.find_share_flags(timestamptz)', 'private.share_flags_job()', 'private.my_friends_data(uuid)']) f;

-- The export ---------------------------------------------------------------------------------------------------
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(2));
select is(private.my_friends_data(pg_temp.uid(1)) -> 'friends', jsonb_build_array(jsonb_build_object('name', 'P02', 'since', now())), 'the export has the friends');
select is((select s from jsonb_array_elements(private.my_friends_data(pg_temp.uid(31)) -> 'shared_punches') s) - 'at',
  '{"cafe": "Flag Café", "punches": 10, "taken_back": 0, "way": "received"}'::jsonb, 'and the shares');

select * from finish();
rollback;
