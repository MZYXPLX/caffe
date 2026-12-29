-- The review of the whole server before launch: who reads visits and organisers, what the hidden test login
-- never gets, that a sign-in stays Google's or Apple's, and how often something can be sent in a day.
-- All cafés, communities and people are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '170000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- As person n: the app's role, or the server's own (inside its functions) with the same person asking.
create function pg_temp.act(n integer, q text, r text default 'authenticated') returns text language plpgsql as $$
declare
  v_answer text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', r, true);
  begin
    if ltrim(q) like 'select%' then
      execute q into v_answer;
    else
      execute q;
      v_answer := 'ok';
    end if;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    v_answer := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v_answer;
end $$;
create function pg_temp.try(q text) returns text language plpgsql as $$
declare
  v_state text;
  v_detail text;
begin
  execute q;
  return 'ok';
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
  return btrim(v_state || ' ' || coalesce(v_detail, ''));
end $$;

-- 1 to 3 are customers, 4 is a barista and 5 the owner of the café, 6 organises circle 1, 7 circle 2, 8 is on
-- the team, 9 is a test login, 10 to 13 signed in with Google, Apple or both.
insert into auth.users (id, email, created_at, raw_app_meta_data)
select pg_temp.uid(n), 'person-170-' || n || '@example.test', now(),
       jsonb_build_object('provider', case n when 9 then 'email' when 11 then 'apple' else 'google' end)
  from generate_series(1, 13) n;
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from generate_series(1, 8) n;
insert into public.admins (user_id) values (pg_temp.uid(8));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Look Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
values (true, pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Look Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Look Area', 'Looktown', 'live');
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.id('f1', 4), pg_temp.id('c1', 1), pg_temp.uid(4), 'Four', 'barista'),
  (pg_temp.id('f1', 5), pg_temp.id('c1', 1), pg_temp.uid(5), 'Five', 'owner');
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), 'Look Circle ' || n, 'look-circle-170-' || n, 'Book circle', 'Books', 'Look Area', 'Every Thursday' from generate_series(1, 2) n;
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(6), 'organiser', 'Six'), (pg_temp.id('a1', 2), pg_temp.uid(7), 'organiser', 'Seven');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.id('e1', 1), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Look Evening', now() + interval '3 days', now() + interval '3 days 2 hours', 20, 'requested');
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window)
select pg_temp.uid(n), pg_temp.id('c1', 1), pg_temp.id('f1', 5), 1, 1700000 + n from (values (1), (2), (4)) t(n);

-- Visits -------------------------------------------------------------------------------------------------
create function pg_temp.visits(n integer) returns text language sql as $$
  select pg_temp.act(n, $q$ select count(*) || ' ' || count(*) filter (where v.user_id = (select auth.uid())) from public.visits v
    where v.cafe_id = pg_temp.id('c1', 1) $q$)
$$;
grant execute on all functions in schema pg_temp to authenticated;
select is(pg_temp.visits(1), '1 1', 'a customer reads their own visit');
select is(pg_temp.visits(4), '1 1', 'a barista reads their own, and no customer''s');
select is(pg_temp.visits(5), '0 0', 'an owner none');
select is(pg_temp.visits(8), '3 0', 'the team all three');
select is(pg_temp.act(5, format('select public.owner_cafe(%L) ->> ''cafe_id''', pg_temp.id('c1', 1))), pg_temp.id('c1', 1)::text, 'the owner still gets the café''s numbers');

-- Organisers ---------------------------------------------------------------------------------------------
create function pg_temp.organisers(n integer) returns text language sql as $$
  select pg_temp.act(n, $q$ select string_agg(r.display_name, ', ' order by r.display_name) from public.community_roles r
    where r.community_id in (pg_temp.id('a1', 1), pg_temp.id('a1', 2)) $q$)
$$;
grant execute on all functions in schema pg_temp to authenticated;
select is(pg_temp.organisers(1), 'Seven, Six', 'both communities are there, with who runs them');
update public.communities set hidden_at = now() where id = pg_temp.id('a1', 1);
select is(pg_temp.organisers(1), 'Seven', 'one is hidden, and its organiser with it');
select is(pg_temp.organisers(6), 'Seven, Six', 'who still reads their own role');
select is(pg_temp.organisers(8), 'Seven, Six', 'and the team reads every one');
update public.communities set hidden_at = null where id = pg_temp.id('a1', 1);
select is(pg_temp.organisers(1), 'Seven, Six', 'shown again');

-- The hidden test login ----------------------------------------------------------------------------------
create function pg_temp.reviewer(n integer) returns text language sql as $$
  select pg_temp.try(format('insert into private.verification_reviewers (user_id) values (%L)', pg_temp.uid(n)))
$$;
update private.sign_in_settings set test_logins = 'staff';
select is(pg_temp.reviewer(9), 'CF101 test_login', 'a test login never checks people, whatever the switch says');
select is(pg_temp.reviewer(3), 'ok', 'somebody else can');
select is(pg_temp.try(format('update private.verification_reviewers set user_id = %L where user_id = %L', pg_temp.uid(9), pg_temp.uid(3))),
  'CF101 test_login', 'nor by taking over a row');
delete from private.verification_reviewers where user_id = pg_temp.uid(3);

-- Signing in ---------------------------------------------------------------------------------------------
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'google-170-10', pg_temp.uid(10), 'google', '{"sub": "google-170-10", "email": "Person-170-10@example.test"}', now(), now()),
  (gen_random_uuid(), 'apple-170-11', pg_temp.uid(11), 'apple', '{"sub": "apple-170-11"}', now(), now()),
  (gen_random_uuid(), 'google-170-12', pg_temp.uid(12), 'google', '{"sub": "google-170-12", "email": "person-170-12@example.test"}', now(), now()),
  (gen_random_uuid(), 'apple-170-12', pg_temp.uid(12), 'apple', '{"sub": "apple-170-12", "email": "relay-170-12@example.test"}', now(), now()),
  (gen_random_uuid(), 'google-170-9', pg_temp.uid(9), 'google', '{"sub": "google-170-9", "email": "nine@example.test"}', now(), now());
create function pg_temp.auth(n integer, v_set text) returns text language sql as $$
  select pg_temp.try(format('update auth.users set %s where id = %L', v_set, pg_temp.uid(n)))
$$;
select is(pg_temp.auth(10, 'email = ''other-170@example.test'''), '42501 address', 'an address that Google did not give');
select is(pg_temp.auth(11, 'email = ''other-170@example.test'''), '42501 address', 'nor Apple, who may give none');
select is(pg_temp.auth(10, 'encrypted_password = ''not-a-real-hash'''), '42501 password', 'and no password');
select is(pg_temp.auth(12, 'email = ''relay-170-12@example.test'''), 'ok', 'the address of the other sign-in is fine');
select is(pg_temp.auth(12, 'email = ''PERSON-170-12@example.test'''), 'ok', 'and back, in capitals or not');
select is(pg_temp.auth(12, 'email = null, encrypted_password = '''''), 'ok', 'so is none');
select is(pg_temp.auth(12, 'email = ''person-170-12@example.test'', last_sign_in_at = now()'), 'ok', 'and the first after none');
select is(pg_temp.auth(10, 'last_sign_in_at = now(), raw_user_meta_data = ''{"name": "Ten"}'''), 'ok', 'signing in changes nothing else');
select is(pg_temp.auth(9, 'email = ''nine-170@example.test'', encrypted_password = ''not-a-real-hash'''), 'ok', 'a test login has its own');
select is(pg_temp.auth(13, 'email = ''thirteen-170@example.test'''), 'ok', 'and an account from before Google and Apple is left alone');

-- How often in a day -------------------------------------------------------------------------------------
create function pg_temp.ask() returns text language sql as $$
  select pg_temp.act(1, $q$ select public.submit_community_request('Look Again', 'Games', 'Chess for all.', 'instagram.com/example', '10 to 30', 'Every week') ->> 'name' $q$)
$$;
create function pg_temp.withdraw() returns text language sql as $$ select pg_temp.act(1, 'select public.withdraw_community_request()') $$;
create function pg_temp.asked(n integer) returns text language plpgsql as $$
declare
  r text := '';
begin
  for i in 1 .. n loop
    r := concat_ws(', ', nullif(r, ''), case when pg_temp.ask() like 'CF%' then 'refused' else 'sent' end);
    perform pg_temp.withdraw();
  end loop;
  return r;
end $$;
select is(pg_temp.asked(6), 'sent, sent, sent, sent, sent, refused', 'five requests for a community in a day');
select is(pg_temp.ask(), 'CF122 day', 'which says when');
update private.chat_counts set since = now() - interval '24 hours' where user_id = pg_temp.uid(1) and what = 'community_requests_day';
select is(pg_temp.asked(1), 'sent', 'the next day it works again');

-- The rest of the kinds, one below the limit and then at it.
create function pg_temp.at_limit(n integer, p_what text, p_max integer, q1 text, q2 text, r text default 'postgres') returns text language plpgsql as $$
begin
  insert into private.chat_counts (user_id, what, n) values (pg_temp.uid(n), p_what, p_max - 1)
    on conflict (user_id, what) do update set n = excluded.n, since = now();
  return concat_ws(', ', case when pg_temp.act(n, q1, r) like 'CF122%' then 'refused' else 'ok' end, pg_temp.act(n, q2, r));
end $$;
create function pg_temp.request(p_by integer) returns text language sql as $$
  select format('insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by, status) '
    'select e.id, ''new'', e.cafe_id, e.starts_at, e.ends_at, %L, now() + interval ''2 days'', ''withdrawn'' from public.events e where e.id = %L',
    pg_temp.uid(p_by), pg_temp.id('e1', 1))
$$;
create function pg_temp.report(p_by integer, p_about integer) returns text language sql as $$
  select format('insert into private.people_reports (kind, thing, person_id, reporter_id, reason, note, snapshot) '
    'values (''person'', %L, %L, %L, (private.people_report_reasons())[1], '''', ''{}'')', pg_temp.uid(p_about), pg_temp.uid(p_about), pg_temp.uid(p_by))
$$;
select is(pg_temp.at_limit(6, 'event_requests_day', 60, pg_temp.request(6), pg_temp.request(6)), 'ok, CF122 day', 'requests to cafés');
select is(pg_temp.at_limit(1, 'reports_day', 50, pg_temp.report(1, 2), pg_temp.report(1, 3)), 'ok, CF122 day', 'reports of people and what they write');
select is(pg_temp.at_limit(1, 'blocks_day', 100, format('select public.block_person(%L)', pg_temp.uid(2)), format('select public.block_person(%L)', pg_temp.uid(3)), 'authenticated'),
  'ok, CF122 day', 'blocks');
select is(pg_temp.at_limit(1, 'hides_day', 100, format('select public.hide_person(%L)', pg_temp.uid(2)), format('select public.hide_person(%L)', pg_temp.uid(3)), 'authenticated'),
  'ok, CF122 day', 'and hides');
select is((select count(*) from private.person_blocks where user_id = pg_temp.uid(1)) + (select count(*) from public.hidden_people where user_id = pg_temp.uid(1)),
  2::bigint, 'what was refused is not there');
select set_config('commotion.tell_nobody', 'on', true);
select is(pg_temp.act(6, pg_temp.request(6), 'postgres') || ', ' || pg_temp.act(1, pg_temp.report(1, 4), 'postgres'), 'ok, ok',
  'what goes back with an account is not counted');
select set_config('commotion.tell_nobody', '', true);
select is(pg_temp.try(pg_temp.request(6)), 'ok', 'nor what the server writes with nobody signed in');
select results_eq(
  $$ select t.tgrelid::regclass::text, split_part(encode(t.tgargs, 'escape'), '\000', 1) || ' ' || split_part(encode(t.tgargs, 'escape'), '\000', 2)
       from pg_catalog.pg_trigger t where t.tgname = 'limit_per_day' order by 1 $$,
  $$ values ('community_followers', 'follows_day 60'), ('event_requests', 'event_requests_day 60'), ('hidden_people', 'hides_day 100'), ('private.community_requests', 'community_requests_day 5'),
       ('private.missing_cafe_asks', 'missing_cafes_day 20'),
       ('private.people_reports', 'reports_day 50'), ('private.person_blocks', 'blocks_day 100'), ('review_reports', 'review_reports_day 50') $$,
  'every kind, and how many');
select ok(pg_get_functiondef('public.start_payment_proof(uuid)'::regprocedure) like '%''proofs_day'', 30%', 'and pictures of a payment');

-- Who may ------------------------------------------------------------------------------------------------
select is((select string_agg(f, ', ') from unnest(array['private.keep_sign_in()', 'private.limit_per_day()', 'private.no_role_for_test_login()']) f,
    unnest(array['anon', 'authenticated']) r where has_function_privilege(r, f, 'execute')), null, 'nobody calls the checks themselves');

-- The same questions with the rules taken away: the answers above come from the rules ---------------------
create policy "170: before" on public.visits for select to authenticated using (cafe_id in (select public.staff_cafe_ids()));
create policy "170: before" on public.community_roles for select to authenticated using (true);
update public.communities set hidden_at = now() where id = pg_temp.id('a1', 1);
alter table private.verification_reviewers disable trigger no_role_for_test_login;
create or replace function private.keep_sign_in() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$;
create or replace function private.limit_per_day() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$;
select is(pg_temp.visits(4) || ', ' || pg_temp.organisers(1) || ', ' || pg_temp.reviewer(9), '3 1, Seven, Six, ok', 'who reads what, and the test login');
select is(pg_temp.auth(10, 'email = ''other-170@example.test'', encrypted_password = ''not-a-real-hash'''), 'ok', 'signing in');
select is(pg_temp.asked(6), 'sent, sent, sent, sent, sent, sent', 'and how often');

select * from finish();
rollback;
