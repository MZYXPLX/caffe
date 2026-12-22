-- The admin's review reports and challenges pages: who may read, how reports stand together, both
-- answers, and how many people finished a challenge. now() stands still in a test.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('30000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c3000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.rev(n integer) returns uuid language sql immutable as $$
  select ('e3000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.rep(n integer) returns uuid language sql immutable as $$
  select ('a3000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- The entries of this test's own café in one of the two lists.
create function pg_temp.reports(p_list text) returns setof jsonb language sql as $$
  select x from jsonb_array_elements(public.team_review_reports() -> p_list) x
   where x ->> 'cafe' = 'Team Page Café'
$$;
create function pg_temp.challenges() returns setof jsonb language sql as $$
  select x from jsonb_array_elements(public.team_challenges()) x where x ->> 'city' = 'Teampur'
$$;

-- Fixtures, all invented. People 1 to 3 wrote a review each, 4 and 5 reported, 9 is on the team.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230030000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;
update public.users set display_name = v.name
  from (values (1, 'Asad Khan'), (2, 'Beena Shah'), (3, 'Careem Butt'), (9, 'Team Person')) v(n, name)
 where id = pg_temp.uid(v.n);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text)
values ('b3000000-0000-4000-8000-000000000001', 'Team Page Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status)
values (pg_temp.cafe(1), 'b3000000-0000-4000-8000-000000000001', 'Team Page Café',
        extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'Teampur', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role)
values ('f3000000-0000-4000-8000-000000000001', pg_temp.cafe(1), 'Barista', 'barista');
insert into public.visits (id, user_id, cafe_id, staff_id, drinks, method, created_at)
select pg_temp.rev(n), pg_temp.uid(n), pg_temp.cafe(1), 'f3000000-0000-4000-8000-000000000001', 1,
       'phone', now() - interval '9 days'
  from generate_series(1, 3) n;
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, body, created_at, edited_at)
select pg_temp.rev(n), pg_temp.cafe(1), pg_temp.uid(n), pg_temp.rev(n), now() - interval '9 days', n,
       'Review ' || n, now() - interval '8 days', now() - interval '8 days'
  from generate_series(1, 3) n;
-- Review 1: a customer and the café. Review 2: late. Review 3: due last.
insert into public.review_reports (id, review_id, reporter_id, source, reason, note, created_at, answer_by)
values
  (pg_temp.rep(1), pg_temp.rev(1), pg_temp.uid(4), 'customer', 'Fake or spam', 'Seen twice',
   now() - interval '2 days', now() + interval '1 day'),
  (pg_temp.rep(2), pg_temp.rev(1), null, 'cafe', 'Shares private details', '',
   now() - interval '1 day', now() + interval '2 days'),
  (pg_temp.rep(3), pg_temp.rev(2), pg_temp.uid(4), 'customer', 'Something else', '',
   now() - interval '4 days', now() - interval '1 day'),
  (pg_temp.rep(4), pg_temp.rev(3), pg_temp.uid(4), 'customer', 'Something else', '',
   now(), now() + interval '3 days');

-- Only the team.
select ok(not has_function_privilege('anon', 'public.team_review_reports()', 'execute'), 'signed out: no reports');
select ok(not has_function_privilege('anon', 'public.team_dismiss_reports(uuid[])', 'execute'), 'signed out: no dismissing');
select ok(not has_function_privilege('anon', 'public.team_challenges()', 'execute'), 'signed out: no challenges list');
select pg_temp.login(1);
select throws_ok($$ select public.team_review_reports() $$, '42501', null, 'a customer cannot read the reports');
select throws_ok($$ select public.team_dismiss_reports(array[pg_temp.rep(1)]) $$, '42501', null, 'nor dismiss one');
select throws_ok($$ select public.team_challenges() $$, '42501', null, 'nor read the team''s challenges list');

-- The queue.
select pg_temp.login(9);
select results_eq($$ select x ->> 'body' from pg_temp.reports('open') x $$,
  array['Review 2', 'Review 1', 'Review 3'], 'one entry per review, the one due soonest first');
select is((select x - 'reports' from pg_temp.reports('open') x where x ->> 'body' = 'Review 1'),
  jsonb_build_object('review_id', pg_temp.rev(1), 'answer_by', now() + interval '1 day',
    'cafe', 'Team Page Café', 'area', 'Test Area', 'writer', 'Asad Khan', 'stars', 1,
    'body', 'Review 1', 'created_at', now() - interval '8 days', 'edited_at', now() - interval '8 days'),
  'the review as customers see it, due by its first report');
select results_eq($$ select y ->> 'source', y ->> 'reason', y ->> 'note'
    from pg_temp.reports('open') x, jsonb_array_elements(x -> 'reports') y where x ->> 'body' = 'Review 1' $$,
  $$ values ('customer', 'Fake or spam', 'Seen twice'), ('cafe', 'Shares private details', '') $$,
  'both reports stand together');
select ok(not public.team_review_reports()::text like '%' || pg_temp.uid(4) || '%', 'no account id of who reported');
select is((select count(*) from pg_temp.reports('answered')), 0::bigint, 'nothing answered yet');

-- Dismiss.
select throws_ok($$ select public.team_dismiss_reports('{}') $$, '22023', null, 'dismissing needs a report');
select throws_ok($$ select public.team_dismiss_reports(null) $$, '22023', null, 'null is no report either');
select throws_ok($$ select public.team_dismiss_reports(array[gen_random_uuid()]) $$, 'P0002', null, 'no such report');
select is(public.team_dismiss_reports(array[pg_temp.rep(1)]), 1, 'dismisses only the report given');
select is((select jsonb_array_length(x -> 'reports') from pg_temp.reports('open') x where x ->> 'body' = 'Review 1'),
  1, 'one that came in meanwhile stays open');
select is(public.team_dismiss_reports(array[pg_temp.rep(1), pg_temp.rep(2)]), 1, 'an answered report keeps its answer');
select is((select removed_at from public.reviews where id = pg_temp.rev(1)), null, 'the review stays');

-- Remove, with what was there before.
select is(public.team_remove_review(pg_temp.rev(2)) -> 'reports_closed', '1'::jsonb, 'removing answers its reports');
select results_eq($$ select x ->> 'body' from pg_temp.reports('open') x $$, array['Review 3'], 'both leave the queue');
select results_eq($$ select x ->> 'body', x ->> 'status', x ->> 'resolved_by', (x ->> 'resolved_at')::timestamptz
    from pg_temp.reports('answered') x order by 1, 2 $$,
  $$ values ('Review 1', 'dismissed', 'Team Person', now()), ('Review 1', 'dismissed', 'Team Person', now()),
            ('Review 2', 'removed', 'Team Person', now()) $$, 'answered: what, who and when');
select pg_temp.login(2);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 1) $$, 'CF023', null,
  'the writer of a removed review cannot post it again');

-- Challenges.
select pg_temp.login(9);
select is((select count(*) from pg_temp.challenges()), 0::bigint, 'no challenges yet');
select lives_ok($$ select public.create_challenge('Teampur', 'early', '{"goal": 1, "before_minutes": 600}',
  'Now', 'Now', 40) $$, 'one this month');
select lives_ok($$ select public.create_challenge('Teampur', 'new_cafes', '{"goal": 3}', 'Next', 'Next', 60,
  (date_trunc('month', now() at time zone 'Asia/Karachi') + interval '1 month') at time zone 'Asia/Karachi') $$,
  'one next month');
select set_config('role', 'postgres', true);
insert into public.challenge_progress (user_id, challenge_id, done, completed_at, xp_paid)
select pg_temp.uid(n), h.id, 1, case when n < 3 then now() end, case when n < 3 then 40 else 0 end
  from public.challenges h join public.seasons s on s.id = h.season_id, generate_series(1, 3) n
 where s.city = 'Teampur' and h.title = 'Now';
-- A month that is over stays out.
insert into public.seasons (city, starts_at, ends_at)
values ('Teampur', now() - interval '80 days', now() - interval '50 days');
insert into public.challenges (season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select id, 'new_cafes', '{"goal": 1}', 'Over', 'Over', 10, starts_at, ends_at
  from public.seasons where city = 'Teampur' and ends_at < now();
select pg_temp.login(9);
select results_eq($$ select x ->> 'title', (x ->> 'finished')::int, (x ->> 'before_minutes')::int, (x ->> 'active')::boolean
    from pg_temp.challenges() x $$,
  $$ values ('Now', 2, 600, true), ('Next', 0, null::int, true) $$,
  'this month and the next, with who finished counted, not who started');
select public.set_challenge_active((select (x ->> 'id')::uuid from pg_temp.challenges() x where x ->> 'title' = 'Now'), false);
select is((select x -> 'active' from pg_temp.challenges() x where x ->> 'title' = 'Now'), 'false'::jsonb,
  'one switched off stays in the list');

select * from finish();
rollback;
