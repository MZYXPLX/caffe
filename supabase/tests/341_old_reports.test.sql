-- Reports of every kind and warnings go a year after the answer. What is open waits, and a photo that a report keeps
-- hidden stays hidden (20270217100000_taken_off_is_erased.sql).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('34100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.step() returns text language sql as $$
  select concat_ws(' ', s.step, s.error) from private.daily_step('old_reports') s
$$;
insert into auth.users (id, phone) select pg_temp.uid(n), '92300341000' || n from generate_series(1, 3) n;

create function pg_temp.report(k integer, p_kind text, p_status text, answered interval, p_thing text default null) returns void language sql as $$
  insert into private.people_reports (id, kind, thing, person_id, reporter_id, reason, note, snapshot, created_at, status, answered_at)
  values (pg_temp.uid(k), p_kind, coalesce(p_thing, 'thing ' || k), case when p_kind not in ('community', 'event') then pg_temp.uid(1) end, pg_temp.uid(2),
          case when p_kind in ('community', 'event') then 'Selling or spam' else 'Rude or hateful' end, 'What happened', '{"name": "A name"}',
          now() - interval '3 years', p_status, now() - answered)
$$;
create function pg_temp.reports() returns text language sql as $$
  select string_agg(right(r.id::text, 3)::integer::text, ' ' order by r.id) from private.people_reports r where r.id::text like '34100000%'
$$;
create function pg_temp.warnings() returns text language sql as $$
  select string_agg(right(f.id::text, 3)::integer::text, ' ' order by f.id) from public.flags f where f.id::text like '34100000%'
$$;

-- Of each kind: 1x just before the limit, 2x just after, 3x open for three years.
select pg_temp.report(10 + n::integer, k, 'dismissed', interval '1 year' - interval '1 second'), pg_temp.report(20 + n::integer, k, 'dismissed', interval '1 year'),
       pg_temp.report(30 + n::integer, k, 'open', null)
  from unnest(array['person', 'photo', 'hangout', 'message', 'payment', 'community', 'event']) with ordinality t(k, n);
-- And of each answer.
select pg_temp.report(40, 'community', 'actioned', interval '2 years'), pg_temp.report(41, 'person', 'suspended', interval '2 years'),
       pg_temp.report(42, 'person', 'banned', interval '2 years'), pg_temp.report(43, 'person', 'prompt_cleared', interval '2 years'),
       pg_temp.report(44, 'hangout', 'hangout_removed', interval '2 years'), pg_temp.report(45, 'message', 'message_removed', interval '2 years');

insert into public.flags (id, kind, user_id, status, created_at, resolved_at) values
  (pg_temp.uid(60), 'large_order', pg_temp.uid(1), 'dismissed', now() - interval '3 years', now() - interval '1 year' + interval '1 second'),
  (pg_temp.uid(61), 'large_order', pg_temp.uid(1), 'dismissed', now() - interval '3 years', now() - interval '1 year'),
  (pg_temp.uid(62), 'check_in_burst', pg_temp.uid(1), 'actioned', now() - interval '3 years', now() - interval '2 years'),
  (pg_temp.uid(63), 'share_ring', pg_temp.uid(1), 'open', now() - interval '3 years', null),
  -- Answered before the time of an answer was written down.
  (pg_temp.uid(64), 'large_order', null, 'dismissed', now() - interval '3 years', null);

-- Photos that a report hides. Page: 1 on it, 2 on it with a dismissed report, 3 removed by the team. Chat: 1 there, 2 deleted.
insert into private.page_photos (id, user_id, path, position, removed_at, removed_by_team, removed_reason) values
  (pg_temp.uid(101), pg_temp.uid(1), pg_temp.uid(1) || '/1.jpg', 1, null, false, null),
  (pg_temp.uid(102), pg_temp.uid(1), pg_temp.uid(1) || '/2.jpg', 2, null, false, null),
  (pg_temp.uid(103), pg_temp.uid(1), pg_temp.uid(1) || '/3.jpg', 3, now() - interval '2 years', true, 'Not a photo of you');
select pg_temp.report(50, 'photo', 'suspended', interval '2 years', pg_temp.uid(101)::text),
       pg_temp.report(51, 'photo', 'dismissed', interval '2 years', pg_temp.uid(102)::text),
       pg_temp.report(52, 'photo', 'photo_removed', interval '2 years', pg_temp.uid(103)::text);
insert into private.chats (id, kind) values (pg_temp.uid(200), 'friends');
insert into private.chat_members (id, chat_id, user_id) values (pg_temp.uid(201), pg_temp.uid(200), pg_temp.uid(1)), (pg_temp.uid(202), pg_temp.uid(200), pg_temp.uid(2));
insert into private.chat_photos (id, user_id, path) select pg_temp.uid(210 + k), pg_temp.uid(1), pg_temp.uid(1) || '/chat' || k || '.jpg' from generate_series(1, 2) k;
insert into private.chat_messages (id, chat_id, member_id, client_id, seq, rev, photo_id, deleted_at)
select pg_temp.uid(220 + k), pg_temp.uid(200), pg_temp.uid(201), pg_temp.uid(230 + k), k, k, pg_temp.uid(210 + k), case k when 2 then now() end from generate_series(1, 2) k;
select pg_temp.report(53, 'message', 'suspended', interval '2 years', pg_temp.uid(221)::text),
       pg_temp.report(54, 'message', 'suspended', interval '2 years', pg_temp.uid(222)::text);
create function pg_temp.hidden() returns text language sql as $$
  select concat_ws(' ', private.photo_held(pg_temp.uid(101)), private.photo_held(pg_temp.uid(102)), private.chat_photo_held(pg_temp.uid(221)))
$$;
select is(pg_temp.hidden(), 't f t', 'a photo of the page and one of a chat are hidden by a report');

select is(pg_temp.step(), 'old_reports', 'the nightly step goes well');
select is(pg_temp.reports(), '11 12 13 14 15 16 17 31 32 33 34 35 36 37 50 53',
  'of every kind: what was answered a year ago goes, a second later stays, open stays, and the two that hide a photo stay');
select is(pg_temp.hidden(), 't f t', 'so no photo comes back into sight');
select is(pg_temp.warnings(), '60 63', 'the same for warnings');
select is(pg_temp.step(), 'old_reports', 'a second time at once');
select is(pg_temp.reports() || ' / ' || pg_temp.warnings(), '11 12 13 14 15 16 17 31 32 33 34 35 36 37 50 53 / 60 63', 'changes nothing');

-- Taken off by the person: the report goes with the photo, not before, for it could be put back until then.
update private.page_photos set removed_at = now() - interval '29 days' where id = pg_temp.uid(101);
select pg_temp.step();
select ok(private.photo_held(pg_temp.uid(101)), 'off the page for 29 days: the report still holds it');
update private.page_photos set removed_at = now() - interval '30 days' where id = pg_temp.uid(101);
update private.chat_messages set deleted_at = now() where id = pg_temp.uid(221);
select private.forget_removed_page_parts();
select pg_temp.step();
select is(pg_temp.reports(), '11 12 13 14 15 16 17 31 32 33 34 35 36 37', 'once the photo and the message are gone, their reports go');

-- What hangs on a report goes with it.
select pg_temp.report(55, 'message', 'dismissed', interval '1 year');
insert into private.chat_report_openings (report_id, opened_by) values (pg_temp.uid(55), pg_temp.uid(3));
select pg_temp.step();
select is((select count(*) from private.chat_report_openings o where o.report_id = pg_temp.uid(55)), 0::bigint, 'who of the team opened it goes too');

-- A report that went while an account was deleted does not stop its way back.
select private.archive_account(pg_temp.uid(1));
update private.people_reports set answered_at = now() - interval '1 year' where id = pg_temp.uid(11);
update public.flags set resolved_at = now() - interval '1 year' where id = pg_temp.uid(60);
select pg_temp.step();
select is(pg_temp.reports() || ' / ' || pg_temp.warnings(), '12 13 14 15 16 17 31 32 33 34 35 36 37 / 63', 'gone while the account is away');
select lives_ok($$ select private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(1))) $$, 'the account is put back');
select is((select count(*) from private.people_reports r where r.person_id = pg_temp.uid(1)), 9::bigint, 'with the reports there still are');

-- Very many.
insert into private.people_reports (kind, thing, reason, snapshot, status, answered_at)
select 'event', 'many ' || k, 'Selling or spam', '{}', 'actioned', now() - interval '1 year' - k * interval '1 minute' from generate_series(1, 3000) k;
insert into public.flags (kind, status, resolved_at)
select 'large_order', 'actioned', now() - interval '1 year' - k * interval '1 minute' from generate_series(1, 3000) k;
select is(pg_temp.step(), 'old_reports', 'thousands in one night');
select is((select count(*) from private.people_reports where status <> 'open' and answered_at <= now() - interval '1 year')
  || ' ' || (select count(*) from public.flags where status <> 'open' and resolved_at <= now() - interval '1 year'), '0 0', 'all of them');

select ok(not has_function_privilege('authenticated', 'private.forget_old_reports()', 'execute')
      and not has_function_privilege('anon', 'private.forget_old_reports()', 'execute'), 'nobody calls it from the app');
select * from finish();
rollback;
