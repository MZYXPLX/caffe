-- supabase/review/load.sql, the data of the review database (docs/PRODUCTION.md step 9), loaded here.
-- The CLI shows the tests only their own folder, so the file is first copied beside them; the workflow
-- does that (.github/workflows/db-ci.yml). Locally, from the repository root:
--   cp supabase/review/load.sql supabase/tests/review_load.inc && npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- An empty project: the local seed goes, then the mark and the two accounts made by hand.
truncate public.users, public.brands, public.communities, public.seasons cascade;
delete from auth.users;
insert into private.test_database default values on conflict do nothing;

create function pg_temp.account(p_id uuid, p_email text, p_provider text default 'email') returns void
language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at, raw_app_meta_data,
    raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, now(), now(),
    jsonb_build_object('provider', p_provider), '{}', '', '', '', '', '', '', '', '')
$$;
select pg_temp.account('17800000-0000-4000-8000-000000000001', 'reviewer@example.com');
select pg_temp.account('17800000-0000-4000-8000-000000000002', 'second@example.com');

-- The PIN is typed in the console and is not in the file.
select set_config('review.pin', '1780', true);

\o /dev/null
\ir review_load.inc
\o

create function pg_temp.me() returns uuid language sql immutable as
  $$ select '17800000-0000-4000-8000-000000000001'::uuid $$;

-- Every table's number of rows.
create function pg_temp.counts() returns jsonb language plpgsql as $$
declare
  t record;
  v_n bigint;
  v_all jsonb := '{}';
begin
  for t in select schemaname s, tablename n from pg_catalog.pg_tables
            where schemaname in ('public', 'private') order by 1, 2 loop
    execute format('select count(*) from %I.%I', t.s, t.n) into v_n;
    v_all := v_all || jsonb_build_object(t.s || '.' || t.n, v_n);
  end loop;
  return v_all || jsonb_build_object('auth.users', (select count(*) from auth.users));
end;
$$;

-- What the reviewer's account is answered. An error comes back as its code.
create function pg_temp.ask(q text) returns text language plpgsql as $$
declare
  v_answer text;
  v_was text := current_setting('role');
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.me(), 'role', 'authenticated',
    'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now()))))::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into v_answer;
  exception when others then
    get stacked diagnostics v_answer = returned_sqlstate;
  end;
  perform set_config('role', v_was, true);
  perform set_config('request.jwt.claims', '', true);
  return v_answer;
end;
$$;

-- The main counts ---------------------------------------------------------------------------------

select results_eq($$ select area, count(*) from public.cafes where status = 'live' group by 1 order by 1 $$,
  $$ values ('DHA Phase 5', 7::bigint), ('Gulberg III', 7::bigint) $$, 'fourteen cafés in two neighbourhoods');
select is((select count(*) from (select cafe_id from public.reviews group by 1 having count(*) >= 5) x), 9::bigint,
  'nine are ranked, three are new');
select is((select count(*) from public.communities), 3::bigint, 'three communities');
select ok((select count(distinct (starts_at at time zone 'Asia/Karachi')::date) from public.events
            where status = 'confirmed' and starts_at > now()) >= 28, 'an event on every evening for four weeks');
select ok((select count(*) from public.events where status = 'confirmed' and starts_at > now()
             and starts_at < now() + interval '26 hours') >= 2, 'two events tonight');
select is((select count(*) from public.events where status = 'confirmed' and now() between starts_at and ends_at), 2::bigint, 'two are on now');
select is((select count(*) from private.event_terms where current), 1::bigint, 'one event with a price');
select is((select count(*) from public.events where audience = 'women'), 1::bigint, 'one for women only');
select is((select count(*) filter (where r.status = 'going') || ' going, ' || count(*) filter (where r.status = 'waitlist')
             || ' waiting' from public.event_rsvps r join public.events e on e.id = r.event_id where e.capacity = 4),
  '4 going, 2 waiting', 'one is full, with a waitlist');

-- The reviewer's account
select ok(private.is_verified(pg_temp.me()), 'the first account is verified');
select ok(not private.is_verified('17800000-0000-4000-8000-000000000002'), 'the second is not');
select results_eq(
  $$ select c.name, k.punches::int from public.cards k join public.brands c on c.id = k.brand_id
      where k.user_id = pg_temp.me() order by 1 $$,
  $$ values ('Grove Coffee', 6), ('Juniper', 1), ('Lantern', 1), ('Oakline', 2) $$, 'cards in progress');
select is((select count(*) from public.rewards where user_id = pg_temp.me() and redeemed_at is null), 1::bigint,
  'one reward ready');
select ok((select t.xp > 0 from public.season_totals t join public.seasons s on s.id = t.season_id
            where t.user_id = pg_temp.me() and s.starts_at <= now() and s.ends_at > now()), 'XP this season');
select ok((select count(*) > 0 from public.challenge_progress p where p.user_id = pg_temp.me() and p.completed_at is null),
  'a running challenge');
select is((select count(*) from public.community_roles where user_id = pg_temp.me()), 1::bigint, 'runs one community');
select is((select count(*) from private.chat_messages), 7::bigint, 'two chats with messages');
select is((select count(*) from private.hangouts h join private.hangout_people p on p.hangout_id = h.id
            where h.starter_id = pg_temp.me() and p.state = 'asked'), 2::bigint, 'their hangout has two requests');
select is((select count(*) from private.hangout_people where user_id = pg_temp.me() and state = 'accepted'), 1::bigint,
  'and they are in another');
select is((select count(*) from private.hangouts), 4::bigint, 'with two to ask for');
select is((select count(*) from private.hangouts h where private.hangout_is_now(h)), 1::bigint, 'one of them is on now');

-- Totals equal ledgers -----------------------------------------------------------------------------

select is_empty($$
  select 1 from (select user_id, brand_id, sum(delta) as n from public.punch_ledger group by 1, 2) l
    full join public.cards c using (user_id, brand_id) where c.punches is distinct from l.n::int $$,
  'every card equals its ledger');
select is_empty($$
  select 1 from (select user_id, season_id, sum(delta) as n from public.xp_ledger group by 1, 2) l
    full join public.season_totals t using (user_id, season_id) where t.xp is distinct from l.n::int $$,
  'every season total equals its ledger');

-- No team, and an owner of one café ---------------------------------------------------------------------

select is((select test_logins from private.sign_in_settings), 'customer', 'the door is closed again');
select is((select count(*) from public.admins) + (select count(*) from private.verification_reviewers), 0::bigint,
  'no team, no reviewer of videos');
select results_eq($$ select c.name, f.role::text from public.cafe_staff f join auth.users a on a.id = f.user_id
    join public.cafes c on c.id = f.cafe_id where a.raw_app_meta_data ->> 'provider' <> 'invented' $$,
  $$ values ('Ferrow', 'owner') $$, 'the reviewer owns one café, where they hold no card');
select throws_ok(
  $$ update public.cafe_staff set user_id = pg_temp.me() where role = 'owner'
       and cafe_id = private.sample_uuid('review/cafe/1') $$,
  'CF101', null, 'and the test login cannot be made an owner of another');

select set_config('t.cafe', private.sample_uuid('review/cafe/1')::text, true),
       set_config('t.event', (select id::text from public.events where status = 'confirmed' limit 1), true);
select is(pg_temp.ask('select public.is_admin()'), 'false', 'not on the team');
select is(pg_temp.ask('select count(*) from public.staff_cafe_ids()'), '1', 'on the staff of one café');
select is(pg_temp.ask('select count(*) from public.owner_cafes()'), '1', 'the owner of one');
select is(pg_temp.ask(q), '42501', q) from (values
  (format('select public.register_counter_device(%L)', current_setting('t.cafe'))),
  (format('select public.make_counter_code(%L)', current_setting('t.cafe'))),
  (format('select public.owner_cafe(%L)', current_setting('t.cafe'))),
  (format('select public.owner_answer_event(%L, true)', current_setting('t.event'))),
  ('select public.team_flags()'),
  ('select public.verification_queue()')
) c(q);

-- What the reviewer does, and a second run putting it back ----------------------------------------

select set_config('t.counts', pg_temp.counts()::text, true);
select set_config('t.hangout', (select h.id::text from private.hangouts h
  where h.starter_id <> pg_temp.me() and h.ends_at is null
    and not exists (select 1 from private.hangout_people p where p.hangout_id = h.id and p.user_id = pg_temp.me())), true);
select pg_temp.ask(format('select public.ask_hangout(%L)', current_setting('t.hangout')));
select is((select state::text from private.hangout_people
  where hangout_id = current_setting('t.hangout')::uuid and user_id = pg_temp.me()), 'asked',
  'the reviewer can ask to join a hangout');
select lives_ok('select pg_temp.load_review()', 'the file runs again');
select is(pg_temp.counts(), current_setting('t.counts')::jsonb, 'with the same counts');

select pg_temp.ask('select public.delete_my_account()');
select is((select count(*) from auth.users where id = pg_temp.me()), 0::bigint, 'the account can be deleted');
select throws_ok('select pg_temp.load_review()', 'P0002', null, 'the file then asks for it to be added again');
select pg_temp.account(pg_temp.me(), 'reviewer@example.com');
select lives_ok('select pg_temp.load_review()', 'and runs once it is');
select is(pg_temp.counts(), current_setting('t.counts')::jsonb, 'back to the same counts');

-- Refusals ----------------------------------------------------------------------------------------

-- Makes the database wrong, runs the file, and takes both back. A rollback to a savepoint in the test
-- itself would take pgTAP's count of the tests back with it.
create function pg_temp.refused(p_setup text) returns text language plpgsql as $$
declare
  v_state text;
begin
  begin
    execute p_setup;
    perform pg_temp.load_review();
    raise exception 'it ran' using errcode = 'P0001';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
  end;
  return v_state;
end;
$$;

select is(pg_temp.refused($q$select set_config('review.pin', '', true)$q$), '22023', 'refuses to run without a PIN');
select is(pg_temp.refused('delete from private.test_database'), '42501', 'refuses a database that is not marked');
select is(pg_temp.refused($q$select pg_temp.account('17800000-0000-4000-8000-000000000003', 'somebody@example.com',
  'google')$q$), '42501', 'refuses one with other people''s accounts');
select is(pg_temp.refused($q$insert into private.sample_rows (kind, id, n) values ('cafe', gen_random_uuid(), 1)$q$),
  '42501', 'refuses one with the sample world');

select * from finish();
rollback;
