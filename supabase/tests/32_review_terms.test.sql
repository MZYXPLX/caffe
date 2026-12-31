-- The review terms (D110): the first review is refused without them, someone who already has a
-- review is not asked, a new version asks everyone again, and an acceptance is the person's own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('32000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c3200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- The current version, and how many reviews a person has. Definer, so they work while signed in.
create function pg_temp.current() returns text language sql security definer as $$
  select private.review_terms_version()
$$;
create function pg_temp.written(n integer) returns bigint language sql security definer as $$
  select count(*) from public.reviews where user_id = pg_temp.uid(n)
$$;

-- Customers 1 to 4 visited both cafés; 5 visited neither. 2 wrote a review before there were any
-- terms, and the team removed the only one of 3.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230032000' || lpad(n::text, 2, '0') from generate_series(1, 5) n;
insert into public.brands (id, name, card_slots, reward_text) values
  ('b3200000-0000-4000-8000-000000000001', 'Terms Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.cafe(n), 'b3200000-0000-4000-8000-000000000001', 'Terms Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'Termspur', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.cafe(n), pg_temp.cafe(n), 'Barista', 'barista' from generate_series(1, 2) n;
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window)
select pg_temp.uid(n), pg_temp.cafe(c), pg_temp.cafe(c), 1, 320 + c
  from generate_series(1, 4) n, generate_series(1, 2) c;
insert into public.reviews (cafe_id, user_id, visit_id, visited_at, stars, removed_at)
select v.cafe_id, v.user_id, v.id, v.created_at, 4, case when v.user_id = pg_temp.uid(3) then now() end
  from public.visits v
 where v.cafe_id = pg_temp.cafe(1) and v.user_id in (pg_temp.uid(2), pg_temp.uid(3));

-- A first review -------------------------------------------------------------------
select pg_temp.login(1);
select is(public.review_draft(pg_temp.cafe(1)) ->> 'terms', pg_temp.current(), 'the draft names the terms to accept');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF025', null, 'a first review without them: refused');
select is(pg_temp.written(1), 0::bigint, 'and nothing is written');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 6) $$, '22023', null, 'a review that breaks a limit says that first');
select throws_ok($$ select public.accept_review_terms('older') $$, '22023', null, 'accepting another version: refused');
select throws_ok($$ select public.accept_review_terms(null) $$, '22023', null, 'accepting no version: refused');
select is((select count(*) from public.review_terms_acceptances), 0::bigint, 'and nothing is kept');
select lives_ok($$ select public.accept_review_terms(pg_temp.current()) $$, 'accepting the current ones');
select results_eq($$ select user_id, version, accepted_at from public.review_terms_acceptances $$,
  $$ values (pg_temp.uid(1), pg_temp.current(), now()) $$, 'who, which version and when');
select ok(not public.review_draft(pg_temp.cafe(1)) ? 'terms', 'the draft asks no more');
select lives_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'the review posts');
select lives_ok($$ select public.post_review(pg_temp.cafe(1), 4) $$, 'and can be edited');
select lives_ok($$ select public.post_review(pg_temp.cafe(2), 4) $$, 'and another café reviewed');
reset role;
update public.review_terms_acceptances set accepted_at = now() - interval '3 days' where user_id = pg_temp.uid(1);
select pg_temp.login(1);
select lives_ok($$ select public.accept_review_terms(pg_temp.current()) $$, 'accepting twice is fine');
select is((select accepted_at from public.review_terms_acceptances), now() - interval '3 days', 'the first time stands');
select lives_ok($$ select public.delete_my_review(pg_temp.cafe(1)); select public.delete_my_review(pg_temp.cafe(2)) $$, 'they delete their reviews');
select lives_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'and are not asked again');
select pg_temp.login(5);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF021', null, 'without a visit that is the refusal');

-- Someone who already has a review -------------------------------------------------
select pg_temp.login(2);
select ok(not public.review_draft(pg_temp.cafe(2)) ? 'terms', 'a review from before the terms: not asked');
select lives_ok($$ select public.post_review(pg_temp.cafe(1), 3) $$, 'they edit it');
select lives_ok($$ select public.post_review(pg_temp.cafe(2), 3) $$, 'and review another café');
select pg_temp.login(3);
select throws_ok($$ select public.post_review(pg_temp.cafe(2), 5) $$, 'CF025', null, 'a removed review does not count: asked');

-- A new version --------------------------------------------------------------------
reset role;
insert into private.review_terms (version, starts_at) values ('planned', now() + interval '1 day');
select isnt(pg_temp.current(), 'planned', 'a version that starts tomorrow is not the current one');
select pg_temp.login(2);
select ok(not public.review_draft(pg_temp.cafe(1)) ? 'terms', 'and asks nobody yet');
reset role;
insert into private.review_terms (version) values ('newer');
select is(pg_temp.current(), 'newer', 'one that has started is');
select pg_temp.login(1);
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF025', null, 'someone who accepted the old one: asked again');
select lives_ok($$ select public.accept_review_terms('newer') $$, 'they accept');
select lives_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'and their review posts');
select is((select count(*) from public.review_terms_acceptances), 2::bigint, 'both acceptances are kept');
select pg_temp.login(2);
select is(public.review_draft(pg_temp.cafe(1)) ->> 'terms', 'newer', 'someone never asked before: asked now');
select throws_ok($$ select public.post_review(pg_temp.cafe(1), 5) $$, 'CF025', null, 'and refused without');

-- Who reads and writes -------------------------------------------------------------
select is((select count(*) from public.review_terms_acceptances), 0::bigint, 'nobody reads another person''s');
select throws_ok($$ insert into public.review_terms_acceptances (user_id, version) values (pg_temp.uid(2), 'newer') $$, '42501', null, 'no direct insert');
select throws_ok($$ delete from public.review_terms_acceptances $$, '42501', null, 'no direct delete');
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok($$ select public.accept_review_terms('newer') $$, '42501', null, 'signed out: no accepting');
select throws_ok($$ select * from public.review_terms_acceptances $$, '42501', null, 'signed out: no reading');
reset role;
delete from auth.users where id = pg_temp.uid(1);
select is((select count(*) from public.review_terms_acceptances where user_id = pg_temp.uid(1)), 0::bigint, 'an acceptance goes with its account');

select * from finish();
rollback;
