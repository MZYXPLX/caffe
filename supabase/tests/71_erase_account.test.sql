-- A deleted account is erased for good after 30 days: when, what is left and what is not, that a restore
-- works until then and says so after, that one failure stops nobody else, twice, and what stays of a
-- banned person. Files are in test 72. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '710000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.id('d1', n)
$$;
-- Every row of every table of ours and of sign-in, as text.
create function pg_temp.world() returns table (tab text, line text) language plpgsql as $$
declare
  t record;
begin
  for t in select n.nspname as s, c.relname as r from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'private', 'auth') and c.relkind = 'r' and has_table_privilege(c.oid, 'select') order by 1, 2 loop
    return query execute format('select %L::text, to_jsonb(x)::text from %I.%I x', t.s || '.' || t.r, t.s, t.r);
  end loop;
end $$;
-- The tables with something that says who person 1 was: id, name, number, email, Google account, words.
create function pg_temp.traces() returns text language sql as $$
  select string_agg(distinct w.tab, ', ' order by w.tab) from pg_temp.world() w
   where w.line ~* (pg_temp.uid(1)::text || '|zarmina|3007100001|zq71@example|google-71-1|green scarf')
$$;
create function pg_temp.archive_of(n integer) returns uuid language sql as $$
  select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(n) and a.restored_at is null
$$;
create function pg_temp.due(p_archive uuid) returns void language sql as $$
  update private.archived_accounts set erase_after = now() where id = p_archive
$$;
create function pg_temp.step() returns text language sql as $$
  select concat_ws(' ', s.step, s.error) from private.daily_step('erase_accounts') s
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300710000' || n from generate_series(1, 7) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update auth.users set email = 'zq71@example.com' where id = pg_temp.uid(1);
update public.users set display_name = 'Zarmina Q' where id = pg_temp.uid(1);
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'google-71-1', pg_temp.uid(1), 'google', '{"sub": "google-71-1", "email": "zq71@example.com"}', now(), now()),
  (gen_random_uuid(), 'google-71-5', pg_temp.uid(5), 'google', '{"sub": "google-71-5"}', now(), now());
insert into auth.audit_log_entries (instance_id, id, payload, created_at) values
  ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), json_build_object('actor_id', pg_temp.uid(1), 'actor_username', '923007100001', 'action', 'login'), now()),
  ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), json_build_object('actor_id', '00000000-0000-0000-0000-000000000000', 'action', 'user_deleted',
     'traits', json_build_object('user_id', pg_temp.uid(1), 'user_phone', '923007100001')), now()),
  ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), json_build_object('actor_id', pg_temp.uid(2), 'action', 'login'), now());
insert into public.admins (user_id) values (pg_temp.uid(7));
insert into public.devices (id, user_id, platform) select pg_temp.id('d1', n), pg_temp.uid(n), 'android' from generate_series(1, 2) n;
insert into private.device_secrets (device_id, totp_secret) select pg_temp.id('d1', n), extensions.gen_random_bytes(20) from generate_series(1, 2) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Erase Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Erase Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Erase Area', 'Lahore', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista 1', 'barista', null), (pg_temp.id('f1', 2), pg_temp.id('c1', 1), 'Barista 6', 'barista', pg_temp.uid(6));
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('a7', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-71'), pg_temp.id('a7', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now(), now() + interval '12 hours');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Erase Readers', 'erase-readers-71', 'Book circle', 'Books', 'Erase Area', 'Every Thursday');
insert into public.community_members (community_id, user_id) values (pg_temp.id('a1', 1), pg_temp.uid(1)), (pg_temp.id('a1', 1), pg_temp.uid(2));
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  (pg_temp.id('e1', 1), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Evening', now() - interval '1 hour', now() + interval '2 hours', 10, 'confirmed');
-- 1: a full card and 2 punches, at the event. 2: one drink.
insert into public.event_attendance (event_id, user_id) values (pg_temp.id('e1', 1), pg_temp.uid(1));
select public.staff_record_visit('tok-71', pg_temp.pass(1, 0), 8);
select public.staff_record_visit('tok-71', pg_temp.pass(2, 0), 1);
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, body)
select pg_temp.id('1e', n), pg_temp.id('c1', 1), pg_temp.uid(n), (select v.id from public.visits v where v.user_id = pg_temp.uid(n)), now(), 4, 'Good coffee.'
  from generate_series(1, 2) n;
insert into public.review_reports (review_id, reporter_id, source, reason, note) values
  (pg_temp.id('1e', 2), pg_temp.uid(1), 'customer', 'Fake or spam', 'I am Zarmina, with the green scarf'), (pg_temp.id('1e', 2), pg_temp.uid(3), 'customer', 'Fake or spam', 'Not a guest');
insert into private.people_reports (id, kind, thing, person_id, reporter_id, reason, note, snapshot) values
  (pg_temp.id('4e', 1), 'person', pg_temp.uid(1)::text, pg_temp.uid(1), pg_temp.uid(2), 'Rude or hateful', 'The one in the green scarf', '{"name": "Zarmina Q"}'),
  (pg_temp.id('4e', 2), 'person', pg_temp.uid(3)::text, pg_temp.uid(3), pg_temp.uid(1), 'Makes me feel unsafe', 'He followed me, I had a green scarf on', '{"name": "Person 3"}'),
  (pg_temp.id('4e', 3), 'person', pg_temp.uid(3)::text, pg_temp.uid(3), pg_temp.uid(2), 'Rude or hateful', 'Shouted', '{"name": "Person 3"}');
insert into public.flags (kind, cafe_id, user_id, detail, status, resolved_at, note) values
  ('large_order', pg_temp.id('c1', 1), pg_temp.uid(1), '{"drinks": 12}', 'dismissed', now(), 'Zarmina pays for the table');

-- The 30 days --------------------------------------------------------------------------------------------------
select is((select column_default from information_schema.columns where table_schema = 'private' and table_name = 'archived_accounts' and column_name = 'erase_after'),
  '(now() + ''30 days''::interval)', 'an archive, also one from before this change, has 30 days');
create function pg_temp.figures() returns text language sql as $$
  select concat_ws(' ', (select count(*) || '/' || sum(v.drinks) from public.visits v where v.cafe_id = pg_temp.id('c1', 1)),
    (select sum(p.delta) from public.punch_ledger p where p.brand_id = pg_temp.id('b1', 1)), (select count(*) from public.rewards r where r.brand_id = pg_temp.id('b1', 1)),
    (select count(*) from public.event_attendance a where a.event_id = pg_temp.id('e1', 1)))
$$;
create temp table before as select pg_temp.figures() as f;
select ok(pg_temp.traces() like '%public.users%', 'before: they are there');
select private.archive_account(pg_temp.uid(n)) from generate_series(1, 6) n where n <> 2;
create temp table archives as select a.id, a.user_id, a.stand_in from private.archived_accounts a;
select is((select count(*) from private.archived_accounts a where a.erase_after = now() + interval '30 days' and a.erased_at is null), 5::bigint, 'five accounts are deleted');
select is(pg_temp.step(), 'erase_accounts', 'the step runs');
select is((select count(*) from private.archived_accounts a where a.erased_at is null), 5::bigint, 'and erases nobody within the 30 days');
select ok(pg_temp.traces() like '%private.archived_accounts%', 'the archive holds it all');
select is(private.restore_account(pg_temp.archive_of(4)), '[]'::jsonb, 'one is put back');

-- Erased -----------------------------------------------------------------------------------------------------------
select pg_temp.due(id) from archives where user_id = pg_temp.uid(1);
select is(pg_temp.step(), 'erase_accounts', 'the 30 days of the first are over');
select is(pg_temp.traces(), null, 'nothing in any table says who it was');
select is(pg_temp.figures(), (select f from before), 'visits, drinks, punches, rewards and attendance are what they were');
select is((select count(distinct v.user_id) || ' ' || bool_and(v.device_id is null) from public.visits v join archives a on a.stand_in = v.user_id where a.user_id = pg_temp.uid(1)), '1 true',
  'on an empty account, with no phone');
select is((select concat_ws(' ', a.phone is null, a.email is null, a.raw_app_meta_data, u.display_name is null, u.phone is null, u.hidden_from_boards)
             from archives x join auth.users a on a.id = x.stand_in join public.users u on u.id = a.id where x.user_id = pg_temp.uid(1)),
  't t {"stands_in": true} t t t', 'which says nothing');
select ok(not exists (select 1 from pg_temp.world() w join archives a on a.user_id = pg_temp.uid(1) and w.line like '%' || a.stand_in || '%'
                       where w.tab not in ('auth.users', 'public.users', 'public.visits', 'public.rewards', 'public.punch_ledger', 'public.event_attendance')),
  'and nothing points at it');
select is((select concat_ws(' ', a.erased_at = now(), a.user_id is null, a.phone is null, a.stand_in is null, a.data, a.links)
             from private.archived_accounts a join archives x using (id) where x.user_id = pg_temp.uid(1)), 't t t t {} []', 'of the archive only its date is left');
select is((select string_agg(right(r.id::text, 1) || ' ' || r.note, ', ' order by r.id) from private.people_reports r), '2 , 3 Shouted',
  'a report about them is gone; one they sent stays without their words, and others stay whole');
select is((select string_agg(r.note, ',' order by r.note) from public.review_reports r), ',Not a guest', 'also on a review');
select is((select concat_ws(' ', f.detail, f.note is null) from public.flags f where f.cafe_id = pg_temp.id('c1', 1)), '{"drinks": 12} t', 'a flag keeps its number');
select is((select count(*) from auth.audit_log_entries e where e.payload ->> 'actor_id' = pg_temp.uid(2)::text), 1::bigint, 'the log of the sign-in keeps other people''s lines');
select throws_ok(format('select private.restore_account(%L)', (select id from archives where user_id = pg_temp.uid(1))), 'CF054', null, 'it cannot be put back');
select matches((select pg_temp.step()), '^erase_accounts$', 'the step runs again');
select is((select count(*) from private.archived_accounts a where a.erased_at is not null), 1::bigint, 'and changes nothing');
select throws_ok(format('update private.archived_accounts set phone = ''+923007100001'' where id = %L', (select id from archives where user_id = pg_temp.uid(1))), '23514', null, 'an erased archive stays empty');

-- An account that was put back ----------------------------------------------------------------------------------------
select pg_temp.due(id) from archives where user_id = pg_temp.uid(4);
select is(pg_temp.step(), 'erase_accounts', 'the old copy of it is due too');
select ok((select u.phone = '+923007100004' from public.users u where u.id = pg_temp.uid(4)), 'the account lives');
select ok((select a.erased_at is not null and a.data = '{}' from private.archived_accounts a join archives x using (id) where x.user_id = pg_temp.uid(4)), 'the copy is empty');
select throws_ok(format('select private.restore_account(%L)', (select id from archives where user_id = pg_temp.uid(4))), 'CF052', null, 'it was put back, and not erased');

-- One fails, and a banned one -----------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(7), 'role', 'authenticated')::text, true);
select public.team_ban_person(pg_temp.uid(5), 'Threatened somebody');
select set_config('request.jwt.claims', '', true);
create function pg_temp.break_one() returns trigger language plpgsql as $$
begin
  raise exception 'broken for the test' using errcode = 'P0001';
end $$;
create trigger break_one before update on private.archived_accounts for each row
  when (old.erased_at is null and new.erased_at is not null and old.phone = '+923007100003') execute function pg_temp.break_one();
select pg_temp.due(id) from archives where user_id in (pg_temp.uid(3), pg_temp.uid(5));
select is(pg_temp.step(), 'erase_accounts not erased: ' || (select id from archives where user_id = pg_temp.uid(3)) || ' P0001 broken for the test', 'one fails, and the log says which');
select ok((select a.erased_at is null and a.data ? 'auth.users' from private.archived_accounts a where a.user_id = pg_temp.uid(3)), 'it is as it was');
select ok((select a.erased_at is not null from private.archived_accounts a join archives x using (id) where x.user_id = pg_temp.uid(5)), 'the other is erased');
select is((select count(*) from private.account_bans), 0::bigint, 'the note of the ban goes with a banned person');
select is((select count(*) from private.banned_identities), 2::bigint, 'only two hashes stay, of the Google account and the number');
select ok(private.is_banned_identity('google', 'google-71-5') and private.is_banned_identity('phone', '+923007100005'), 'and the same sign-in is refused');
select ok(not private.is_banned_identity('google', 'google-71-1'), 'not that of a person who was not banned');
drop trigger break_one on private.archived_accounts;
select is(pg_temp.step(), 'erase_accounts', 'the next night the first goes too');
select ok((select a.erased_at is not null from private.archived_accounts a join archives x using (id) where x.user_id = pg_temp.uid(3)), 'erased');
select is((select a.erased_at from private.archived_accounts a where a.user_id = pg_temp.uid(6)), null, 'and who is not due still waits');

-- Deleting by hand for somebody -----------------------------------------------------------------------------------------------
select throws_ok(format('select private.archive_account(%L)', pg_temp.uid(1)), 'P0002', null, 'nobody is deleted twice');
select throws_ok(format('select private.archive_account(%L)', (select stand_in from archives where user_id = pg_temp.uid(1))), 'P0002', null, 'nor the empty account');

-- Put back while the Google account has a new account -------------------------------------------------------------------------------
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'google-71-2', pg_temp.uid(2), 'google', '{"sub": "google-71-2"}', now(), now());
select private.archive_account(pg_temp.uid(2));
insert into auth.users (id) values (pg_temp.uid(12));
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'google-71-2', pg_temp.uid(12), 'google', '{"sub": "google-71-2"}', now(), now());
select throws_ok(format('select private.restore_account(%L)', pg_temp.archive_of(2)), 'CF053', null, 'refused');

select is_empty($$
  select r.role, f.f from (values ('anon'), ('authenticated')) r(role), unnest(array['private.archive_account(uuid)', 'private.restore_account(uuid)',
      'private.erase_archive(uuid)', 'private.erase_accounts()', 'private.erase_files()']) f(f)
   where has_function_privilege(r.role, f.f, 'execute')
$$, 'no app role can archive, restore or erase');

select * from finish();
rollback;
