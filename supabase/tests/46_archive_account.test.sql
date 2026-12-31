-- Deleting an account archives it, and the team can put it back (D114): nothing is lost, the round trip,
-- what no longer fits, who is refused, and that no future table is forgotten. Names are invented.
-- What the person and everybody else see of a deletion is in test 34.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '460000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- As person n in the app, whose session was opened with a code `ago`; null: the token does not say.
create function pg_temp.act(n integer, q text, ago interval default null) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')
    || case when ago is null then '{}'::jsonb else jsonb_build_object('amr', jsonb_build_array(
         jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now() - ago)::bigint))) end)::text, true);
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
create function pg_temp.pass(n integer, step integer) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s where s.device_id = pg_temp.id('d1', n)
$$;
-- An order; with an event, of somebody whose ticket its host has scanned.
create function pg_temp.rec(tok text, n integer, drinks integer, step integer, e integer default null) returns jsonb language plpgsql as $$
begin
  insert into public.event_attendance (event_id, user_id, how) select pg_temp.id('e1', e), pg_temp.uid(n), 'scan' where e is not null on conflict do nothing;
  return public.staff_record_visit(tok, pg_temp.pass(n, step), drinks);
end $$;

create function pg_temp.leave(n integer) returns text language sql as $$
  select pg_temp.act(n, 'select public.delete_my_account()', '1 minute')
$$;
-- Every row of every table of ours and of sign-in. A check-in count is one number a month, however many rows.
create function pg_temp.world() returns table (tab text, line jsonb) language plpgsql as $$
declare
  t record;
begin
  for t in select n.nspname as s, c.relname as r from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'private', 'auth') and c.relkind = 'r'
              and c.relname not in ('archived_accounts', 'cafe_month_check_ins', 'cafe_day_visits') and has_table_privilege(c.oid, 'select') order by 1, 2 loop
    return query execute format('select %L::text, to_jsonb(x) from %I.%I x', t.s || '.' || t.r, t.s, t.r);
  end loop;
  return query select 'private.cafe_month_check_ins'::text, jsonb_build_object('cafe', k.cafe_id, 'month', k.month, 'n', sum(k.check_ins))
    from private.cafe_month_check_ins k group by k.cafe_id, k.month having sum(k.check_ins) <> 0;
  return query select 'private.cafe_day_visits'::text, jsonb_build_object('cafe', k.cafe_id, 'day', k.day, 'scanned', k.scanned, 'n', sum(k.visits))
    from private.cafe_day_visits k group by k.cafe_id, k.day, k.scanned having sum(k.visits) <> 0;
end $$;
-- The tables where a row of one is not in the other, with how many.
create function pg_temp.missing(p_from text, p_in text) returns text language plpgsql as $$
declare
  v text;
begin
  execute format('select string_agg(t.tab || '' '' || t.n, '', '' order by t.tab)
    from (select d.tab, count(*) as n from (select * from %I except all select * from %I) d group by d.tab) t', p_from, p_in) into v;
  return v;
end $$;
create function pg_temp.archive_of(n integer) returns private.archived_accounts language sql as $$
  select a from private.archived_accounts a where a.user_id = pg_temp.uid(n) and a.restored_at is null
$$;

-- No table is forgotten ------------------------------------------------------------------------------
-- The archive follows the foreign keys. These are the shapes it cannot follow. If one of these fails for
-- a table you added: give its key to the person "on delete cascade" or "on delete set null", one column,
-- and the table a primary key. A column that means a person needs the foreign key at all.
create function pg_temp.not_covered() returns text language sql as $$
  with recursive gone(tab) as (
    select 'auth.users'::regclass::oid
    union
    select c.conrelid from pg_constraint c join gone g on g.tab = c.confrelid
      join pg_class r on r.oid = c.conrelid
     where c.contype = 'f' and c.confdeltype = 'c' and r.relnamespace <> 'auth'::regnamespace
  ), keys as (
    select c.*, format('%s.%s', r.relnamespace::regnamespace, r.relname) as child
      from pg_constraint c join gone g on g.tab = c.confrelid join pg_class r on r.oid = c.conrelid
     where c.contype = 'f' and r.relnamespace <> 'auth'::regnamespace
  )
  select string_agg(distinct t.what, '; ' order by t.what) from (
    select k.child || ': ' || k.conname || ' has more than one column' as what from keys k where cardinality(k.conkey) > 1
    union all
    select k.child || ': no primary key' from keys k
     where not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indisprimary)
    union all
    -- A key that stops the deletion is all right where the row goes by another key, or where the row it
    -- points at stays: staff rows and visits do.
    select k.child || ': ' || k.conname || ' neither cascades nor is set to null' from keys k
     where k.confdeltype not in ('c', 'n') and k.conrelid not in (select g.tab from gone g)
       and k.confrelid not in ('public.cafe_staff'::regclass, 'public.visits'::regclass)
    union all
    select format('%s.%s: %s looks like a person and has no foreign key', r.relnamespace::regnamespace, r.relname, a.attname)
      from pg_attribute a join pg_class r on r.oid = a.attrelid
     where r.relkind = 'r' and r.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and not a.attisdropped
       and ((a.atttypid = 'uuid'::regtype and a.attname ~ '(user|person|member|author|owner|sender|reporter)_id$')
            or a.attname ~ '(^|_)phone$')
       and not exists (select 1 from pg_constraint c where c.contype = 'f' and c.conrelid = r.oid and a.attnum = any (c.conkey))
       and format('%s.%s.%s', r.relnamespace::regnamespace, r.relname, a.attname) not in (
         -- The person themself, a café's own number, the invites (archived by number), the archive, and the
         -- bans, which outlast the account and go with the archive (test 71).
         'public.users.phone', 'public.cafes.phone', 'private.card_invites.phone',
         'private.archived_accounts.user_id', 'private.archived_accounts.phone', 'private.account_bans.user_id')
  ) t
$$;
select is(pg_temp.not_covered(), null, 'every table that points at a person goes into the archive; any named here does not');

-- Tables as somebody may add them later, two that are fine and three that are not.
create table public.later_notes (id bigint generated always as identity primary key, user_id uuid not null references public.users (id) on delete cascade, note text not null);
create table public.later_replies (id uuid primary key default gen_random_uuid(), note_id bigint not null references public.later_notes (id) on delete cascade, seen_by uuid references public.users (id) on delete set null, twice text generated always as ('x') stored);
create table public.later_blocks (id integer primary key, user_id uuid references public.users (id));
create table public.later_loose (id integer primary key, user_id uuid);
create table public.later_keyless (user_id uuid references public.users (id) on delete cascade);
select is(pg_temp.not_covered(), 'public.later_blocks: later_blocks_user_id_fkey neither cascades nor is set to null; public.later_keyless: no primary key; public.later_loose: user_id looks like a person and has no foreign key',
  'the check names a table that is not covered');
drop table public.later_blocks, public.later_loose, public.later_keyless;

-- Fixtures, as in test 34 -----------------------------------------------------------------------------
insert into auth.users (id, phone)
select pg_temp.uid(n), '92300460000' || n from generate_series(1, 9) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(2, 9) n);
update public.users set display_name = 'Zarmina Q' where id = pg_temp.uid(1);
insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(2));
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.id('d1', n), pg_temp.uid(n), 'android', 'token-46-' || n from generate_series(1, 3) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.id('d1', n), extensions.gen_random_bytes(20) from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text)
select pg_temp.id('b1', n), 'Leaving Brand ' || n, 6, '6 punches = 1 free drink' from generate_series(1, 3) n;
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', n), 'Leaving Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Leaving Area', 'Lahore', 'live'
  from generate_series(1, 3) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id, created_at) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Barista 1', 'barista', null, now()),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 2), 'Zari', 'barista', pg_temp.uid(1), now()),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 3), 'Barista 3', 'barista', null, now()),
  (pg_temp.id('f1', 4), pg_temp.id('c1', 1), 'Boss 4', 'owner', pg_temp.uid(4), now()),
  (pg_temp.id('f1', 5), pg_temp.id('c1', 1), 'Zari', 'owner', pg_temp.uid(1), now()),
  (pg_temp.id('f1', 6), pg_temp.id('c1', 2), 'Boss 6', 'owner', pg_temp.uid(6), now()),
  (pg_temp.id('f1', 7), pg_temp.id('c1', 3), 'Boss 6', 'owner', pg_temp.uid(6), now());
insert into public.counter_devices (id, cafe_id, created_by) select pg_temp.id('a7', n), pg_temp.id('c1', n), pg_temp.uid(4) from generate_series(1, 3) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-46-' || n), pg_temp.id('a7', n), pg_temp.id('c1', n), pg_temp.id('f1', n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), 'Leavers ' || n, 'leavers-46-' || n, 'Book circle', 'Books', 'Leaving Area', 'Every Thursday' from generate_series(1, 2) n;
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(5), 'organiser', 'Five'), (pg_temp.id('a1', 1), pg_temp.uid(1), 'co-host', 'Zarmina');
insert into public.community_members (community_id, user_id)
select pg_temp.id('a1', c), pg_temp.uid(n) from (values (1, 1), (2, 1), (1, 2), (1, 3)) t(c, n);
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e1', n), pg_temp.id('a1', 2), pg_temp.id('c1', 3), 'Evening ' || n, now() + s, now() + s + interval '3 hours', 4, 'confirmed'
  from (values (1, interval '-1 hour'), (2, interval '5 days')) t(n, s);
update public.events set walk_ins = true;
insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select pg_temp.id('ca', 1), s.id, 'new_cafes', '{"goal": 1}', 'Visit one new café', 'One new café', 80, s.starts_at, s.ends_at
  from public.seasons s where s.id = private.season_for('Lahore', now());

-- 1: a full card and 2 punches at café 3, one drink at the event there. 2: a visit at café 3 and one
-- given by 1 at café 2. 1, 2 and 7 are going to event 2.
select pg_temp.rec('tok-46-3', 1, 8, -1);
select public.staff_redeem_reward('tok-46-3', pg_temp.pass(1, 1), (select r.id from public.rewards r where r.user_id = pg_temp.uid(1)));
select pg_temp.rec('tok-46-3', 1, 5, 0, 1);
select pg_temp.rec('tok-46-3', 2, 2, -1, 1);
select pg_temp.rec('tok-46-2', 2, 1, 0);
select pg_temp.act(n, format('select public.rsvp_going(%L)', pg_temp.id('e1', 2))) from unnest(array[1, 2, 7]) n;
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, body)
select pg_temp.id('1e', n), pg_temp.id('c1', 3), pg_temp.uid(n), (select min(v.id::text)::uuid from public.visits v where v.user_id = pg_temp.uid(n) and v.cafe_id = pg_temp.id('c1', 3)), now(), 4, 'Good coffee.'
  from generate_series(1, 2) n;
select pg_temp.act(6, format('select public.owner_reply_review(%L, ''Thanks, Zarmina.'')', pg_temp.id('1e', 1)));
insert into public.review_reports (review_id, reporter_id, source, reason) values (pg_temp.id('1e', 2), pg_temp.uid(1), 'customer', 'Fake or spam');
insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(1), pg_temp.uid(2)), (pg_temp.uid(3), pg_temp.uid(1));
select pg_temp.act(1, format('select public.post_announcement(%L, ''Bring a pen.'')', pg_temp.id('a1', 1)));
select pg_temp.act(1, $$select public.set_home_area('Leaving Area')$$);
insert into private.card_invites (phone, brand_id, day, status) values ('+923004600001', pg_temp.id('b1', 3), current_date, 'sent');
insert into public.flags (kind, cafe_id, user_id, detail) values ('large_order', pg_temp.id('c1', 3), pg_temp.uid(1), '{"drinks": 12}');


-- And what test 34 does not need.
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at)
values (gen_random_uuid(), pg_temp.uid(1)::text, pg_temp.uid(1), 'phone', jsonb_build_object('sub', pg_temp.uid(1), 'phone', '923004600001'), now(), now());
update auth.users set encrypted_password = 'not-a-real-hash', phone_confirmed_at = now(), raw_user_meta_data = '{"a": 1}' where id = pg_temp.uid(1);
insert into private.staff_pins (cafe_staff_id, pin_hash) values (pg_temp.id('f1', 2), '$2a$06$notarealhashnotarealhash'), (pg_temp.id('f1', 6), '$2a$06$notarealhashnotarealhash');
insert into private.staff_pin_failures (cafe_staff_id, failed_count) values (pg_temp.id('f1', 2), 2);
insert into private.pass_failures (device_id) values (pg_temp.id('d1', 1));
insert into public.admins (user_id) values (pg_temp.uid(1));
insert into public.review_terms_acceptances (user_id, version) values (pg_temp.uid(1), 'test');
update public.events set cancelled_by = pg_temp.uid(1) where id = pg_temp.id('e1', 1);
update public.counter_devices set created_by = pg_temp.uid(1) where id = pg_temp.id('a7', 2);
insert into public.season_results (season_id, user_id, rank, xp) values (private.season_for('Lahore', now()), pg_temp.uid(1), 1, 200);
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e1', 1), pg_temp.uid(1), 'going');
insert into public.later_notes (user_id, note) values (pg_temp.uid(1), 'mine'), (pg_temp.uid(2), 'not mine');
insert into public.later_replies (note_id, seen_by) select l.id, case l.note when 'mine' then pg_temp.uid(2) else pg_temp.uid(1) end from public.later_notes l;

-- Archived ----------------------------------------------------------------------------------------------
create temp table w_before as select * from pg_temp.world();
select is(pg_temp.leave(1), '', 'the account is deleted');
create temp table w_gone as select * from pg_temp.world();
create temp table arch as select (pg_temp.archive_of(1)).*;

select is((select phone || ' ' || (stand_in is not null) || ' ' || (archived_at = now()) from arch), '+923004600001 true true', 'one archive, with the number and the empty account');
select is((select string_agg(distinct l.tab, ', ') from (select * from w_before except all select * from w_gone) l, arch a
            where not coalesce(a.data -> l.tab @> jsonb_build_array(l.line), false)
              and not exists (select 1 from jsonb_array_elements(a.links) k where k ->> 'table' = l.tab and l.line @> (k -> 'key'))),
  'auth.sessions, auth.users, public.cafe_scores', 'it holds every row that went or changed, but sessions, the score, which is worked out, and the whole sign-in row');
select is((select string_agg(t, ', ') from arch a, unnest(array['auth.users', 'auth.identities', 'public.users', 'public.devices', 'private.device_secrets', 'private.pass_failures',
      'public.visits', 'private.visit_results', 'public.cards', 'public.rewards', 'public.punch_ledger', 'public.xp_ledger', 'public.season_totals', 'public.season_results',
      'public.challenge_progress', 'public.reviews', 'public.review_replies', 'public.hidden_people', 'public.community_members', 'public.community_roles', 'public.announcements',
      'public.event_rsvps', 'public.event_attendance', 'public.notifications', 'public.cafe_staff', 'private.staff_pins', 'private.staff_pin_failures', 'private.staff_shifts',
      'private.person_settings', 'private.card_invites', 'public.admins', 'public.review_terms_acceptances', 'public.later_notes', 'public.later_replies']) t
     where coalesce(jsonb_array_length(a.data -> t), 0) = 0), null, 'something of each kind, also of the tables added later');
select is((select string_agg(distinct k ->> 'table', ', ' order by k ->> 'table') from arch a, jsonb_array_elements(a.links) k),
  'public.counter_devices, public.events, public.flags, public.later_replies, public.review_reports', 'and the rows of others that pointed at them');
select ok(a.data -> 'auth.users' -> 0 @> jsonb_build_object('id', pg_temp.uid(1), 'phone', '923004600001', 'raw_user_meta_data', '{"a": 1}'::jsonb)
          and a.data -> 'auth.users' -> 0 ? 'phone_confirmed_at', 'what the sign-in needs') from arch a;
select ok(a.data::text !~ 'not-a-real-hash|encrypted_password|confirmation_token|recovery_token', 'and no password or sign-in token') from arch a;

-- Put back -----------------------------------------------------------------------------------------------
select is(private.restore_account((select id from arch)), '[]'::jsonb, 'everything goes back');
create temp table w_back as select * from pg_temp.world();
select is(pg_temp.missing('w_before', 'w_back'), 'auth.sessions 2, auth.users 1, private.staff_shifts 1, public.devices 1, public.notifications 2',
  'every row is as it was, but these: signed out, the open shift ended, and what their post told two people is marked read');
select is(pg_temp.missing('w_back', 'w_before'), 'auth.users 1, private.staff_shifts 1, public.devices 1, public.notifications 2', 'and nothing is new: no notice, no XP, no empty account');
select is((select string_agg(a.key, ', ' order by a.key) from
    (select e.* from w_before w, jsonb_each(w.line) e where w.tab = 'auth.users' and w.line ->> 'id' = pg_temp.uid(1)::text) b
    join (select e.* from w_back w, jsonb_each(w.line) e where w.tab = 'auth.users' and w.line ->> 'id' = pg_temp.uid(1)::text) a on a.key = b.key
   where a.value <> b.value and a.value <> '""'), 'encrypted_password', 'the sign-in lacks only its password');
select is((select (d.revoked_at is not null) || ' ' || (d.push_token is null) from public.devices d where d.id = pg_temp.id('d1', 1)), 'true true', 'the phone stays signed out, with no address for pushes');
select is((select n.read_at is not null from public.notifications n where n.user_id = pg_temp.uid(2) and n.title = 'An announcement from Leavers 1'), true, 'nobody sees something new');
select is((select t.xp::bigint from public.season_totals t where t.user_id = pg_temp.uid(1)), (select sum(x.delta) from public.xp_ledger x where x.user_id = pg_temp.uid(1)), 'the XP total is the ledger''s');
select is((select c.punches::bigint from public.cards c where c.user_id = pg_temp.uid(1)), (select sum(p.delta) from public.punch_ledger p where p.user_id = pg_temp.uid(1)), 'and the card''s punches too');
select is((select s.reviews from public.cafe_scores s where s.cafe_id = pg_temp.id('c1', 3)), 2, 'the score counts the review again');
select throws_ok(format('select private.restore_account(%L)', (select id from arch)), 'CF052', null, 'once only');
select throws_ok($$ select private.restore_account(gen_random_uuid()) $$, 'P0002', null, 'an id that is no archive');
select throws_ok(format($$ update public.punch_ledger set user_id = %L where user_id = %L $$, pg_temp.uid(3), pg_temp.uid(1)), '55000', null, 'the ledger is as closed as before');

-- What no longer fits --------------------------------------------------------------------------------------
-- 8 takes the fourth place and 3 waits; 1 leaves again and 3 moves up. Somebody new at café 1 is called
-- Zari, an invite went to the number again, and the team cleared a flag.
select pg_temp.act(n, format('select public.rsvp_going(%L)', pg_temp.id('e1', 2))) from unnest(array[8, 3]) n;
select is((select r.status::text from public.event_rsvps r where r.user_id = pg_temp.uid(3)), 'waitlist', 'the event is full');
select is(pg_temp.leave(1), '', 'they leave again');
select is((select r.status::text from public.event_rsvps r where r.user_id = pg_temp.uid(3)), 'going', 'and the place goes to who waited');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.id('f1', 8), pg_temp.id('c1', 1), 'Zari', 'barista');
insert into private.card_invites (phone, brand_id, day, status) values ('+923004600001', pg_temp.id('b1', 3), current_date, 'failed');
delete from public.flags where detail = '{"drinks": 12}';

insert into auth.users (id, phone) values (pg_temp.uid(11), '923004600001');
select throws_ok(format('select private.restore_account(%L)', (pg_temp.archive_of(1)).id), 'CF053', null, 'refused while the number has a new account');
select ok(not exists (select 1 from public.users u where u.id = pg_temp.uid(1)) and (pg_temp.archive_of(1)).id is not null, 'and nothing of it was put back');
delete from auth.users where id = pg_temp.uid(11);

create temp table notices as select count(*) as n from public.notifications n where n.user_id <> pg_temp.uid(1);
create temp table result as select private.restore_account((pg_temp.archive_of(1)).id) as skipped;
select is((select string_agg((s ->> 'table') || ': ' || (s ->> 'why'), '; ' order by s ->> 'table') from result, jsonb_array_elements(skipped) s),
  'private.card_invites: another version is there now; public.cafe_staff: another version is there now; public.event_rsvps: the event is full; public.flags: this row is gone, or points at somebody else',
  'the rest goes back, and these are named');
select is((select count(*) from public.event_rsvps r where r.event_id = pg_temp.id('e1', 2) and r.status = 'going'), 4::bigint, 'the event is not over its places');
select is((select f.display_name || ' ' || (f.user_id is null) from public.cafe_staff f where f.id = pg_temp.id('f1', 5)), 'Former staff true', 'the name at the counter stays with who has it');
select ok(exists (select 1 from public.cafe_staff f where f.id = pg_temp.id('f1', 2) and f.user_id = pg_temp.uid(1) and f.removed_at is null), 'and their other café has them back');
select is((select count(*) from public.notifications n where n.user_id <> pg_temp.uid(1)), (select n + 2 from notices), 'nobody is told: only what the announcement told two people is back');
select is((select t.xp::bigint from public.season_totals t where t.user_id = pg_temp.uid(1)), (select sum(x.delta) from public.xp_ledger x where x.user_id = pg_temp.uid(1)), 'the XP is the ledger''s');

-- Nobody through the API --------------------------------------------------------------------------------------
select is_empty($$
  select r.role from (values ('anon'), ('authenticated')) r(role)
   where has_table_privilege(r.role, 'private.archived_accounts', 'select, insert, update, delete')
      or has_schema_privilege(r.role, 'private', 'usage')
      or has_function_privilege(r.role, 'private.restore_account(uuid)', 'execute')
      or has_function_privilege(r.role, 'private.account_rows(uuid)', 'execute')
      or has_function_privilege(r.role, 'private.put_back(text, jsonb)', 'execute')
$$, 'no app role can read or use any of it');
select ok((select c.relrowsecurity from pg_class c where c.oid = 'private.archived_accounts'::regclass), 'and row security is on');

-- An account with a sample history (C1c) ------------------------------------------------------------------------
create function pg_temp.load(p_cafes integer default 9) returns jsonb language sql as $$
  select private.sample_load(
    (select jsonb_agg(jsonb_build_object('osm_type', 'node', 'osm_id', i, 'name', name, 'lat', 31.45 + i * 0.01, 'lon', 74.3 + i * 0.01,
        'area', area, 'brand', brand, 'opening_hours', hours) order by i)
       from (values (1, 'Grove Coffee', 'Gulberg', null, null), (2, 'Oakline', 'DHA', 'Oakline', 'Mo-Su 08:00-00:00'),
         (3, 'Oakline Model Town', 'Model Town', 'Oakline', null), (4, 'Juniper', 'Gulberg', null, 'Mo-Su 16:00-02:00'),
         (5, 'Maple''s Corner', 'Johar Town', null, 'Mo-Fr 08:00-22:00; Sa-Su 10:00-23:00'), (6, 'Lantern', 'Anarkali', null, null),
         (7, 'Copper Kettle', 'Gulberg', null, null), (8, 'Fig and Fennel', 'DHA', null, 'Mo-Su 09:00-23:00'),
         (9, 'Paper Boat', 'Johar Town', null, null)) t(i, name, area, brand, hours)
      where i <= p_cafes),
    '[{"name": "Dog Ear Readers", "kind": "book club"}, {"name": "Slow Mile Crew", "kind": "run club"},
      {"name": "Table Eight", "kind": "social meetup"}, {"name": "Second Draft", "kind": "writing group"},
      {"name": "Rook and Pawn", "kind": "board games"}]', 1)
$$;


insert into private.test_database default values;
select ok(pg_temp.load() is not null, 'the sample world is loaded');
select ok(private.sample_adopt('+923004600009') is not null, 'an account gets a history');
create temp table s_before as select * from pg_temp.world();
select is(pg_temp.leave(9), '', 'it is deleted');
select is((select count(*) from public.visits v where v.user_id = pg_temp.uid(9)), 0::bigint, 'with its history');
select is(private.restore_account((pg_temp.archive_of(9)).id), '[]'::jsonb, 'and all of it goes back');
create temp table s_back as select * from pg_temp.world();
select is(pg_temp.missing('s_before', 's_back'), 'auth.users 1', 'as it was, but for the empty strings sign-in wants');
select is(pg_temp.missing('s_back', 's_before'), 'auth.users 1', 'with nothing new');

select * from finish();
rollback;
