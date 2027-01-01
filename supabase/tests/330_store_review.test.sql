-- What the people who review the app do with the login in the notes (docs/STORE-LISTINGS.md section 4), one after the
-- other, on the review database as supabase/review/load.sql leaves it. Test 178 is about what the file writes. It is
-- copied beside the tests in the same way.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

truncate public.users, public.brands, public.communities, public.seasons cascade;
delete from auth.users;
insert into private.test_database default values on conflict do nothing;
create function pg_temp.account(p_id uuid, p_email text) returns void
language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at, raw_app_meta_data,
    raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, now(), now(),
    '{"provider": "email"}', '{}', '', '', '', '', '', '', '', '')
$$;
select pg_temp.account('33000000-0000-4000-8000-000000000001', 'reviewer@example.com');
select pg_temp.account('33000000-0000-4000-8000-000000000002', 'second@example.com');
select set_config('review.pin', '3300', true);

\o /dev/null
\ir review_load.inc
\o

create temporary table kept (key text primary key, value text);
create function pg_temp.keep(p_key text, p_value text) returns text language sql as $$
  insert into kept values (p_key, p_value) on conflict (key) do update set value = excluded.value returning value $$;
create function pg_temp.kept(p_key text) returns text language sql as $$ select value from kept where key = p_key $$;
create function pg_temp.login(n integer) returns uuid language sql immutable as
  $$ select ('33000000-0000-4000-8000-00000000000' || n)::uuid $$;

-- What the app is answered: 1 is the login in the notes, 2 the second one, 0 a phone where nobody is signed in.
-- An error comes back as its code and the word in its details.
create function pg_temp.app(n integer, q text) returns text language plpgsql as $$
declare
  v_answer text;
  v_detail text;
  v_was text := current_setting('role');
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.login(n), 'role', 'authenticated', 'amr', jsonb_build_array(
      jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now()))))::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into v_answer;
  exception when others then
    get stacked diagnostics v_answer = returned_sqlstate, v_detail = pg_exception_detail;
    v_answer := btrim(v_answer || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', v_was, true);
  perform set_config('request.jwt.claims', '', true);
  return v_answer;
end;
$$;
create function pg_temp.json(n integer, q text) returns jsonb language plpgsql as $$
declare
  v_answer constant text := pg_temp.app(n, q);
begin
  return v_answer::jsonb;
exception when invalid_text_representation then
  return jsonb_build_object('error', v_answer);
end;
$$;

-- Checking in at a café, and friends at a café -------------------------------------------------------------------

select is((select count(*) from public.cafes c
            where extensions.st_dwithin(c.location, extensions.st_point(74.344, 31.512, 4326)::extensions.geography, 150)
              and c.status = 'live'), 3::bigint,
  'three cafés are within 150 m of where the app places the reviewer (REVIEW_PLACE in app/src/data/location.ts)');
select is((select string_agg(c.name, ', ' order by c.name) from public.cafes c
            where extensions.st_dwithin(c.location, extensions.st_point(74.344, 31.512, 4326)::extensions.geography, 150)
              and private.inside_cafe_hours(c.hours, now(), now() + interval '1 minute')
              and private.inside_cafe_hours(c.hours, now() + interval '12 hours', now() + interval '12 hours 1 minute')),
  'Grove Coffee, Juniper, Paper Lane', 'and they are open at any hour');
select is((select count(*) filter (where has_card) || ' with a card, ' || count(*) filter (where not has_card) || ' without'
             from public.cafes), '12 with a card, 2 without', 'cafés with a punch card and without');
select is(pg_temp.json(1, 'select public.friends_at_cafes()') @? '$.** ? (@.name == "Sana")', true, 'a friend is at a café');
select is(pg_temp.json(1, 'select public.friends_at_cafes()')::text like '%' || private.sample_uuid('review/cafe/2') || '%', true,
  'at Juniper, beside the reviewer');
select pg_temp.keep('here', gen_random_uuid()::text);
select is(pg_temp.json(1, format('select public.check_in(%L, %L)', private.sample_uuid('review/cafe/13'), pg_temp.kept('here')))
            ->> 'id', pg_temp.kept('here'), 'the reviewer checks in at a café without a card');
select pg_temp.keep('here', gen_random_uuid()::text);
select is(pg_temp.json(1, format('select public.check_in(%L, %L)', private.sample_uuid('review/cafe/1'), pg_temp.kept('here')))
            ->> 'id', pg_temp.kept('here'), 'and at one with a card');
select matches(pg_temp.app(1, format('select public.share_check_in(%L, true, 1)', pg_temp.kept('here'))), '"share": true',
  'and lets friends see it');

-- Hangouts --------------------------------------------------------------------------------------------------------

select is(pg_temp.json(1, format('select public.start_hangout_now(%L, %L, %L, 3, false)', gen_random_uuid(),
  pg_temp.kept('here'), 'Coffee and a chat')) ->> 'status', 'on', 'the reviewer starts one now, where they are');
select set_config('t.now', (select h.id::text from private.hangouts h where h.start_key = private.sample_uuid('review/hangout/now')), true),
       set_config('t.later', (select h.id::text from private.hangouts h where h.starter_id = private.sample_uuid('review/person/4')), true),
       set_config('t.mine', (select h.id::text from private.hangouts h where h.starter_id = pg_temp.login(1) and h.ends_at is null), true);
select is(pg_temp.json(1, format('select public.hangout_page(%L)', current_setting('t.now'))) -> 'button' ->> 'kind', 'ask',
  'one of somebody else is on, to ask for');
select is(pg_temp.json(1, format('select public.ask_hangout(%L)', h)) -> 'mine' ->> 'status', 'asked', 'the reviewer asks to join ' || w)
  from (values (current_setting('t.now'), 'the one that is on'), (current_setting('t.later'), 'one on another day')) x(h, w);
select private.review_keep_fresh();
select is(pg_temp.json(1, format('select public.hangout_page(%L)', current_setting('t.now'))) -> 'mine' ->> 'status', 'asked',
  'which waits for its answer first');
update private.hangout_people set asked_at = asked_at - interval '2 minutes' where user_id = pg_temp.login(1) and state = 'asked';
select private.review_keep_fresh();
select ok(p -> 'mine' ->> 'status' = 'going' and p -> 'place' ->> 'kind' = 'cafe' and p ->> 'chat_id' is not null,
  'and after a minute the reviewer is in, with the place and the chat')
  from (select pg_temp.json(1, format('select public.hangout_page(%L)', h)) p
          from (values (current_setting('t.now')), (current_setting('t.later'))) x(h)) y;
select is((select count(*) from public.notifications n where n.user_id = pg_temp.login(1)
             and n.created_at = now() and n.target ->> 'screen' = 'hangout'), 2::bigint, 'and is told, each time');
select is(jsonb_array_length(pg_temp.json(1, format('select public.hangout_requests(%L)', current_setting('t.mine'))) -> 'waiting'), 2,
  'their own has two people who ask');
select is(jsonb_array_length(pg_temp.json(1, format('select public.answer_hangout_request(%L, %L, %L)', current_setting('t.mine'),
  private.sample_uuid('review/person/' || k), k = 6)) -> 'waiting'), n, 'the reviewer answers one, ' || n || ' left')
  from (values (6, 1), (9, 0)) x(k, n);
select set_config('t.chat', private.hangout_chat((select h.id from private.hangouts h
  where h.starter_id = private.sample_uuid('review/person/8')))::text, true);
select isnt(pg_temp.json(1, format('select public.send_chat_message(%L, %L, %L)', current_setting('t.chat'), gen_random_uuid(),
  'I am on my way')) ->> 'id', null, 'the reviewer writes in the chat of a hangout they are in');

-- The second account is not verified, and can be ------------------------------------------------------------------

select is(pg_temp.json(2, format('select public.hangout_page(%L)', current_setting('t.later'))) ->> 'verify', 'true',
  'the second account sees that it has to verify first');
select is(pg_temp.app(2, format('select public.ask_hangout(%L)', current_setting('t.later'))), 'CF164 verify', 'and is let in nowhere');
select set_config('t.try', pg_temp.json(2, 'select public.start_verification()')::text, true);
select set_config('role', 'postgres', true);
insert into storage.objects (bucket_id, name)
select t ->> 'bucket', t ->> 'path' from (values (current_setting('t.try')::jsonb -> 'video'), (current_setting('t.try')::jsonb -> 'picture')) x(t);
select is(pg_temp.json(2, format('select public.send_verification(%L, false, 8)', current_setting('t.try')::jsonb ->> 'id')) ->> 'state',
  'waiting', 'it sends a picture and a video');
update private.verification_tries set sent_at = sent_at - interval '2 minutes' where user_id = pg_temp.login(2);
select private.review_keep_fresh();
select is(pg_temp.json(2, 'select public.my_verification()') ->> 'verified', 'true', 'and is approved after a minute');
select is((select count(*) from private.verification_deletions d
            where d.path = current_setting('t.try')::jsonb -> 'video' ->> 'path'), 1::bigint, 'and the video has to go at once');

-- The punch card, a reward and its code ---------------------------------------------------------------------------

select is((select k.punches || ' of ' || coalesce(k.slots, b.card_slots) from public.cards k join public.brands b on b.id = k.brand_id
            where k.user_id = pg_temp.login(1) and b.name = 'Grove Coffee'), '6 of 8', 'a card in progress');
select pg_temp.keep('phone', pg_temp.json(1, $$select to_jsonb(d) from public.register_device('ios') d$$)::text);
select set_config('t.phone', (select d.id::text from public.devices d where d.user_id = pg_temp.login(1) and d.revoked_at is null), true),
       set_config('t.reward', (select r.id::text from public.rewards r where r.user_id = pg_temp.login(1) and r.redeemed_at is null limit 1), true);
select matches(pg_temp.json(1, format('select public.my_reward_digits(%L, %L)', current_setting('t.reward'), current_setting('t.phone')))
  ->> 'digits', '^[0-9]{4}$', 'a full card, with the code of its reward');

select pg_temp.app(1, format('select public.accept_review_terms(%L)', private.review_terms_version()));
select isnt(pg_temp.json(1, format('select public.post_review(%L, 5, 5, 4, 5, %L, %L)', private.sample_uuid('review/cafe/1'), '{Quiet}',
  'A calm place.')) ->> 'id', null, 'the reviewer writes a review');

-- Friends, and sharing punches -------------------------------------------------------------------------------------

select set_config('t.order', pg_temp.json(1, 'select public.my_shareable_orders()') -> 0 ->> 'visit_id', true);
select isnt(current_setting('t.order'), '', 'an order of today can be shared');
select matches(pg_temp.app(1, format('select public.share_punches(%L, %L, %L, %L)', current_setting('t.order'),
  jsonb_build_array(jsonb_build_object('person_id', private.sample_uuid('review/person/3'), 'punches', 1)), '{}', gen_random_uuid())),
  '"punches": 1', 'with the friend');
select is(pg_temp.json(n, 'select public.add_friend(''https://thecommotion.app/f/7e57c0de7e57c0de7e57c0de7e57c0de'')') ->> 'status',
  'added', 'the code in the picture makes a friend of login ' || n) from generate_series(1, 2) n;

-- Events: going, walking in, posting, answering -----------------------------------------------------------------

select is(pg_temp.json(1, format('select public.rsvp_going(%L)', private.sample_uuid('review/event/tonight'))) ->> 'status', 'going',
  'the reviewer goes to an event tonight');
select is(pg_temp.json(1, format('select public.walk_in(%L)', private.sample_uuid('review/event/now'))) ->> 'walk_in', 'true',
  'and walks in to one that is on');

-- Tickets: the reviewer's own two, and the one in the picture (review/ticket-code.png), which the reviewer scans as a host.
-- Test 410 shows that the same code is nothing on any other database.
create function pg_temp.scans(n integer, k text default 'now-host') returns text language sql as $$
  select concat_ws(' ', a ->> 'status', a #>> '{guest,name}', a ->> 'error') from pg_temp.json(n, format('select public.scan_ticket(%L, %L, %L)',
    private.sample_uuid('review/event/' || k), 'CT1.7E5771C37E5771C37E5771C37E5771C3', gen_random_uuid())) a
$$;
create function pg_temp.later(p_by interval) returns void language sql as $$
  update public.event_attendance set created_at = created_at - p_by where event_id = private.sample_uuid('review/event/now-host');
  select private.review_keep_fresh()
$$;
select is(pg_temp.json(1, format('select public.open_ticket(%L)', private.sample_uuid('review/event/' || k))) ->> 'state', 'ready', 'the reviewer has a ticket for ' || w)
  from (values ('tonight', 'the one tonight'), ('now', 'the one that is on')) x(k, w);
select is(pg_temp.scans(1), 'in Saad Khan', 'the reviewer scans the ticket in the picture: the guest is in');
select is(pg_temp.scans(1), 'used', 'a second time it is used, as any ticket');
select pg_temp.later('1 minute');
select is(pg_temp.scans(1), 'used', 'also a minute later');
select pg_temp.later('5 minutes');
select is(pg_temp.scans(1), 'in Saad Khan', 'after five the guest can come in again');
select is(pg_temp.scans(2), '42501 not_host', 'the other login is no host and learns nothing');
select is((select count(*) from private.event_tickets t where t.expires_at > clock_timestamp() + interval '140 seconds'), 1::bigint, 'it is the only ticket that lasts');
select set_config('t.posted', gen_random_uuid()::text, true), set_config('t.asked', gen_random_uuid()::text, true);
select is(pg_temp.json(1, format('select public.post_event(%L, %L, %L, %L, %L, %L, 10)', e, private.sample_uuid('review/community/games'),
  private.sample_uuid('review/cafe/' || k), 'A game after work', pg_temp.at_day(2, time '17:00'), pg_temp.at_day(2, time '19:00'))) ->> 'live', l, w)
  from (values (current_setting('t.posted'), 13, 'true', 'posted at a café without a card it is on at once'),
               (current_setting('t.asked'), 5, 'false', 'at a café with a card the café is asked')) x(e, k, l, w);
select set_config('t.join', private.sample_uuid('review/event/Strategy night')::text, true);
select is((select count(*) from public.event_rsvps r where r.event_id = current_setting('t.join')::uuid and r.status = 'pending'), 2::bigint,
  'two people ask to come to an event of the reviewer''s community');
select isnt(pg_temp.json(1, format('select public.answer_join_request(%L, %L, %L)', current_setting('t.join'),
  private.sample_uuid('review/person/13'), 'approve')), null, 'the reviewer answers');
select is((select r.status::text from public.event_rsvps r where r.event_id = current_setting('t.join')::uuid
             and r.user_id = private.sample_uuid('review/person/13')), 'going', 'and that person is going');

-- The owner's side, on the same phone ------------------------------------------------------------------------------

select is(pg_temp.app(1, 'select string_agg(o.name, '', '') from public.owner_cafes() o'), 'Ferrow', 'the reviewer owns one café');
select is(jsonb_array_length(pg_temp.json(1, format('select to_jsonb(array(select q from public.owner_event_requests(%L) q))',
  private.sample_uuid('review/cafe/5')))) >= 1, true, 'where a request waits for an answer');
select is(pg_temp.app(1, format('select public.owner_answer_event(%L, true)', current_setting('t.asked'))) !~ '^[0-9A-Z]{5}( |$)', true,
  'the reviewer says yes to their own event');
select is((select e.status::text from public.events e where e.id = current_setting('t.asked')::uuid), 'confirmed', 'which is on now');
select is(pg_temp.app(1, format('select public.owner_cafe(%L)', private.sample_uuid('review/cafe/1'))), '42501', 'and has no other café');

-- The counter: the owner's code, the PIN from the console, and a customer who is not there -----------------------

select set_config('t.code', pg_temp.json(1, format('select public.make_counter_code(%L)', private.sample_uuid('review/cafe/5'))) ->> 'code', true);
select set_config('t.counter', pg_temp.json(0, format('select public.use_counter_code(%L)', current_setting('t.code'))) ->> 'counter_secret', true);
select isnt(current_setting('t.counter'), '', 'the phone becomes the counter of Ferrow');
select set_config('t.shift', (select x.shift_token from public.counter_unlock(current_setting('t.counter'),
  private.sample_uuid('review/barista/5'), '3300') x), true);
select isnt(current_setting('t.shift'), '', 'the barista''s PIN opens a shift');
select set_config('t.scan', pg_temp.app(0, format('select public.staff_scan_digits(%L, %L)', current_setting('t.shift'), '4827')), true);
select ok(current_setting('t.scan')::jsonb ->> 'status' = 'ok' and current_setting('t.scan')::jsonb ->> 'reward_id' is not null,
  'four digits show a customer with a full card');
select matches(pg_temp.app(0, format('select public.staff_redeem_reward(%L, %L, %L)', current_setting('t.shift'),
  current_setting('t.scan')::jsonb ->> 'payload', current_setting('t.scan')::jsonb ->> 'reward_id')), '"status": "redeemed"', 'the reward is given');
select matches(pg_temp.app(0, format('select public.staff_record_visit(%L, %L, 2)', current_setting('t.shift'),
  current_setting('t.scan')::jsonb ->> 'payload')), '"punches_added": 2', 'and two punches');
select private.review_keep_fresh();
select is(pg_temp.json(0, format('select public.staff_scan_digits(%L, %L)', current_setting('t.shift'), '4827')) ->> 'status', 'ok',
  'the same digits work again');
select matches(pg_temp.app(0, format('select x.status from public.counter_turn_off(%L, %L, %L) x', current_setting('t.counter'),
  private.sample_uuid('review/owner/reviewer'), '3300')), '^ok$', 'the owner''s PIN turns the counter off');

-- Reporting, blocking and deleting ---------------------------------------------------------------------------------

select is(pg_temp.app(1, format('select public.report_person(%L, %L, %L)', private.sample_uuid('review/person/8'),
  'Rude or hateful', '')) !~ '^[0-9A-Z]{5}( |$)', true, 'the reviewer reports somebody');
select is(pg_temp.app(1, format('select public.block_person(%L)', private.sample_uuid('review/person/8'))) !~ '^[0-9A-Z]{5}( |$)', true,
  'and blocks them');
select pg_temp.app(2, 'select public.delete_my_account()');
select is((select count(*) from auth.users u where u.id = pg_temp.login(2)), 0::bigint, 'the second account can be deleted');
select is((select count(*) from auth.users u where u.id = pg_temp.login(1)), 1::bigint, 'and the first is still there');

-- A day later, at any hour -----------------------------------------------------------------------------------------

update private.check_ins set created_at = created_at - interval '1 day', ends_at = ends_at - interval '1 day'
 where user_id <> pg_temp.login(1);
update private.hangouts set starts_at = starts_at - interval '1 day', ends_at = ends_at - interval '1 day' where start_key = private.sample_uuid('review/hangout/now');
update public.events set starts_at = starts_at - interval '1 day', ends_at = ends_at - interval '1 day'
 where id = any (array(select private.sample_uuid('review/event/' || k) from unnest(array['now', 'now-host', 'tonight', 'tonight-host']) k));
update public.visits set created_at = created_at - interval '1 day' where user_id = pg_temp.login(1);
update private.reward_digits set expires_at = expires_at - interval '2 days';
update private.event_tickets set expires_at = expires_at - interval '31 days';
update public.event_attendance set created_at = created_at - interval '1 day';
select is(pg_temp.scans(1), 'CF251 over', 'a day later "Open table" would be over,');
update public.event_requests set requested_at = requested_at - interval '3 days', answer_by = answer_by - interval '3 days';
select is(pg_temp.json(1, 'select public.my_shareable_orders()'), '[]', 'a day later nothing can be shared,');
select private.review_keep_fresh();
select is(jsonb_array_length(pg_temp.json(1, 'select public.my_shareable_orders()')), 1, 'and a minute after that something can');
select is(pg_temp.json(1, 'select public.friends_at_cafes()') @? '$.** ? (@.name == "Sana")', true, 'the friend is at the café');
select is((select private.hangout_is_now(h) and h.starts_at < now() from private.hangouts h where h.id = current_setting('t.now')::uuid), true,
  'the hangout is on');
select is((select count(*) from public.events e where e.id = any (array[private.sample_uuid('review/event/now'),
  private.sample_uuid('review/event/now-host')]) and e.status = 'confirmed' and now() between e.starts_at and e.ends_at - interval '90 minutes'),
  2::bigint, 'two events are on, for an hour and a half at least');
select is((select count(*) from public.events e where e.id = any (array[private.sample_uuid('review/event/tonight'),
  private.sample_uuid('review/event/tonight-host')]) and e.status = 'confirmed' and e.starts_at > now()
  and e.starts_at <= now() + interval '20 hours'), 2::bigint, 'and two are tonight');
select is((select count(*) from private.reward_digits k where k.digits = '4827' and k.expires_at > now()), 1::bigint, 'the digits at the counter work');
select is((select count(*) from public.event_requests q where q.cafe_id = private.sample_uuid('review/cafe/5') and q.status = 'open'
             and q.answer_by > now()), 1::bigint, 'and the owner has a new request');
select is(pg_temp.scans(1), 'in Saad Khan', 'and the ticket in the picture works');
select set_config('t.before', (select count(*)::text from public.visits), true);
select private.review_keep_fresh();
select is((select count(*)::text from public.visits), current_setting('t.before'), 'a run with nothing to do does nothing');

-- Nobody can run it, and it is for this database alone -----------------------------------------------------------------

select is(has_function_privilege(r, 'private.review_keep_fresh()', 'execute'), false, r || ' cannot run it') from unnest(array['anon', 'authenticated']) r;
select is(private.test_logins(), 'customer', 'no role is given after the file has run');
update private.event_tickets set expires_at = clock_timestamp() - interval '1 second';
insert into private.sample_rows (kind, id, n) values ('cafe', gen_random_uuid(), 1);
select throws_ok('select private.review_keep_fresh()', '42501', null, 'it refuses the test database, which holds the sample world');
select is(pg_temp.scans(1), 'out_of_date', 'and without it the ticket in the picture runs out, as any other');
delete from private.sample_rows;
delete from private.test_database;
select throws_ok('select private.review_keep_fresh()', '42501', null, 'it refuses a database that is not marked');

select * from finish();
rollback;
