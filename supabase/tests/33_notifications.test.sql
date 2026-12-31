-- Notifications (7.8, 7.9), the settings of 7.3, when 18.3 is asked, and push tokens. Each kind is
-- made by the real happening, told once, and read only by its person. Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- The leaderboard's notices as they are once it shows; 190_quiet_xp.test.sql has them hidden.
create or replace function private.leaderboard_shown() returns boolean language sql stable set search_path = '' as 'select true';

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '330000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- The one value a query gives when person n runs it in the app (0: signed out), or "SQLSTATE detail".
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case when n = 0 then '{"role": "authenticated"}'
    else json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- What news() read and removed, for the check at the end.
create temp table told (kind text not null, words text not null);
-- What person n was told since the last look: "kind | title | body | screen", in order. Then gone.
create function pg_temp.news(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(concat_ws(' | ', x.kind, x.title, x.body, x.target ->> 'screen'), E'\n' order by x.id), 'nothing')
    into r from public.notifications x where x.user_id = pg_temp.uid(n);
  insert into told select x.kind, x.title || ' ' || x.body from public.notifications x where x.user_id = pg_temp.uid(n);
  delete from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;
create function pg_temp.keep(k text, v text) returns void language sql as $$
  select set_config('caffe_test.' || k, v, true)
$$;
create function pg_temp.kept(k text) returns text language sql as $$ select current_setting('caffe_test.' || k, true) $$;
-- A code window counts once and only -1, 0 and 1 are accepted: three scans per customer.
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.id('d1', n)
$$;
create function pg_temp.rec(n integer, drinks integer, step integer, e integer default null) returns text language sql as $$
  select public.staff_record_visit('tok-33', pg_temp.pass(n, step), drinks, pg_temp.id('e1', e)) ->> 'visit_id'
$$;
create function pg_temp.event(e integer) returns text language sql as $$
  select format('%L', pg_temp.id('e1', e))
$$;
create function pg_temp.answer(e integer, person integer, words text) returns text language sql as $$
  select pg_temp.act(21, format('select public.answer_join_request(%L, %L, %L)', pg_temp.id('e1', e), pg_temp.uid(person), words))
$$;

-- Fixtures. 20 and 23 own café 1, 24 owned it before, 21 organises and 22 is co-host, 5 to 14 are
-- members, the rest customers. Events: 1 is on; 2 (4 places) and 3 (approval) are ahead.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230033000' || lpad(n::text, 2, '0') from generate_series(1, 26) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Qandeel' || substr(id::text, 35, 2)
 where id in (select pg_temp.uid(n) from generate_series(1, 26) n);
insert into public.devices (id, user_id, platform)
select pg_temp.id('d1', n), pg_temp.uid(n), 'android' from generate_series(1, 6) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.id('d1', n), extensions.gen_random_bytes(20) from generate_series(1, 6) n;
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b1', 1), 'Notice Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Notice Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Notice Area ' || n, 'Lahore',
       (case n when 3 then 'paused' else 'live' end)::public.cafe_status
  from generate_series(1, 3) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id, created_at, removed_at) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista', 'barista', null, now(), null),
  (pg_temp.id('f1', 20), pg_temp.id('c1', 1), 'Boss', 'owner', pg_temp.uid(20), now(), null),
  (pg_temp.id('f1', 23), pg_temp.id('c1', 1), 'Other boss', 'owner', pg_temp.uid(23), now(), null),
  (pg_temp.id('f1', 24), pg_temp.id('c1', 1), 'Old boss', 'owner', pg_temp.uid(24), now() - interval '9 days', now() - interval '1 day');
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('a7', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-33'), pg_temp.id('a7', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now(), now() + interval '12 hours');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Notice Readers', 'notice-readers-33', 'Book circle', 'Books', 'Notice Area 1', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(21), 'organiser', 'Organiser'),
  (pg_temp.id('a1', 1), pg_temp.uid(22), 'co-host', 'Co-host');
insert into public.community_members (community_id, user_id)
select pg_temp.id('a1', 1), pg_temp.uid(n) from unnest(array[5, 6, 21]) n;
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins)
select pg_temp.id('e1', n), pg_temp.id('a1', 1), pg_temp.id('c1', 1), title, now() + s, now() + s + interval '3 hours', places, 'confirmed', who, who = 'women', true
  from (values (1, 'On now', interval '-1 hour', 40, 'open'), (2, 'Small table', interval '5 days', 4, 'open'),
               (3, 'Ladies only', interval '6 days', 4, 'women')) t(n, title, s, places, who);
delete from public.notifications;

-- Words -----------------------------------------------------------------------------------
select is(private.when_text('2026-11-12 16:00+00'), 'Thu 12 Nov, 9 pm', 'a time in Lahore');
select is(private.when_text('2026-11-01 03:05+00'), 'Sun 1 Nov, 8:05 am', 'with minutes, before noon');
select is(private.when_text('2026-10-31 19:00+00'), 'Sun 1 Nov, 12 am', 'and at midnight');

-- Cards and XP ------------------------------------------------------------------------------
select pg_temp.keep('v1', pg_temp.rec(1, 2, -1));
select is((select x.target from public.notifications x where x.user_id = pg_temp.uid(1)),
  jsonb_build_object('screen', 'card', 'cafeId', pg_temp.id('c1', 1)), 'the target has the ids of the screen');
select pg_temp.rec(1, 2, -1);
select is(pg_temp.news(1), 'punches | 2 punches at Notice Café 1 | 4 more for your reward. | card',
  'a scan is told, and its repeat is not');
select pg_temp.keep('v2', pg_temp.rec(1, 5, 0));
select is(pg_temp.news(1), 'punches | 5 punches at Notice Café 1 | Your card is full. A free drink is ready. | card'
    || E'\nreward_ready | Your reward is ready at Notice Café 1 | 1 free drink. Get it at the counter. | reward',
  'a full card and its reward');
select public.staff_redeem_reward('tok-33', pg_temp.pass(1, 1),
  (select r.id from public.rewards r where r.user_id = pg_temp.uid(1)));
select is(pg_temp.news(1), 'reward_used | You used your reward at Notice Café 1 | 1 free drink. Your card is at 1 of 6. | card',
  'a reward used at the counter');

select pg_temp.keep('v3', pg_temp.rec(2, 1, -1));
select is(pg_temp.news(2), 'punches | 1 punch at Notice Café 1 | 5 more for your reward. | card', 'one punch');
select public.staff_undo_visit('tok-33', pg_temp.kept('v3')::uuid);
select is(pg_temp.news(2), 'visit_undone | A visit was undone at Notice Café 1 | 1 punch and the XP from that visit were taken off. | card', 'its undo');
select pg_temp.keep('v4', pg_temp.rec(3, 0, -1, 1));
select is(pg_temp.news(3), 'nothing', 'checked in at an event with no drink: no punches to tell');
select public.staff_undo_visit('tok-33', pg_temp.kept('v4')::uuid);
select is(pg_temp.news(3), 'visit_undone | A visit was undone at Notice Café 1 | The XP from that visit was taken off. | leaderboard', 'and its undo');

insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select pg_temp.id('ca', 1), s.id, 'new_cafes', '{"goal": 1}', 'Visit one new café', 'One new café', 80, s.starts_at, s.ends_at
  from public.seasons s where s.id = private.season_for('Lahore', now());
select pg_temp.keep('v5', pg_temp.rec(4, 1, -1));
select alike(pg_temp.news(4), '%challenge | Challenge complete | Visit one new café. +80 XP added. | challenges%', 'a challenge');
select public.staff_undo_visit('tok-33', pg_temp.kept('v5')::uuid);
select pg_temp.news(4);

-- The month that has just ended, and one before it.
insert into public.seasons (id, city, starts_at, ends_at)
select pg_temp.id('5e', n), 'Testpur', (m.month - make_interval(months => n)) at time zone 'Asia/Karachi',
       (m.month - make_interval(months => n - 1)) at time zone 'Asia/Karachi'
  from (select date_trunc('month', now() at time zone 'Asia/Karachi') as month) m, generate_series(1, 2) n;
insert into public.season_totals (user_id, season_id, xp)
select pg_temp.uid(4), pg_temp.id('5e', n), 1240 from generate_series(1, 2) n;
select private.close_seasons(now() + interval '20 minutes');
select is(pg_temp.news(4), (select 'season | ' || to_char(s.starts_at at time zone 'Asia/Karachi', 'FMMonth')
    || ' is done. You finished #1 | 1,240 XP. A new season has started. | season' from public.seasons s where s.id = pg_temp.id('5e', 1)),
  'the season that has just ended; an older one that closes late is not news');

-- Reviews -----------------------------------------------------------------------------------
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars)
values (pg_temp.id('1e', 1), pg_temp.id('c1', 1), pg_temp.uid(1), pg_temp.kept('v1')::uuid, now(), 5);
select pg_temp.act(20, format('select public.owner_reply_review(%L, %L)', pg_temp.id('1e', 1), 'Thank you.'));
select pg_temp.act(23, format('select public.owner_reply_review(%L, %L)', pg_temp.id('1e', 1), 'Thank you, see you soon.'));
select is((select count(*) || ' ' || min(x.body) from public.notifications x where x.user_id = pg_temp.uid(1)),
  '1 Thank you, see you soon.', 'an edited reply is one notification, with the new words');
select is(pg_temp.act(20, format('select public.owner_delete_reply(%L)', pg_temp.id('1e', 1))), '', 'the reply goes');
select is(pg_temp.news(1), 'nothing', 'and takes its notification with it');

select pg_temp.act(20, format('select public.owner_report_review(%L, %L)', pg_temp.id('1e', 1), 'Fake or spam'));
update public.review_reports set status = 'dismissed', resolved_at = now() where review_id = pg_temp.id('1e', 1);
select is(pg_temp.news(20), 'owner | The Commotion team checked your report | The review stays up. | ownerReviews', 'a report the team checked');
select isnt(pg_temp.news(23), 'nothing', 'every owner hears it');
select is(pg_temp.news(24), 'nothing', 'someone who owned the café before does not');
select is(pg_temp.news(1), 'nothing', 'nor does the writer');
insert into public.review_reports (review_id, reporter_id, source, reason)
values (pg_temp.id('1e', 1), pg_temp.uid(2), 'customer', 'Fake or spam');
update public.review_reports set status = 'dismissed', resolved_at = now() where source = 'customer';
select is(pg_temp.news(20) || pg_temp.news(1) || pg_temp.news(2), 'nothingnothingnothing', 'a customer''s report is told to nobody');

-- A proposal and its answer -------------------------------------------------------------------
create temp table asked as
select pg_temp.act(21, format('select public.propose_event(%L, %L, ''October read'', %L, %L, 10, '''', ''open'', ''weekly'')',
  pg_temp.id('a1', 1), pg_temp.id('c1', 1), t.at, t.at + interval '2 hours'))::jsonb as r, t.at
  from (select date_trunc('hour', now()) + interval '8 days' as at) t;
select is(pg_temp.news(20), (select 'owner | An event request is waiting | Notice Readers: October read, ' || private.when_text(at) || '. | ownerRequest' from asked),
  'the owner hears of a weekly proposal once');
select is(pg_temp.news(23) = 'nothing', false, 'and so does the other owner');
select is(pg_temp.news(5), 'nothing', 'the members hear nothing yet');
select pg_temp.act(20, format('select public.owner_answer_event(%L, true)', r -> 'event_ids' ->> 0)) from asked;
select is(pg_temp.news(5), (select 'community | Notice Readers has a new event | October read, ' || private.when_text(at) || ', in Notice Area 1. | event' from asked),
  'the café said yes: a member hears of it, once, with the neighbourhood and not the café');
select is(pg_temp.news(21), 'organiser | Notice Café 1 accepted October read | It is on your community''s page now. | organiser',
  'the organiser, a member too, hears only the answer');
select isnt(pg_temp.news(22), 'nothing', 'the co-host as well');
select is(pg_temp.news(20) || pg_temp.news(23), 'nothingnothing', 'the café does not tell itself');

create temp table refused as
select pg_temp.act(21, format('select public.propose_event(%L, %L, ''Late one'', %L, %L, 10)',
  pg_temp.id('a1', 1), pg_temp.id('c1', 1), now() + interval '9 days', now() + interval '9 days 2 hours'))::jsonb as r;
select pg_temp.act(20, format('select public.owner_answer_event(%L, false, %L)', r -> 'event_ids' ->> 0, 'We are closed that evening.')) from refused;
select is(pg_temp.news(21), 'organiser | Notice Café 1 declined Late one | We are closed that evening. | organiser', 'declined, with the café''s reason');
select is(pg_temp.news(5), 'nothing', 'the members hear nothing of it');
select pg_temp.news(n) from unnest(array[6, 20, 22, 23]) n;

-- Places --------------------------------------------------------------------------------------
select pg_temp.act(n, 'select public.rsvp_going(' || pg_temp.event(2) || ')') from generate_series(5, 9) n;
select is((select string_agg(pg_temp.news(n), ',') from generate_series(5, 9) n), 'nothing,nothing,nothing,nothing,nothing',
  'what a person does themselves is not told');
select pg_temp.act(5, 'select public.rsvp_cancel(' || pg_temp.event(2) || ')');
select is(pg_temp.news(9), 'event | You have a place at Small table | A place opened. You are going. | event', 'the first on the waitlist gets the place');

select pg_temp.act(n, 'select public.rsvp_going(' || pg_temp.event(3) || ')') from generate_series(10, 13) n;
select is((select count(*) from public.notifications x where x.user_id = pg_temp.uid(22) and x.kind = 'organiser'), 4::bigint, 'each request to join is told');
select alike(pg_temp.news(21), 'organiser | Someone wants to join Ladies only | They are waiting for your answer. | joinRequests%', 'with no name');
select pg_temp.answer(3, 10, 'approve');
select is(pg_temp.news(10), (select 'event | You are going to Ladies only | ' || private.when_text(e.starts_at) || ' at Notice Café 1. | event'
  from public.events e where e.id = pg_temp.id('e1', 3)), 'approved');
select pg_temp.answer(3, 11, 'decline');
select is(pg_temp.news(11), 'event | Ladies only could not take you | The organisers could not give you a place. | event', 'declined');
select pg_temp.answer(3, 12, 'waitlist');
select is(pg_temp.news(12), 'event | You have a place at Ladies only | A place opened. You are going. | event', 'put on the waitlist with room: only the place is told');
select pg_temp.act(n, 'select public.rsvp_going(' || pg_temp.event(3) || ')') from generate_series(14, 15) n;
select pg_temp.answer(3, n, 'approve') from generate_series(14, 15) n;
select pg_temp.answer(3, 13, 'waitlist');
select is(pg_temp.news(13), 'event | Ladies only is full | You are on the waitlist. | event', 'and when it is full, the waitlist');
select pg_temp.news(n) from unnest(array[14, 15, 21, 22]) n;

-- Moved and cancelled -------------------------------------------------------------------------
select pg_temp.act(21, 'select public.rsvp_going(' || pg_temp.event(2) || ')');
create temp table moved as select date_trunc('hour', now()) + interval '4 days' as at;
select pg_temp.act(21, format('select public.change_event(%s, p_starts_at => %L, p_ends_at => %L)', pg_temp.event(2), at, at + interval '2 hours')) from moved;
select is(pg_temp.news(20), (select 'owner | An event request is waiting | Notice Readers asks for a new time or café for Small table: ' || private.when_text(at) || '. | ownerRequest' from moved),
  'a new time is a request to the café');
select is(pg_temp.news(6), 'nothing', 'and no news before the café says yes');
select pg_temp.act(20, 'select public.owner_answer_event(' || pg_temp.event(2) || ', true)');
select is(pg_temp.news(6), (select 'event | Small table has moved | It is now ' || private.when_text(at) || ' at Notice Café 1. You keep your place. | event' from moved), 'then everyone going hears it');
select is(pg_temp.news(21), (select 'organiser | Notice Café 1 accepted Small table | The new time is ' || private.when_text(at) || '. | organiser' from moved), 'the organiser hears the answer');
select is(pg_temp.news(5), 'nothing', 'someone who cancelled hears nothing');
select pg_temp.act(21, 'select public.cancel_event(' || pg_temp.event(2) || ', ''The host is ill.'')');
select is(pg_temp.news(6), 'event | Small table is cancelled | The host is ill. | event', 'cancelled, with the reason');
select is(pg_temp.news(21), 'nothing', 'not told to who cancelled it');
select pg_temp.act(22, 'select public.cancel_event(' || pg_temp.event(3) || ')');
select is(pg_temp.news(13), 'event | Ladies only is cancelled | The organisers cancelled this event. | event', 'also to someone waiting, and with no reason given');

-- Announcements --------------------------------------------------------------------------------
select pg_temp.news(n) from generate_series(1, 26) n;
create temp table posted as
select pg_temp.act(21, format('select public.post_announcement(%L, %L)', pg_temp.id('a1', 1), 'We read chapter two.'))::jsonb ->> 'id' as id;
select is((select x.title || ' | ' || x.body from public.notifications x where x.user_id = pg_temp.uid(5)),
  'An announcement from Notice Readers | We read chapter two.', 'an announcement reaches a member');
select is(pg_temp.news(21) || pg_temp.news(7), 'nothingnothing', 'not its writer, nor anyone else');
select pg_temp.act(22, format('select public.delete_announcement(%L)', id)) from posted;
select is(pg_temp.news(5), 'nothing', 'taken off the page, it leaves the list');

-- History is not news ---------------------------------------------------------------------------
select private.tell(pg_temp.uid(5), 'punches', 'Old', 'Old', null, 'old', now() - interval '2 days');
select is(pg_temp.news(5), 'nothing', 'what happened days ago is not told');

-- Reading ---------------------------------------------------------------------------------------
insert into public.notifications (user_id, kind, title, body, source_key, created_at) values
  (pg_temp.uid(5), 'punches', 'New', 'b', 'k1', now()), (pg_temp.uid(5), 'punches', 'Older', 'b', 'k2', now() - interval '29 days'),
  (pg_temp.uid(5), 'punches', 'Too old', 'b', 'k3', now() - interval '30 days'), (pg_temp.uid(6), 'punches', 'Theirs', 'b', 'k1', now());
create function pg_temp.reads(n integer) returns text language sql as $$
  select pg_temp.act(n, $q$select string_agg(title || case when read_at is null then '' else ' read' end, ', ' order by created_at desc) from public.notifications$q$)
$$;
select is(pg_temp.reads(5), 'New, Older', 'a person reads their own, for 30 days');
select pg_temp.act(5, format('select public.mark_notification_read(%s)', (select x.id from public.notifications x where x.title = 'Theirs')));
select is(pg_temp.reads(6), 'Theirs', 'nobody marks someone else''s');
select pg_temp.act(5, format('select public.mark_notification_read(%s)', (select x.id from public.notifications x where x.title = 'New')));
select is(pg_temp.reads(5), 'New read, Older', 'one is read');
select pg_temp.act(5, 'select public.mark_all_notifications_read()');
select is(pg_temp.reads(5) || '; ' || pg_temp.reads(6), 'New read, Older read; Theirs', 'then all of them, and only their own');
select is(pg_temp.act(5, $$insert into public.notifications (user_id, kind, title, body, source_key) values (auth.uid(), 'punches', 'x', 'x', 'x')$$), '42501', 'nobody writes one');
select is(pg_temp.act(5, 'update public.notifications set read_at = null'), '42501', 'nor changes one');
select is(pg_temp.act(0, 'select public.mark_all_notifications_read()'), '42501', 'signed out: nothing');
select is(pg_temp.act(5, 'select public.delete_old_notifications()'), '42501', 'the daily job is not for people');
select is(public.delete_old_notifications(), 1, 'it deletes what is past 30 days');
select is((select count(*) from public.notifications x where x.user_id = pg_temp.uid(5)), 2::bigint, 'and nothing else');
select ok(not has_table_privilege('anon', 'public.notifications', 'select'), 'nobody signed out reads any');

-- Settings ----------------------------------------------------------------------------------------
select is(pg_temp.act(7, 'select public.my_settings()')::jsonb -> 'switches',
  '{"punches": true, "rewards": true, "challenges": true, "events": true, "season": false, "hangouts": true, "friend_hangouts": true}'::jsonb, 'the switches as they start');
select ok((s -> 'area') = 'null' and s -> 'areas' ? 'Notice Area 2' and not s -> 'areas' ? 'Notice Area 3', 'no home area yet, and the areas with a live café')
  from (select pg_temp.act(7, 'select public.my_settings()')::jsonb as s) t;
select pg_temp.act(7, $$select public.set_notice_switch('punches', false)$$);
select pg_temp.act(7, $$select public.set_notice_switch('season', true)$$);
select pg_temp.act(7, $$select public.set_home_area('Notice Area 2')$$);
select is(pg_temp.act(7, 'select public.my_settings()')::jsonb - 'areas',
  '{"area": "Notice Area 2", "switches": {"punches": false, "rewards": true, "challenges": true, "events": true, "season": true, "hangouts": true, "friend_hangouts": true}}'::jsonb, 'each is kept');
select is(pg_temp.act(8, 'select public.my_settings()')::jsonb -> 'area', 'null'::jsonb, 'for that person only');
select is(pg_temp.act(7, $$select public.set_notice_switch('chat', true)$$), '22023', 'no such switch');
select is(pg_temp.act(7, $$select public.set_notice_switch('punches', null)$$), '22023', 'on or off');
select is(pg_temp.act(7, $$select public.set_home_area('Notice Area 3')$$), '22023', 'an area with no live café');
select is(pg_temp.act(0, 'select public.my_settings()'), '42501', 'signed out: no settings');

-- Asking (18.3) -------------------------------------------------------------------------------------
create function pg_temp.due(n integer) returns text language sql as $$ select pg_temp.act(n, 'select public.notice_ask_due()') $$;
select is(pg_temp.due(25), 'false', 'nothing has happened yet: not on the first launch');
select is(pg_temp.due(10), 'true', 'going to a first event');
select pg_temp.rec(6, 1, -1);
select is(pg_temp.due(6), 'true', 'a first punch');
select pg_temp.act(6, 'select public.mark_notice_asked()');
select pg_temp.act(6, 'select public.mark_notice_asked()');
select is(pg_temp.due(6), 'false', 'asked once, and a repeated call is not a second time');
update private.person_settings set asked_at = now() - interval '1 hour' where user_id = pg_temp.uid(6);
select pg_temp.rec(6, 5, 0);
select is(pg_temp.due(6), 'true', 'once more after a full card');
select pg_temp.act(6, 'select public.mark_notice_asked()');
select pg_temp.rec(6, 6, 1);
select is(pg_temp.due(6), 'false', 'then never again');

-- Push tokens ---------------------------------------------------------------------------------------
create function pg_temp.token(n integer, d integer, t text) returns text language sql as $$
  select pg_temp.act(n, format('select public.set_push_token(%L, %L)', pg_temp.id('d1', d), t))
$$;
create function pg_temp.tokens() returns text language sql as $$
  select string_agg(coalesce(d.push_token, '-'), ' ' order by d.id) from public.devices d where d.id in (pg_temp.id('d1', 1), pg_temp.id('d1', 2))
$$;
select pg_temp.token(1, 1, 'token-a');
select is(pg_temp.token(2, 1, 'token-b') || ' ' || pg_temp.tokens(), 'P0002 token-a -', 'stored on your own phone, not on someone else''s');
select pg_temp.token(2, 2, 'token-a');
select is(pg_temp.tokens(), '- token-a', 'a token is one phone''s');
select pg_temp.token(2, 2, null);
select is(pg_temp.tokens(), '- -', 'removed');
select pg_temp.token(2, 2, 'token-c');
select pg_temp.act(2, format('select public.revoke_device(%L)', pg_temp.id('d1', 2)));
select is(pg_temp.tokens() || ' ' || pg_temp.token(2, 2, 'token-d'), '- - P0002', 'signing out removes it, and that phone takes no other');

-- Nobody's details ------------------------------------------------------------------------------------
insert into told select x.kind, x.title || ' ' || x.body from public.notifications x;
select is((select string_agg(distinct t.kind, ' ' order by t.kind) from told t),
          'challenge community event organiser owner punches reward_ready reward_used season visit_undone', 'every kind is here for the next check; a reply, the café''s own words, went with its review reply above');
select is((select count(*) from told t where t.words ~ 'Qandeel|92300'), 0::bigint, 'no person''s name or number in any of them');

select * from finish();
rollback;
