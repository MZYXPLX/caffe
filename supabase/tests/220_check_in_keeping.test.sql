-- What becomes of check-ins: deleted after 30 days, flags for bursts that never say where, and an account that is
-- deleted, put back or erased (20270123100000, 20270123120000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('22000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    r := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  return coalesce(r, 'null');
end $$;
-- Midnight in Lahore, so many days ago.
create function pg_temp.day(p_ago integer) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') - make_interval(days => p_ago)) at time zone 'Asia/Karachi'
$$;
-- Person n at so many cafés, one every so many minutes, from a moment on.
create function pg_temp.tour(n integer, p_from timestamptz, p_cafes integer, p_minutes integer) returns void language sql as $$
  insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, counted)
  select pg_temp.uid(n), gen_random_uuid(), pg_temp.uid(200 + c), p_from + make_interval(mins => p_minutes * (c - 1)),
         p_from + make_interval(mins => p_minutes * (c - 1)) + interval '2 hours', p_from + make_interval(mins => p_minutes * (c - 1)), true
    from generate_series(1, p_cafes) c
$$;
create function pg_temp.flags() returns text language sql as $$
  select string_agg(right(f.user_id::text, 2)::integer || ' ' || f.detail::text, ', ' order by f.user_id) from public.flags f where f.kind = 'check_in_burst' and f.status = 'open'
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300220' || lpad(n::text, 4, '0') from generate_series(1, 12) n;
update public.users set display_name = 'Sana Tariq' where id = pg_temp.uid(1);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.cafes (id, name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), 'Keep Café ' || n, extensions.st_point(31, 31, 4326)::extensions.geography, 'Keep Area', 'Keepville', 'live', false
  from generate_series(1, 6) n;

-- ---------------------------------------------------------------------------
-- Bursts
-- ---------------------------------------------------------------------------
select pg_temp.tour(1, pg_temp.day(1) + interval '10 hours', 5, 30);       -- 5 in exactly 2 hours, yesterday
select pg_temp.tour(2, pg_temp.day(1) + interval '10 hours', 5, 31);       -- 5 in a little more
select pg_temp.tour(3, pg_temp.day(d) + interval '9 hours', 5, 120) from unnest(array[1, 3, 7]) d;  -- 5 a day on 3 days
select pg_temp.tour(4, pg_temp.day(d) + interval '9 hours', 5, 120) from unnest(array[1, 3, 8]) d;  -- the third is too long ago
select pg_temp.tour(5, pg_temp.day(d) + interval '9 hours', 4, 1) from generate_series(1, 7) d;     -- 4 a day all week
select pg_temp.tour(6, pg_temp.day(0), 5, 0);                               -- 5 at once, today: tonight's run says nothing of today
select pg_temp.tour(7, pg_temp.day(1) - interval '1 hour', 5, 20);          -- 5 in 2 hours over midnight
select is((select concat_ws(' ', s.step, s.error) from private.daily_step('find_check_in_flags') s), 'find_check_in_flags', 'the nightly step goes well');
select is(pg_temp.flags(), '1 {"days": 1, "cafes": 5, "hours": 2}, 3 {"days": 3, "cafes": 2, "hours": 2}, 7 {"days": 0, "cafes": 5, "hours": 2}',
  '5 cafés within 2 hours, or 5 a day on 3 of 7 days, and nobody else');
select private.find_check_in_flags();
select is((select count(*) from public.flags f where f.kind = 'check_in_burst'), 3::bigint, 'a second run adds none');
select is(pg_temp.act(6, format('select (public.check_in(%L, %L)) ->> ''on''', pg_temp.uid(201), pg_temp.uid(1001))), 'true', 'a flag or a burst refuses nothing');

-- The team reads who and how many, and never where.
create temporary table seen as select pg_temp.act(9, 'select public.team_flags()') as flags;
select is((select jsonb_path_query_first(s.flags::jsonb, '$.open[*] ? (@.customer == "Sana")') - array['id', 'created_at'] from seen s),
  '{"kind": "check_in_burst", "status": "open", "detail": {"days": 1, "cafes": 5, "hours": 2}, "cafe": null, "barista": null, "customer": "Sana", "event": null, "undone": false, "note": null, "resolved_at": null, "resolved_by": null}'::jsonb,
  'the flag: a first name and numbers');
select ok((select s.flags not like '%Keep Café%' and s.flags not like '%' || pg_temp.uid(201) || '%' from seen s), 'no café in any of them');
select is(pg_temp.act(9, 'select count(*) from private.check_ins'), '42501', 'nor can the team read the check-ins');

-- After an answer only what comes after it counts.
select is(pg_temp.act(9, format('select public.team_answer_flag(%L, ''dismissed'')', f.id)), '', 'the team answers')
  from public.flags f where f.kind = 'check_in_burst' and f.user_id = pg_temp.uid(1);
select private.find_check_in_flags();
select is((select count(*) from public.flags f where f.user_id = pg_temp.uid(1)), 1::bigint, 'the same days are not flagged again');

-- ---------------------------------------------------------------------------
-- After 30 days
-- ---------------------------------------------------------------------------
delete from private.check_ins;
select pg_temp.tour(8, now() - interval '30 days', 1, 0), pg_temp.tour(10, pg_temp.day(30) - interval '1 second', 1, 0), pg_temp.tour(11, now() - interval '90 days', 3, 5);
select is((select concat_ws(' ', s.step, s.error) from private.daily_step('old_check_ins') s), 'old_check_ins', 'the nightly step goes well');
select is((select string_agg(right(k.user_id::text, 2), ' ') from private.check_ins k), '08', 'a day that is more than 30 days back is gone, the rest is not');

-- ---------------------------------------------------------------------------
-- The account goes
-- ---------------------------------------------------------------------------
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(2));
delete from private.check_ins;
select pg_temp.tour(1, now() - interval '3 days', 2, 10);
select pg_temp.act(1, format('select public.check_in(%L, %L)', pg_temp.uid(203), pg_temp.uid(1002)));
select pg_temp.act(1, format('select public.share_check_in(%L, true, 1)', pg_temp.uid(1002)));
select is(jsonb_array_length(pg_temp.act(2, 'select public.friends_at_cafes()')::jsonb -> 'friends'), 1, 'a friend sees her');
select private.archive_account(pg_temp.uid(1));
select is((select count(*) || ' ' || count(k.user_id) || ' ' || count(k.share) || ' ' || count(*) filter (where k.left_at is null) from private.check_ins k), '3 0 0 0',
  'her check-ins stay as numbers: no name, no answer, and none is on');
select is((select concat_ws(' ', a.data ? 'private.check_ins', a.data::text like '%' || pg_temp.uid(203) || '%', a.links::text like '%check_ins%')
             from private.archived_accounts a where a.user_id = pg_temp.uid(1)), 'f f f', 'and what is kept of the account does not say where she was');
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(1))), '[]'::jsonb, 'put back within the 30 days, nothing is missing');
select is(jsonb_array_length(pg_temp.act(2, 'select public.my_friends()')::jsonb -> 'friends'), 1, 'they are friends again');
select is(jsonb_array_length(pg_temp.act(2, 'select public.friends_at_cafes()')::jsonb -> 'friends'), 0, 'and she is nowhere, although two hours are not over');
select is(pg_temp.act(1, 'select public.my_check_in()'), 'null', 'for herself too');
-- The sign-in deleted by hand, without the archive.
select pg_temp.tour(12, now() - interval '3 days', 1, 0);
select lives_ok(format('delete from auth.users where id = %L', pg_temp.uid(12)), 'an account deleted any other way');
select is((select count(*) from private.check_ins k where k.user_id is null), 4::bigint, 'leaves a number too');

select ok(not has_function_privilege('authenticated', f, 'execute'), f || ' is not for the app')
  from unnest(array['private.find_check_in_flags(timestamptz)', 'private.delete_old_check_ins()']) f;

-- ---------------------------------------------------------------------------
-- A search that breaks takes no other flag with it
-- ---------------------------------------------------------------------------
create or replace function private.find_check_in_flags(p_at timestamptz default now()) returns void language plpgsql as $$
begin
  raise exception 'broken for the test';
end $$;
select is((select concat_ws(' ', s.step, s.error) from private.daily_step('find_flags') s), 'find_flags', 'the other flags are looked for all the same');
select is((select concat_ws(' ', s.step, s.error) from private.daily_step('find_check_in_flags') s), 'find_check_in_flags P0001 broken for the test', 'and the log says which one broke');

select * from finish();
rollback;
