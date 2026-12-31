-- The server jobs of 23 Dec 2026 as one (20270104100000_joined.sql, 20270104110000_joined_chat_events.sql,
-- 20270104120000_notice_keys.sql, 20270104130000_joined_hangouts.sql,
-- 20270104140000_event_gaps.sql):
-- rules that hold for every table and function, whichever job made them, and the gaps the jobs left
-- between them. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app, 0 is signed out. The answer, or the error's code and detail.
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
  return r;
end $$;

-- Whatever job made it ------------------------------------------------------------------------------------
select is((select string_agg(c.oid::regclass::text, ', ' order by 1) from pg_class c
            where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and c.relkind in ('r', 'p')
              and not c.relrowsecurity
              and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')), null,
  'row level security is on for every table');
select is((select string_agg(distinct p.oid::regprocedure::text, ', ') from pg_proc p
            where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
              and not coalesce(array_to_string(p.proconfig, ' ') ~ 'search_path=', false)), null,
  'every function that runs with more rights than its caller has a fixed search_path');
select is((select string_agg(p.proname, ' ' order by p.proname) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
              and p.proname !~ '^(staff|counter)_' and has_function_privilege('anon', p.oid, 'execute')),
  -- community_events and event_page are the events job's (docs/contracts/events-access.md): signed out, an
  -- event open to all shows its title, community, day and neighbourhood, and never its café.
  -- community_by_invite: an invite link says which community it is before anybody signs in.
  'app_start cafe_page check_request community_by_invite community_events event_page explore_cafes explore_map is_admin is_owner_at is_staff_at is_test_database ranked_cafes search_cafes sign_in_options use_counter_code',
  'what somebody signed out can call, besides what asks for a shift: add to this list on purpose only');
select is((select string_agg(p.proname, ' ' order by p.proname) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
              and p.proname in ('claim_pushes', 'report_pushes', 'pushes_to_check', 'check_pushes')), null,
  'the sender''s functions are the server''s alone');
select ok(not has_table_privilege(r::name, 'private.' || t, 'select, insert, update, delete'), r || ' cannot touch private.' || t)
  from unnest(array['anon', 'authenticated']) r, unnest(array['account_bans', 'banned_identities', 'app_terms_acceptances',
    'role_links', 'counter_codes', 'push_outbox', 'verification_reviewers', 'verification_tries', 'friends', 'friend_codes',
    'punch_shares', 'removed_roles', 'archived_accounts', 'files_to_erase']) t;

-- What more than one job wrote to -------------------------------------------------------------------------
create function pg_temp.words(p_table text, p_name text) returns text[] language sql as $$
  select array_agg(m[1]) from pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g') m
   where c.conrelid = p_table::regclass and c.conname = p_name
$$;
select ok(pg_temp.words('public.flags', 'flags_kind_check') @> array['large_order', 'review_burst', 'same_customer', 'late_scans',
    'organiser_staff', 'share_kept', 'share_ring', 'share_receiver'], 'every kind of flag is allowed');
select ok(pg_temp.words('public.visits', 'visits_method_check') @> array['pass', 'phone'], 'every way a visit is recorded');
-- One-time cards are gone (20270117100000), and nothing of them is left to call or to fill.
select ok(not pg_temp.words('public.flags', 'flags_kind_check') @> array['card_customer']
  and not pg_temp.words('public.visits', 'visits_method_check') @> array['card'], 'no flag and no visit by a one-time card');
select is((select count(*) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
             and p.prosrc ~ 'one_time_card|card_batch|card_tries|card_customer'), 0::bigint, 'no function reads one');
select ok(pg_temp.words('public.punch_ledger', 'punch_ledger_reason_check') @> array['visit', 'event_perk', 'card_full', 'undo',
    'share_out', 'share_in', 'card_open'], 'every reason in the ledger');
select ok(pg_temp.words('private.people_reports', 'people_reports_status_check') @> array['open', 'dismissed', 'photo_removed',
    'prompt_cleared', 'suspended', 'banned'], 'every answer to a report');
select is((select count(*) from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = 'tell'), 1::bigint, 'one function tells people things');

-- People and a café ---------------------------------------------------------------------------------------
insert into auth.users (id, created_at, raw_app_meta_data) select pg_temp.uid(n), now(), '{"provider": "google"}' from generate_series(1, 12) n;
update public.users u set display_name = 'P' || n || ' Example' from generate_series(1, 12) n where u.id = pg_temp.uid(n);
delete from public.admins;
insert into public.admins (user_id) values (pg_temp.uid(8)), (pg_temp.uid(9));
insert into private.verification_reviewers (user_id, scope) values (pg_temp.uid(7), 'women');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Joined Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.uid(201), pg_temp.uid(101), 'Joined Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Joined Area', 'Joinville', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.uid(301), pg_temp.uid(201), 'Barista', 'barista');
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(2));

-- 1 buys 8 drinks and gives 7 of the punches to 2, who has never been to the café.
create temp table bought as
select private.record_visit_core(c, b, pg_temp.uid(301), pg_temp.uid(1), 'pass', null, 91400, 8) as r
  from public.cafes c join public.brands b on b.id = c.brand_id where c.id = pg_temp.uid(201);
grant select on bought to public;
create function pg_temp.give() returns text language plpgsql as $$
declare
  v uuid := (select (r ->> 'visit_id')::uuid from bought);
  s jsonb := jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(2), 'punches', 7));
  p text := pg_temp.act(1, format('select public.share_preview(%L, %L)', v, s));
begin
  if p !~ '^\{' then return p; end if;
  return left(pg_temp.act(1, format('select public.share_punches(%L, %L, %L, %L)', v, s,
    array(select (x ->> 'id')::uuid from jsonb_array_elements(p::jsonb -> 'loses') x), gen_random_uuid())), 1);
end $$;
select is(pg_temp.give(), '{', '7 punches go to a friend');
update public.rewards set redeemed_at = now(), redeemed_cafe_id = cafe_id, redeemed_staff_id = pg_temp.uid(301) where user_id = pg_temp.uid(2);

-- The export ----------------------------------------------------------------------------------------------
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'google-140-1', pg_temp.uid(1), 'google', '{"sub": "google-140-1", "email": "one140@example.com"}', now(), now()),
  (gen_random_uuid(), 'google-140-2', pg_temp.uid(2), 'google', '{"sub": "google-140-2", "email": "two140@example.com"}', now(), now());
select is(pg_temp.act(1, 'select public.finish_sign_up((public.sign_in_options() ->> ''terms''), true)')::jsonb ->> 'finished', 'true', '1 accepts the terms');
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, decided_by, woman, reason, note) values
  (pg_temp.uid(1), array['straight', 'left', 'right'], now(), 'declined', true, 8, now(), now(), pg_temp.uid(7), null, 'turns', 'Slower, please'),
  (pg_temp.uid(2), array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), pg_temp.uid(7), true, null, '');
-- Both answered an event whose title says where it is. 2 is verified, 1 is not.
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.uid(600), 'Joined Circle', 'joined-circle', 'Book circle', 'Books', 'Joined Area', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  (pg_temp.uid(601), pg_temp.uid(600), pg_temp.uid(201), 'Books at Joined Café', now() + interval '1 day', now() + interval '26 hours', 10, 'confirmed');
-- And one for women, which 1 may not know of any more.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience) values
  (pg_temp.uid(602), pg_temp.uid(600), pg_temp.uid(201), 'Quiet evening', now() + interval '2 days', now() + interval '50 hours', 10, 'confirmed', 'women');
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.uid(601), pg_temp.uid(1), 'going'), (pg_temp.uid(601), pg_temp.uid(2), 'going'),
  (pg_temp.uid(602), pg_temp.uid(1), 'going'), (pg_temp.uid(602), pg_temp.uid(2), 'going');
insert into private.hangouts (id, starter_id, title, starts_at, people, area, city)
values (pg_temp.uid(701), pg_temp.uid(1), 'Example walk', now() + interval '1 day', 3, 'Test area', 'Test city');
insert into private.hangout_people (hangout_id, user_id) values (pg_temp.uid(701), pg_temp.uid(2));
create temp table exported as select pg_temp.act(n, 'select public.my_data()')::jsonb as d, n from generate_series(1, 2) n;
delete from public.event_rsvps where event_id in (pg_temp.uid(601), pg_temp.uid(602));
delete from private.hangouts where id = pg_temp.uid(701);
select is((select string_agg(concat_ws(' ', n, d #>> '{hangouts,started,0,title}', d #>> '{hangouts,asked,0,area}', d #>> '{hangouts,asked,0,city}'), ', ' order by n) from exported),
  '1 Example walk, 2 Test city', 'export: the hangouts they started, and of the ones they asked for only what a stranger reads: no neighbourhood where it would say which café');
select ok(d::text not like '%Example walk%', 'and not the title of somebody else''s') from exported where n = 2;
select is(d -> 'sign_ins', jsonb_build_array(jsonb_build_object('kind', 'google', 'since', now())), 'export: which sign-ins') from exported where n = 1;
select ok(d -> 'terms' @> '[{"adult": true}]' and jsonb_array_length(d -> 'terms') = 1 and d -> 'review_terms' = '[]', 'export: the terms accepted') from exported where n = 1;
select is((d #>> '{verification,0,state}') || ' ' || (d #>> '{verification,0,note}') || ' ' || jsonb_array_length(d -> 'verification'), 'declined Slower, please 1', 'export: their verification') from exported where n = 1;
select is((d #>> '{friends,0,name}') || ' ' || (d #>> '{shared_punches,0,way}') || ' ' || (d #>> '{shared_punches,0,punches}'), 'P2 given 7', 'export: friends by first name, and the punches they gave') from exported where n = 1;
select is((d #>> '{verification,0,woman}') || ' ' || (d #>> '{shared_punches,0,way}'), 'true received', 'export: 2 has their own') from exported where n = 2;
select ok(d ? 'page' and d ? 'visits' and d ? 'community_requests' and d ? 'suspensions', 'export: and all that was in it before') from exported where n = 1;
select is(jsonb_typeof(d #> '{chat,chats}') || ' ' || jsonb_typeof(d #> '{chat,reactions}') || ' ' || (d -> 'chat' ? 'show_read'), 'array array true', 'export: their chats, messages and reactions') from exported where n = 1;
select is((select string_agg(d #>> '{events,0,title}', ' | ' order by n) from exported), 'An event by Joined Circle | Books at Joined Café',
  'export: an event''s title does not say where it is to somebody who is not verified');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(d #> '{events,1}') k), case n when 1 then 'answered_at' else 'answer answered_at attended attended_at day recorded starts_at title' end,
  'export: ' || case n when 1 then 'of an event that is not available to them any more, only that they answered it, and when' else 'and all of it for a verified woman' end)
  from exported order by n;
select ok(d::text !~ 'example\.com|google-140|b1400000|P7', 'export: no address, no id, and not who judged') from exported;

-- Numbers of an event and its perk (20270104140000) ---------------------------------------------------------
-- They took a row anybody could make up from an id. One answer for every event, there or not.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience) values
  (pg_temp.uid(603), pg_temp.uid(600), pg_temp.uid(201), 'Women''s evening', now() + interval '1 day', now() + interval '26 hours', 10, 'confirmed', 'women');
select is(pg_temp.act(p.n, format('select public.%I(jsonb_populate_record(null::public.events, %L))', f, jsonb_build_object('id', pg_temp.uid(e.id), 'capacity', 10))), '42501',
    f || ': no answer about ' || e.what || ' for ' || p.who)
  from unnest(array['going_count', 'places_left', 'perk']) f,
       (values (601, 'an event open to all'), (603, 'one for women'), (999, 'one that does not exist')) e(id, what),
       (values (4, 'somebody not verified'), (2, 'a verified woman'), (0, 'somebody signed out')) p(n, who);
select ok(not has_function_privilege('authenticated', f, 'execute') and has_function_privilege('service_role', f, 'execute'), f || ' is the server''s')
  from unnest(array['public.going_count(public.events)', 'public.places_left(public.events)', 'public.perk(public.events)']) f;
select is(pg_temp.act(2, format('select concat_ws('' '', x ->> ''going'', x ->> ''places_left'', x ->> ''perk'') from public.event_page(%L) x', pg_temp.uid(603))), '0 10 none', 'the event''s own page still says it to who may see it');
select is(pg_temp.act(4, format('select public.event_page(%L)', pg_temp.uid(603))), null, 'and is not there for who may not');

-- A push about a verification -----------------------------------------------------------------------------
insert into public.devices (id, user_id, platform, push_token) values (pg_temp.uid(401), pg_temp.uid(1), 'android', 'ExponentPushToken[joined140]');
select private.tell(pg_temp.uid(1), 'community', 'We could not verify you yet', 'You can try again. The reason: Slower, please',
  '{"screen": "verification"}', 'verification:' || pg_temp.uid(501));
select is((select o.title || ' | ' || o.body from private.push_outbox o where o.user_id = pg_temp.uid(1) order by o.id desc limit 1),
  'A message from the Commotion team | Open the app to read it.', 'a locked screen says nothing about it');
select is((select n.body from public.notifications n where n.user_id = pg_temp.uid(1) and n.source_key like 'verification:%'),
  'You can try again. The reason: Slower, please', 'the list says the whole of it');

-- Leaving without a visit ---------------------------------------------------------------------------------
create function pg_temp.figures() returns text language sql as $$
  select (select count(*) || ' rows ' || sum(l.delta) from public.punch_ledger l where l.cafe_id = pg_temp.uid(201))
    || ', ' || (select count(*) from public.rewards r where r.cafe_id = pg_temp.uid(201) and r.redeemed_at is not null) || ' collected'
$$;
create temp table before_it as select pg_temp.figures() as f;
select ok(not exists (select 1 from public.visits v where v.user_id = pg_temp.uid(2))
      and (select f from before_it) like '%, 1 collected', '2 has no visit, and collected a reward');
select private.archive_account(pg_temp.uid(2));
select is(pg_temp.figures(), (select f from before_it), 'deleted: the café''s figures stay');
select ok(not exists (select 1 from public.users u where u.id = pg_temp.uid(2))
      and (select a.stand_in is not null from private.archived_accounts a where a.user_id = pg_temp.uid(2)), 'on an empty account');
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(2))), '[]'::jsonb, 'put back whole');
select is(pg_temp.figures() || ' ' || (select sum(l.delta) from public.punch_ledger l where l.user_id = pg_temp.uid(2)), (select f from before_it) || ' 1', 'with their own punches');
select private.archive_account(pg_temp.uid(2));
update private.archived_accounts a set erase_after = now() where a.user_id = pg_temp.uid(2) and a.restored_at is null;
select ok(private.erase_archive((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(2) and a.restored_at is null)), 'erased for good');
select is(pg_temp.figures(), (select f from before_it), 'and the figures stay after that too');

-- Backing out of a sign-up --------------------------------------------------------------------------------
insert into private.punch_shares (request_id, brand_id, cafe_id, from_user, to_user, punches)
values (gen_random_uuid(), pg_temp.uid(101), pg_temp.uid(201), pg_temp.uid(1), pg_temp.uid(4), 2);
select private.receive_share(s) from private.punch_shares s where s.to_user = pg_temp.uid(4);
select is(pg_temp.act(n, 'select public.leave_sign_up()'), w, why)
  from (values (3, 'true', 'nobody yet: the account goes'), (4, 'false', 'a friend gave them punches: it stays'),
               (7, 'false', 'a reviewer stays'), (9, 'false', 'and so does the team')) t(n, w, why);

-- Off the team, and off the verifications -----------------------------------------------------------------
select is(pg_temp.act(n, format(q, pg_temp.uid(8))), '42501', who || ': ' || q)
  from (values (0, 'signed out'), (1, 'a customer'), (7, 'a reviewer')) p(n, who),
       unnest(array['select public.team_remove_member(%L)', 'select public.team_remove_reviewer(%L)', 'select public.team_roles()']) q;
select is(pg_temp.act(9, format('insert into public.admins (user_id) values (%L)', pg_temp.uid(1))), '42501', 'nobody writes the team by hand');
select is(pg_temp.act(9, 'delete from public.admins'), '42501', 'or empties it');
select is(pg_temp.act(9, 'select count(*) from public.admins') || ' ' || pg_temp.act(1, 'select count(*) from public.admins'), '2 0', 'the team sees who is on it, others do not');

select is(pg_temp.act(9, format('select public.team_remove_reviewer(%L)', pg_temp.uid(1))), 'P0002 not_found', 'not a reviewer');
select is(pg_temp.act(9, 'select public.team_roles()')::jsonb -> 'reviewers' -> 0 ->> 'scope', 'women', 'the reviewers, and what each looks at');
select is(pg_temp.act(9, format('select public.team_remove_reviewer(%L)', pg_temp.uid(7))), '', 'a reviewer is taken off');
select is(pg_temp.act(7, 'select public.is_verification_reviewer()') || ' ' || pg_temp.act(7, 'select public.verification_queue()'), 'false 42501', 'and sees no request any more');

create temp table link as select pg_temp.act(8, 'select public.team_make_role_link(''team'', ''Back door'')')::jsonb as l;
select is(pg_temp.act(9, format('select public.team_remove_member(%L)', pg_temp.uid(1))), 'P0002 not_found', 'not on the team');
select is(pg_temp.act(9, format('select public.team_remove_member(%L)', pg_temp.uid(8))), '', 'a member is taken off');
select is(pg_temp.act(8, 'select public.is_admin()') || ' ' || pg_temp.act(8, 'select public.team_roles()'), 'false 42501', 'at once');
select is(pg_temp.act(8, format('select public.use_role_link(%L)', l ->> 'code')), 'CF102 withdrawn', 'and cannot come back by a link of their own') from link;
select is(pg_temp.act(9, format('select public.team_remove_member(%L)', pg_temp.uid(9))), '55000 last_on_team', 'the last one stays');
select is((select string_agg(concat_ws(' ', x ->> 'role', x ->> 'name', 'by', x ->> 'by'), ', ' order by x ->> 'role')
             from jsonb_array_elements(pg_temp.act(9, 'select public.team_roles()')::jsonb -> 'removed') x),
  'reviewer P7 Example by P9 Example, team P8 Example by P9 Example', 'and who did it is kept');

-- What a person reads of a notice (20270104120000) ---------------------------------------------------------
-- The key can hold the café of an event whose place the person may not know yet.
insert into public.notifications (user_id, kind, title, body, source_key)
values (pg_temp.uid(9), 'organiser', 'The café said yes', 'Not where', 'cafe_answer:1:77:x');
select is(pg_temp.act(9, 'select source_key from public.notifications limit 1'), '42501', 'nobody reads the key of a notice');
select is(pg_temp.act(9, 'select to_jsonb(n)::text from public.notifications n limit 1'), '42501', 'nor the whole row');
select is(pg_temp.act(9, 'select count(*) from public.notifications where source_key like ''%:77:%'''), '42501', 'nor tries one out');
select is(pg_temp.act(9, 'select title || '' | '' || body from public.notifications where title = ''The café said yes'''),
  'The café said yes | Not where', 'the notice itself is theirs');
select is((select string_agg(a.attname, ' ' order by a.attname) from pg_attribute a
            where a.attrelid = 'public.notifications'::regclass and a.attnum > 0 and not a.attisdropped
              and has_column_privilege('authenticated', a.attrelid, a.attnum, 'select')),
  'body created_at id kind read_at target title user_id', 'the columns the app reads, and no other');

select * from finish();
rollback;
