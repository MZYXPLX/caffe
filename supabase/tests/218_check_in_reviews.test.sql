-- Reviews from a check-in, at a café without a card only; what the review and the button say; and what is left when the
-- check-in is deleted or the café gets its card (20270123110000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('21800000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return coalesce(r, 'null');
end $$;
create function pg_temp.review(n integer, p_cafe integer, p_stars integer default 4) returns text language sql as $$
  select case when a like '{%' then case when (a::jsonb ->> 'edited')::boolean then 'edited' else 'written' end else a end
    from pg_temp.act(n, format('select public.post_review(%L, %s, p_text => ''Good beans'')', pg_temp.uid(200 + p_cafe), p_stars)) a
$$;
create function pg_temp.access(n integer, p_cafe integer) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.review_draft(%L)', pg_temp.uid(200 + p_cafe)))::jsonb -> 'access'
$$;
-- A check-in some time ago.
create function pg_temp.was_here(n integer, p_cafe integer, p_ago interval) returns void language sql as $$
  insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, counted)
  values (pg_temp.uid(n), gen_random_uuid(), pg_temp.uid(200 + p_cafe), now() - p_ago, now() - p_ago + interval '2 hours', now() - p_ago + interval '1 hour', true)
$$;
create sequence pg_temp.windows;
create function pg_temp.visit(n integer, p_cafe integer, p_ago interval, p_drinks integer default 1) returns void language sql as $$
  insert into public.visits (user_id, cafe_id, staff_id, drinks, event_id, code_window, created_at)
  values (pg_temp.uid(n), pg_temp.uid(200 + p_cafe), pg_temp.uid(300 + p_cafe), p_drinks, case when p_drinks = 0 then pg_temp.uid(500 + p_cafe) end,
          nextval('pg_temp.windows'), now() - p_ago)
$$;
-- The reviews of a café as person n reads them: "4 Checked in" for each.
create function pg_temp.labels(n integer, p_cafe integer) returns text language sql as $$
  select string_agg((r ->> 'stars') || case when (r ->> 'checked_in')::boolean then ' checked in' else ' verified' end, ', ' order by o)
    from jsonb_array_elements(pg_temp.act(n, format('select public.cafe_reviews(%L)', pg_temp.uid(200 + p_cafe)))::jsonb -> 'reviews') with ordinality x(r, o)
$$;

-- 1 has a card and always had. 2, 3 and 4 have none; 2 gets one later, 3 had one until now.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300218' || lpad(n::text, 4, '0') from generate_series(1, 12) n;
insert into public.brands (id, name, card_slots, reward_text) select pg_temp.uid(100 + n), 'Say Brand ' || n, 8, 'A free drink' from generate_series(1, 3) n;
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), case when n <= 3 then pg_temp.uid(100 + n) end, 'Say Café ' || n, extensions.st_point(31, 31, 4326)::extensions.geography,
       'Say Area', 'Sayville', 'live', n in (1, 3)
  from generate_series(1, 4) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id)
values (pg_temp.uid(301), pg_temp.uid(201), 'One', 'owner', pg_temp.uid(9)), (pg_temp.uid(303), pg_temp.uid(203), 'Three', 'barista', pg_temp.uid(10));
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(400), 'Say Readers', 'say-readers-218', 'Book circle', 'Books', 'Say Area', 'Every week');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.uid(500 + n), pg_temp.uid(400), pg_temp.uid(200 + n), 'Evening', now() - interval '1 hour', now() + interval '1 hour', 20, 'confirmed'
  from unnest(array[1, 3]) n;
insert into public.review_terms_acceptances (user_id, version) select pg_temp.uid(n), private.review_terms_version() from generate_series(1, 11) n;
select pg_temp.visit(5, 3, interval '3 days'), pg_temp.visit(6, 3, interval '2 days', 0);
update public.cafes set has_card = false where id = pg_temp.uid(203);

-- ---------------------------------------------------------------------------
-- Who may write one at a café without a card
-- ---------------------------------------------------------------------------
select is(pg_temp.access(1, 2), '{"kind": "noVisit", "needs": "check_in", "last_visit_at": null}'::jsonb, 'never here: it takes a check-in');
select is(pg_temp.review(1, 2), 'CF021', 'and is refused without one');
select pg_temp.was_here(1, 4, interval '1 day');
select is(pg_temp.review(1, 2), 'CF021', 'a check-in elsewhere does not help');
select pg_temp.act(1, format('select public.check_in(%L, %L)', pg_temp.uid(202), pg_temp.uid(1001)));
select is(pg_temp.access(1, 2), jsonb_build_object('kind', 'open', 'visited_at', now(), 'checked_in', true), 'checked in: open');
select is(pg_temp.review(1, 2), 'written', 'and written');
select is(pg_temp.labels(2, 2), '4 checked in', 'it says it is from a check-in');
select is(pg_temp.act(2, format('select public.cafe_reviews(%L)', pg_temp.uid(202)))::jsonb -> 'reviews' -> 0 ->> 'visited_at',
  (to_jsonb((private.lahore_date(now()) + time '12:00') at time zone 'Asia/Karachi') #>> '{}'), 'and of when only the day, for she may still be there');
select pg_temp.was_here(2, 2, interval '30 days'), pg_temp.was_here(3, 2, interval '30 days 1 second');
select is(pg_temp.review(2, 2), 'written', 'thirty days ago: just in time');
select is(pg_temp.review(3, 2), 'CF021', 'a second longer: too late');
select is(pg_temp.access(3, 2), '{"kind": "noVisit", "needs": "check_in", "last_visit_at": null}'::jsonb, 'and what it takes is a check-in');

-- An event is not a visit of the café: neither a scan there without a drink, nor being counted as a guest.
select is(pg_temp.access(6, 3), jsonb_build_object('kind', 'noVisit', 'needs', 'check_in', 'last_visit_at', now() - interval '2 days'), 'a scan at an event, at a café without a card: no');
select is(pg_temp.review(6, 3), 'CF021', 'refused');
select is(pg_temp.review(5, 3), 'written', 'punches of the last 30 days still count where the card was taken away');
select is(pg_temp.labels(2, 3), '4 verified', 'as what they were');

-- Terms, staff, removed and signed out, in one place.
delete from public.review_terms_acceptances where user_id = pg_temp.uid(4);
select pg_temp.was_here(4, 2, interval '1 hour');
select is(pg_temp.access(4, 2), jsonb_build_object('kind', 'open', 'visited_at', now() - interval '1 hour', 'checked_in', true, 'terms', private.review_terms_version()),
  'terms to accept first: the version, with the answer');
select is(pg_temp.review(4, 2), 'CF025', 'and refused until then');
select pg_temp.act(4, format('select public.accept_review_terms(%L)', private.review_terms_version()));
select is(pg_temp.access(4, 2), jsonb_build_object('kind', 'open', 'visited_at', now() - interval '1 hour', 'checked_in', true), 'after that nothing more');
select pg_temp.was_here(10, 3, interval '1 hour');
select is(pg_temp.access(10, 3), '{"kind": "staff"}'::jsonb, 'who works or worked here: staff');
select is(pg_temp.review(10, 3), 'CF022', 'refused');

-- ---------------------------------------------------------------------------
-- At a café with a card nothing changes
-- ---------------------------------------------------------------------------
select pg_temp.was_here(7, 1, interval '1 day');
select is(pg_temp.access(7, 1), '{"kind": "noVisit", "needs": "scan", "last_visit_at": null}'::jsonb, 'a check-in is not enough: it takes a scan');
select is(pg_temp.review(7, 1), 'CF021', 'refused');
select pg_temp.visit(7, 1, interval '45 days'), pg_temp.visit(7, 1, interval '31 days');
select is(pg_temp.access(7, 1), jsonb_build_object('kind', 'noVisit', 'needs', 'scan', 'last_visit_at', now() - interval '31 days'),
  'punches, but the last over 30 days ago: when that was');
select is(pg_temp.review(7, 1), 'CF021', 'refused too');
select pg_temp.visit(8, 1, interval '1 day', 0);
select is(pg_temp.access(8, 1), jsonb_build_object('kind', 'open', 'visited_at', now() - interval '1 day', 'checked_in', false), 'a barista''s scan at an event counts here, as before');
select is(pg_temp.review(8, 1), 'written', 'written');
select is(pg_temp.labels(2, 1), '4 verified', 'a verified visit');
select is((pg_temp.act(9, format('select public.owner_reviews(%L)', pg_temp.uid(201)))::jsonb -> 'reviews' -> 0 -> 'checked_in'), 'false'::jsonb, 'the owner reads which it is too');

-- ---------------------------------------------------------------------------
-- Of somebody else's review the days and no hour, whichever visit it rests on: it is often written at the table
-- ---------------------------------------------------------------------------
-- The hours in the reviews of a café, as person n reads them: of their own, or of all the others.
create function pg_temp.hours(n integer, p_cafe integer, p_mine boolean, p_call text default 'cafe_reviews') returns text language sql as $$
  select string_agg(distinct to_char((r ->> f)::timestamptz at time zone 'Asia/Karachi', 'HH24:MI:SS.US'), ', ')
    from jsonb_array_elements(pg_temp.act(n, format('select public.%I(%L)', p_call, pg_temp.uid(200 + p_cafe)))::jsonb -> 'reviews') r,
         unnest(array['visited_at', 'created_at', 'edited_at']) f
   where (r ->> 'mine')::boolean = p_mine
$$;
select is(pg_temp.hours(n, c, false), '12:00:00.000000', format('café %s, person %s: noon for all of them', c, n))
  from (values (0, 1), (0, 2), (0, 3), (2, 1), (12, 2)) v(n, c);
select is(pg_temp.hours(9, 1, false, 'owner_reviews'), '12:00:00.000000', 'the owner is told no more');
select is((select r ->> 'created_at' from jsonb_array_elements(pg_temp.act(0, format('select public.cafe_reviews(%L)', pg_temp.uid(202)))::jsonb -> 'reviews') r limit 1)::timestamptz,
  (private.lahore_date(now()) + time '12:00') at time zone 'Asia/Karachi', 'of the right day');
select matches(pg_temp.hours(8, 1, true), to_char(now() at time zone 'Asia/Karachi', 'HH24:MI:SS.US'), 'the person has their own in full');
select is(pg_temp.act(2, format('select public.review_to_report(%L) ->> ''visited_at''', r.id))::timestamptz, private.day_only(now() - interval '1 day'), 'nor does a report say the hour')
  from public.reviews r where r.user_id = pg_temp.uid(8);
-- The order is that of the real times.
select pg_temp.visit(11, 1, interval '1 day'), pg_temp.review(11, 1, 2);
update public.reviews r set visited_at = private.day_only(now() - interval '3 days') + case when r.user_id = pg_temp.uid(8) then interval '2 hours' else interval '5 hours' end
 where r.cafe_id = pg_temp.uid(201);
select is(pg_temp.labels(0, 1), '2 verified, 4 verified', 'two visits of one day: the later one first');
update public.reviews r set visited_at = private.day_only(now() - interval '3 days') + case when r.user_id = pg_temp.uid(8) then interval '5 hours' else interval '2 hours' end
 where r.cafe_id = pg_temp.uid(201);
select is(pg_temp.labels(0, 1), '4 verified, 2 verified', 'and the other way round');

-- ---------------------------------------------------------------------------
-- What is left
-- ---------------------------------------------------------------------------
delete from private.check_ins where user_id = pg_temp.uid(1);
select is(pg_temp.labels(3, 2), '4 checked in, 4 checked in, 4 checked in', 'the label stays when the check-in is deleted') from pg_temp.review(4, 2);
update public.cafes set has_card = true where id = pg_temp.uid(202);
select is(pg_temp.labels(3, 2), '4 checked in, 4 checked in, 4 checked in', 'and when the café gets its card');
select is(pg_temp.access(2, 2), '{"kind": "noVisit", "needs": "scan", "last_visit_at": null}'::jsonb, 'from then on it takes a scan');
select is(pg_temp.review(2, 2, 1), 'CF021', 'also to change one from before');
insert into public.cafe_staff (id, cafe_id, display_name) values (pg_temp.uid(302), pg_temp.uid(202), 'Two');
select pg_temp.visit(2, 2, interval '0');
select is(pg_temp.review(2, 2, 1), 'edited', 'with a scan it can be changed');
select is((select concat_ws(' ', r.checked_in, r.visit_id is not null) from public.reviews r where r.cafe_id = pg_temp.uid(202) and r.user_id = pg_temp.uid(2)),
  'f t', 'and then rests on that');
select is((select count(*) from public.reviews r where r.cafe_id = pg_temp.uid(202)), 3::bigint, 'none was lost');
select is((select s.reviews from public.cafe_scores s where s.cafe_id = pg_temp.uid(202)), 3, 'and all of them count');

select throws_ok(format('insert into public.reviews (cafe_id, user_id, visited_at, stars) values (%L, %L, now(), 5)', pg_temp.uid(204), pg_temp.uid(11)),
  '23514', null, 'a review rests on one of the two, always');
select ok(not has_function_privilege(r, 'private.review_rests_on(uuid, uuid)', 'execute'), r || ' cannot ask what a review rests on')
  from unnest(array['anon', 'authenticated']) r;

select * from finish();
rollback;
