-- Reviews: who may write one, its limits, reading, hiding, reporting, the café's reply, the
-- team's part, account deletion and the row rules. now() stands still in a test, so the 30 day
-- edge is exact.
begin;
create extension if not exists pgtap with schema extensions;
select plan(126);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('15000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c1500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b1500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f1500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.visit(n integer, c integer, ago interval, undone boolean default false)
returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at, undone_at, undone_staff_id)
  values (pg_temp.uid(n), pg_temp.cafe(c), pg_temp.staff(c), 1,
          private.code_window(now() - ago) + c, now() - ago,
          case when undone then now() end, case when undone then pg_temp.staff(c) end)
$$;
-- The id of customer n's review of café c. Definer, so it works while signed in.
create function pg_temp.rid(n integer, c integer) returns uuid language sql security definer as $$
  select id from public.reviews where user_id = pg_temp.uid(n) and cafe_id = pg_temp.cafe(c)
$$;
-- A moment as other people are told it: noon in Lahore, that day.
create function pg_temp.day_of(p_at timestamptz) returns timestamptz language sql as $$
  select ((p_at at time zone 'Asia/Karachi')::date + time '12:00') at time zone 'Asia/Karachi'
$$;
-- The names on a page of reviews, in order.
create function pg_temp.names(j jsonb) returns text language sql as $$
  select coalesce(string_agg(split_part(x ->> 'name', ' ', 1), ',' order by n), '')
    from jsonb_array_elements(j -> 'reviews') with ordinality t(x, n)
$$;
create function pg_temp.post(n integer, c integer, s integer) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform pg_temp.login(n);
  v := public.post_review(pg_temp.cafe(c), s);
  perform set_config('role', 'postgres', true);
  return v;
end $$;

-- Fixtures, all invented. Brand 1 has cafés 1 and 2, brand 2 has 3, 4 (paused) and 5. Customer 20
-- owns café 1, 21 is a barista there, 22 left it, 23 owns café 3, 24 is on the team.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230015000' || lpad(n::text, 2, '0') from generate_series(1, 30) n;
update public.users set display_name = v.name
  from (values (1, 'Asad Khan'), (2, 'Beena Shah'), (3, 'Careem Butt'), (4, 'Dania Mir'), (5, 'Ehsan Lodhi'))
    v(n, name)
 where id = pg_temp.uid(v.n);
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.brand(1), 'Review Brand', 6, '6 punches = 1 free drink'),
  (pg_temp.brand(2), 'Other Review Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), pg_temp.brand(b), 'Review Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'Reviewpur',
       st::public.cafe_status
  from (values (1, 1, 'live'), (2, 1, 'live'), (3, 2, 'live'), (4, 2, 'paused'), (5, 2, 'live')) t(n, b, st);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id, created_at, removed_at)
select pg_temp.staff(n), pg_temp.cafe(n), 'Barista', 'barista'::public.staff_role, null::uuid, now(), null::timestamptz from generate_series(1, 5) n
union all
select pg_temp.staff(20), pg_temp.cafe(1), 'Owner', 'owner', pg_temp.uid(20), now(), null
union all
select pg_temp.staff(21), pg_temp.cafe(1), 'Other barista', 'barista', pg_temp.uid(21), now(), null
union all
select pg_temp.staff(22), pg_temp.cafe(1), 'Left', 'barista', pg_temp.uid(22), now() - interval '9 days', now()
union all
select pg_temp.staff(23), pg_temp.cafe(3), 'Owner', 'owner', pg_temp.uid(23), now(), null;
insert into public.admins (user_id) values (pg_temp.uid(24));
-- The terms step has its own tests (32): here everyone has accepted.
insert into public.review_terms_acceptances (user_id, version)
select pg_temp.uid(n), private.review_terms_version() from generate_series(1, 30) n;

-- Customers 1 to 5 visited café 1 on different days, 1 the most recently.
select pg_temp.visit(n, 1, make_interval(days => n)) from generate_series(1, 5) n;
select pg_temp.visit(1, 1, interval '6 days');
select pg_temp.visit(6, 1, interval '30 days');
select pg_temp.visit(7, 1, interval '30 days 1 second');
select pg_temp.visit(8, 1, interval '1 day', true);
select pg_temp.visit(9, 2, interval '1 day');
select pg_temp.visit(1, 4, interval '1 day');
select pg_temp.visit(n, 1, interval '1 day') from unnest(array[20, 21, 22, 24]) n;
select pg_temp.visit(21, 2, interval '1 day');
select pg_temp.visit(n, 5, interval '2 hours') from generate_series(10, 16) n;

-- ---------------------------------------------------------------------------
-- Who may write one
-- ---------------------------------------------------------------------------
select pg_temp.login(9);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF021', null, 'no visit to this café: refused, one to another of its brand does not help');
select is(public.review_draft(pg_temp.cafe(1)), '{"access": {"kind": "noVisit", "needs": "scan", "last_visit_at": null}, "mine": null}'::jsonb, 'draft: no visit');
select pg_temp.login(7);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF021', null, 'a visit a second over 30 days ago: refused');
select pg_temp.login(8);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF021', null, 'an undone visit: refused');
select pg_temp.login(6);
select lives_ok($$ select public.post_review(pg_temp.cafe(1), 2) $$, 'a visit exactly 30 days ago: allowed');
select lives_ok($$ select public.delete_my_review(pg_temp.cafe(1)) $$, 'a customer deletes their own review');
select throws_ok($$ select public.delete_my_review(pg_temp.cafe(1)) $$, 'P0002', null, 'deleting one that is not there: refused');
select pg_temp.login(20);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF022', null, 'the owner: refused');
select is(public.review_draft(pg_temp.cafe(1)) -> 'access', '{"kind": "staff"}'::jsonb, 'draft: staff');
select pg_temp.login(21);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF022', null, 'a barista with an account: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(2), 5) $$, 'CF022', null, 'a barista at another café of the brand: refused');
select pg_temp.login(22);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF022', null, 'someone who used to work there: refused');
select pg_temp.login(1);
select throws_ok($$ select public.post_review(pg_temp.cafe(4), 5) $$, 'P0002', null, 'a café that is not live: refused');
select is(public.cafe_reviews(pg_temp.cafe(4)), null, 'a café that is not live: no reviews to read');
select is(public.review_draft(pg_temp.cafe(4)), null, 'a café that is not live: no draft');

-- ---------------------------------------------------------------------------
-- Its limits, and editing
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.post_review(pg_temp.cafe(1), null) $$, '22023', null, 'stars are required');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 0) $$, '22023', null, '0 stars: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 6) $$, '22023', null, '6 stars: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, 0) $$, '22023', null, 'coffee 0: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, null, 6) $$, '22023', null, 'atmosphere 6: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, null, null, 9) $$, '22023', null, 'service 9: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, p_tags => array['Cheap']) $$, '22023', null, 'a tag not on the list: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, p_tags => array['Quiet', 'Quiet']) $$, '22023', null, 'the same tag twice: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, p_tags => array['Quiet', 'Good value', 'Plug sockets', 'Good for work']) $$, '22023', null, '4 tags: refused');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5, p_text => repeat('a', 601)) $$, '22023', null, '601 characters: refused');
select is(public.post_review(pg_temp.cafe(1), 4, 5, 3, 4, array['Quiet', 'Good value', 'Plug sockets'], ' ' || repeat('é', 600) || ' ') - 'id',
  jsonb_build_object('edited', false, 'visited_at', now() - interval '1 day', 'created_at', now(), 'edited_at', now()),
  'posted: 3 tags and 600 characters, resting on the latest visit');
reset role;
update public.reviews set created_at = now() - interval '40 days', edited_at = now() - interval '40 days',
  visited_at = now() - interval '41 days' where id = pg_temp.rid(1, 1);
select pg_temp.login(1);
select is(public.post_review(pg_temp.cafe(1), 5, p_text => 'Better now') - 'id',
  jsonb_build_object('edited', true, 'visited_at', now() - interval '1 day', 'created_at', now() - interval '40 days', 'edited_at', now()),
  'writing again edits it: written date kept, edited date and visit moved');
select is((select count(*) from public.reviews where cafe_id = pg_temp.cafe(1)), 1::bigint, 'still one review');
select is(public.review_draft(pg_temp.cafe(1)) - 'access' #- '{mine,id}',
  '{"mine": {"stars": 5, "coffee": null, "atmosphere": null, "service": null, "tags": [], "text": "Better now"}}'::jsonb,
  'draft: the review as last sent');
select is(public.review_draft(pg_temp.cafe(1)) -> 'access' ->> 'kind', 'open', 'draft: open');

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.post(2, 1, 3);
select pg_temp.post(3, 1, 1);
select pg_temp.post(4, 1, 5);
select pg_temp.post(5, 1, 3);
select pg_temp.login(20);
select is(public.owner_reply_review(pg_temp.rid(3, 1), ' Sorry about that. ') ->> 'text', 'Sorry about that.', 'the owner replies');
select pg_temp.login(5);
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1))), 'Ehsan,Asad,Beena,Careem,Dania', 'recent: own first, then by visit');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1), 'highest')), 'Ehsan,Asad,Dania,Beena,Careem', 'highest');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1), 'lowest')), 'Ehsan,Careem,Beena,Asad,Dania', 'lowest');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1), 'replies')), 'Ehsan,Careem', 'replies: own, then those with a reply');
select throws_ok($$ select public.cafe_reviews(pg_temp.cafe(1), 'best') $$, '22023', null, 'an unknown sort: refused');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1), 'recent', 2, 2)), 'Beena,Careem', 'the second page of two');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1), 'recent', 2, 5)), '', 'past the end: none');
select is(public.cafe_reviews(pg_temp.cafe(1)) - array['reviews', 'rank', 'tags'],
  jsonb_build_object('cafe_id', pg_temp.cafe(1), 'count', 5, 'rating', 3.4000, 'parts', null,
    'spread', '[2, 0, 2, 0, 1]'::jsonb, 'total', 5,
    'access', jsonb_build_object('kind', 'open', 'visited_at', now() - interval '5 days', 'checked_in', false)),
  'the summary: count, average, spread from 5 stars down, access');
select is(public.cafe_reviews(pg_temp.cafe(1)) -> 'reviews' -> 3,
  jsonb_build_object('id', pg_temp.rid(3, 1), 'name', 'Careem Butt', 'initials', 'CB',
    'visited_at', pg_temp.day_of(now() - interval '3 days'), 'checked_in', false, 'created_at', pg_temp.day_of(now()), 'edited_at', pg_temp.day_of(now()), 'stars', 1,
    'tags', '[]'::jsonb, 'text', '', 'reply', 'Sorry about that.', 'mine', false),
  'one review: name, initials, the days without an hour and the reply, and no account id');
select is(public.cafe_reviews(pg_temp.cafe(1)) -> 'reviews' -> 0 -> 'mine', 'true'::jsonb, 'own review is marked');
select is(public.cafe_reviews(pg_temp.cafe(1)) -> 'reviews' -> 0 -> 'created_at', to_jsonb(now()), 'and has its real times');

-- ---------------------------------------------------------------------------
-- Hiding a person, for yourself only
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.hide_review_author(pg_temp.rid(5, 1)) $$, 'CF024', null, 'hiding yourself: refused');
select throws_ok($$ select public.hide_review_author(gen_random_uuid()) $$, 'P0002', null, 'hiding from no review: refused');
select lives_ok($$ select public.hide_review_author(pg_temp.rid(4, 1)) $$, 'hide Dania');
select lives_ok($$ select public.hide_review_author(pg_temp.rid(4, 1)) $$, 'hiding twice is fine');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1))), 'Ehsan,Asad,Beena,Careem', 'a hidden person''s review is left out');
select is(public.cafe_reviews(pg_temp.cafe(1)) -> 'total', '4'::jsonb, 'and out of the total to page through');
select is(public.cafe_reviews(pg_temp.cafe(1)) -> 'count', '5'::jsonb, 'but still counts in the café''s score');
select is(public.review_to_report(pg_temp.rid(4, 1)), null, 'nor can it be opened to report');
select throws_ok($$ select * from public.hidden_people $$, '42501', null, 'nobody reads who hid whom');
select pg_temp.login(2);
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1))), 'Beena,Asad,Careem,Dania,Ehsan', 'other people still see it');

-- ---------------------------------------------------------------------------
-- Reports by a customer
-- ---------------------------------------------------------------------------
select is(public.review_to_report(pg_temp.rid(1, 1)),
  jsonb_build_object('id', pg_temp.rid(1, 1), 'cafe_id', pg_temp.cafe(1), 'cafe_name', 'Review Café 1',
    'author', 'Asad Khan', 'visited_at', pg_temp.day_of(now() - interval '1 day'), 'mine', false), 'what the report is about');
select throws_ok($$ select public.report_review(pg_temp.rid(2, 1), 'Fake or spam') $$, 'CF024', null, 'reporting your own: refused');
select throws_ok($$ select public.report_review(pg_temp.rid(1, 1), 'I disagree') $$, '22023', null, 'a reason not on the list: refused');
select throws_ok($$ select public.report_review(pg_temp.rid(1, 1), 'Not about a visit to my café') $$, '22023', null, 'the café''s own reason: refused');
select throws_ok($$ select public.report_review(pg_temp.rid(1, 1), 'Fake or spam', repeat('a', 301)) $$, '22023', null, 'a note of 301 characters: refused');
select throws_ok($$ select public.report_review(gen_random_uuid(), 'Fake or spam') $$, 'P0002', null, 'no such review: refused');
select is(public.report_review(pg_temp.rid(1, 1), 'Fake or spam', ' Never there ') - 'id',
  jsonb_build_object('status', 'open', 'answer_by', now() + interval '3 days'), 'reported: open, to be answered within 3 days');
select lives_ok($$ select public.report_review(pg_temp.rid(1, 1), 'Something else') $$, 'reporting again returns the first');
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1))), 'Beena,Careem,Dania,Ehsan', 'the reporter no longer sees it');
select is((select count(*) from public.review_reports), 0::bigint, 'and cannot read the reports');
select pg_temp.login(1);
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1))), 'Asad,Beena,Careem,Dania,Ehsan', 'its writer and everyone else still do');
reset role;
select results_eq($$ select reporter_id, source, reason, note, created_at from public.review_reports where review_id = pg_temp.rid(1, 1) $$,
  $$ values (pg_temp.uid(2), 'customer', 'Fake or spam', 'Never there', now()) $$, 'one report kept');

-- ---------------------------------------------------------------------------
-- The owner: reading, replying, reporting
-- ---------------------------------------------------------------------------
select pg_temp.login(20);
select is(pg_temp.names(public.owner_reviews(pg_temp.cafe(1))), 'Asad,Beena,Dania,Ehsan,Careem', 'owner: no reply yet first, then by visit');
select is(pg_temp.names(public.owner_reviews(pg_temp.cafe(1), 'no_reply', 2, 1)), 'Beena,Dania', 'owner: no reply yet, paged');
select throws_ok($$ select public.owner_reviews(pg_temp.cafe(1), 'bad') $$, '22023', null, 'owner: an unknown filter is refused');
select throws_ok($$ select public.owner_reply_review(pg_temp.rid(1, 1), '  ') $$, '22023', null, 'an empty reply: refused');
select throws_ok($$ select public.owner_reply_review(pg_temp.rid(1, 1), repeat('a', 301)) $$, '22023', null, 'a reply of 301 characters: refused');
select lives_ok($$ select public.owner_reply_review(pg_temp.rid(1, 1), repeat('a', 300)) $$, 'a reply of 300 characters: fine');
reset role;
update public.review_replies set created_at = now() - interval '2 days', edited_at = now() - interval '2 days'
 where review_id = pg_temp.rid(1, 1);
select pg_temp.login(20);
select is(public.owner_reply_review(pg_temp.rid(1, 1), 'Thank you'),
  jsonb_build_object('text', 'Thank you', 'created_at', now() - interval '2 days', 'edited_at', now()), 'replying again edits the one reply');
select lives_ok($$ select public.owner_delete_reply(pg_temp.rid(1, 1)) $$, 'the owner deletes the reply');
select throws_ok($$ select public.owner_delete_reply(pg_temp.rid(1, 1)) $$, 'P0002', null, 'no reply left to delete');
select throws_ok($$ select public.owner_report_review(pg_temp.rid(3, 1), 'Not about this café') $$, '22023', null, 'the customer''s own reason: refused');
select is(public.owner_report_review(pg_temp.rid(3, 1), 'Not about a visit to my café') ->> 'status', 'open', 'the owner reports a review');
select lives_ok($$ select public.owner_report_review(pg_temp.rid(3, 1), 'Fake or spam') $$, 'reporting again while it waits');
select is(public.owner_reviews(pg_temp.cafe(1), 'reported') -> 'counts', '{"no_reply": 4, "all": 5, "reported": 1}'::jsonb, 'owner: the count of each filter');
select is(pg_temp.names(public.owner_reviews(pg_temp.cafe(1), 'reported')), 'Careem', 'owner: the reported ones, which stay up');
select is(public.owner_review(pg_temp.rid(3, 1)) ->> 'cafe_name', 'Review Café 1', 'owner: one review');
select is(public.owner_review(pg_temp.rid(3, 1)) -> 'reported', 'true'::jsonb, 'owner: it says reported');
select pg_temp.login(21);
select throws_ok($$ select public.owner_reply_review(pg_temp.rid(1, 1), 'Hi') $$, '42501', null, 'a barista cannot reply');
select pg_temp.login(23);
select throws_ok($$ select public.owner_reply_review(pg_temp.rid(1, 1), 'Hi') $$, '42501', null, 'the owner of another café cannot reply');
select throws_ok($$ select public.owner_report_review(pg_temp.rid(1, 1), 'Fake or spam') $$, '42501', null, 'nor report for this one');
select throws_ok($$ select public.owner_reviews(pg_temp.cafe(1)) $$, '42501', null, 'nor read its owner view');
select throws_ok($$ select public.owner_review(pg_temp.rid(1, 1)) $$, '42501', null, 'nor open one review there');

-- ---------------------------------------------------------------------------
-- The team: closing a report, removing a review
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.team_remove_review(pg_temp.rid(3, 1)) $$, '42501', null, 'an owner cannot remove a review');
select throws_ok($$ select public.team_close_report(gen_random_uuid()) $$, '42501', null, 'nor close a report');
select pg_temp.login(24);
select is((select count(*) from public.review_reports where status = 'open'), 2::bigint, 'team: reads the queue');
select is(public.team_close_report((select id from public.review_reports where review_id = pg_temp.rid(1, 1))) ->> 'status', 'dismissed', 'team: closes a report and keeps the review');
select throws_ok($$ select public.team_close_report(gen_random_uuid()) $$, 'P0002', null, 'team: no such report');
select is(public.team_remove_review(pg_temp.rid(3, 1)) - 'id', jsonb_build_object('removed_at', now(), 'reports_closed', 1), 'team: removes a review, which closes its report');
select is(public.team_remove_review(pg_temp.rid(3, 1)) -> 'reports_closed', '0'::jsonb, 'team: removing twice does nothing more');
select throws_ok($$ select public.team_remove_review(gen_random_uuid()) $$, 'P0002', null, 'team: no such review');
select results_eq($$ select status, resolved_by from public.review_reports order by status $$,
  $$ values ('dismissed', pg_temp.uid(24)), ('removed', pg_temp.uid(24)) $$, 'team: both reports are answered, with who did it');
select pg_temp.login(3);
select is(pg_temp.names(public.cafe_reviews(pg_temp.cafe(1))), 'Asad,Beena,Dania,Ehsan', 'a removed review is shown to nobody, its writer included');
select is(public.cafe_reviews(pg_temp.cafe(1)) -> 'count', '4'::jsonb, 'and no longer counts');
select is((select count(*) from public.reviews), 0::bigint, 'its writer cannot read the row either');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF023', null, 'its writer cannot post it again');
select throws_ok($$ select public.delete_my_review(pg_temp.cafe(1)) $$, 'CF023', null, 'nor delete it to start afresh');
select is(public.review_draft(pg_temp.cafe(1)), '{"access": {"kind": "removed"}, "mine": null}'::jsonb, 'draft: removed');
select pg_temp.login(20);
select throws_ok($$ select public.owner_reply_review(pg_temp.rid(3, 1), 'Hi') $$, 'P0002', null, 'the owner cannot reply to a removed review');
select is(public.owner_reviews(pg_temp.cafe(1)) -> 'counts' -> 'all', '4'::jsonb, 'nor see it');

-- ---------------------------------------------------------------------------
-- The row rules
-- ---------------------------------------------------------------------------
select pg_temp.login(2);
select results_eq($$ select user_id from public.reviews $$, $$ values (pg_temp.uid(2)) $$, 'a customer reads only their own rows directly');
select throws_ok($$ insert into public.reviews (cafe_id, user_id, visit_id, visited_at, stars) values (pg_temp.cafe(5), pg_temp.uid(2), gen_random_uuid(), now(), 5) $$, '42501', null, 'no direct insert');
select throws_ok($$ update public.reviews set stars = 5 $$, '42501', null, 'no direct update');
select throws_ok($$ delete from public.reviews $$, '42501', null, 'no direct delete');
select throws_ok($$ insert into public.review_replies (review_id, body) values (pg_temp.rid(2, 1), 'Hi') $$, '42501', null, 'no direct reply');
select throws_ok($$ update public.review_reports set status = 'dismissed' $$, '42501', null, 'no direct change to a report');
select throws_ok($$ insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(2), pg_temp.uid(1)) $$, '42501', null, 'no direct hiding');
select throws_ok($$ update public.cafe_scores set score = 5 $$, '42501', null, 'no direct change to a score');
select throws_ok($$ select private.refresh_cafe_scores() $$, '42501', null, 'no client recomputes scores');
select pg_temp.login(24);
select throws_ok($$ delete from public.reviews $$, '42501', null, 'the team has no direct delete either');
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok($$ select public.cafe_reviews(pg_temp.cafe(1)) $$, '42501', null, 'signed out: no reviews');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, '42501', null, 'signed out: no posting');
select throws_ok($$ select * from public.reviews $$, '42501', null, 'signed out: no rows');
reset role;

-- ---------------------------------------------------------------------------
-- A burst of reviews is flagged once
-- ---------------------------------------------------------------------------
select pg_temp.post(n, 5, 5) from generate_series(10, 13) n;
select is((select count(*) from public.flags where cafe_id = pg_temp.cafe(5)), 0::bigint, '4 new reviews in an hour: no flag');
select pg_temp.post(13, 5, 4);
select is((select count(*) from public.flags where cafe_id = pg_temp.cafe(5)), 0::bigint, 'an edit is not a new review');
update public.reviews set created_at = now() - interval '1 hour', edited_at = now() where id = pg_temp.rid(10, 5);
select pg_temp.post(14, 5, 5);
select is((select count(*) from public.flags where cafe_id = pg_temp.cafe(5)), 0::bigint, 'one written an hour ago no longer counts');
select pg_temp.post(15, 5, 5);
select pg_temp.post(16, 5, 5);
select results_eq($$ select kind, status, user_id, detail from public.flags where cafe_id = pg_temp.cafe(5) $$,
  $$ values ('review_burst', 'open', null::uuid, '{"reviews": 5, "minutes": 60}'::jsonb) $$, 'the fifth in an hour is flagged, the sixth adds no second flag');

-- ---------------------------------------------------------------------------
-- Deleting an account
-- ---------------------------------------------------------------------------
select pg_temp.login(20);
select lives_ok($$ select public.owner_reply_review(pg_temp.rid(2, 1), 'Thanks') $$, 'a reply before the account goes');
reset role;
select lives_ok($$ delete from auth.users where id = pg_temp.uid(2) $$, 'the account is deleted');
select is(pg_temp.rid(2, 1), null, 'its review goes with it');
select is((select count(*) from public.review_replies y left join public.reviews r on r.id = y.review_id where r.id is null or r.user_id = pg_temp.uid(2)), 0::bigint, 'and the reply');
select is((select reviews from public.cafe_scores where cafe_id = pg_temp.cafe(1)), 3, 'and the café''s count is right at once');
select results_eq($$ select reporter_id, status from public.review_reports where review_id = pg_temp.rid(1, 1) $$,
  $$ values (null::uuid, 'dismissed') $$, 'a report they sent stays, without their name');
select lives_ok($$ delete from auth.users where id = pg_temp.uid(4) $$, 'someone who was hidden can be deleted too');

select * from finish();
rollback;
