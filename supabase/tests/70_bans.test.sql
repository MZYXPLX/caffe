-- Bans: who may ban, what a banned account cannot do, that the same sign-in is refused later, and lifting
-- one. What stays of a banned person after the erase is in test 71. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- As person n through the API: check_request first, as PostgREST calls it, then the query. 0 is signed
-- out. What it answers, or "code word" of the refusal.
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
    perform public.check_request();
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;
create function pg_temp.ban(n integer, who integer, reason text default 'Asked people for money') returns text language sql as $$
  select pg_temp.act(n, format('select public.team_ban_person(%L, %L)', pg_temp.uid(who), reason))
$$;
create function pg_temp.lift(n integer, who integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.team_lift_ban(%L)', pg_temp.uid(who)))
$$;
create function pg_temp.bans() returns text language sql as $$
  select string_agg(format('%s | %s | %s | %s', b ->> 'name', b ->> 'reason', b ->> 'by', b ->> 'deleted'), ', ' order by b ->> 'name')
    from jsonb_array_elements(pg_temp.act(9, 'select public.team_bans()')::jsonb) b
$$;

-- 9 and 8 are the team. 1 signs in with Google and has an old number, 2 with Apple, 3 with a number.
insert into auth.users (id, phone, email)
select pg_temp.uid(n), case when n in (1, 3) then '92300700000' || n end, case when n = 2 then 'hidden@example.com' end from generate_series(1, 9) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'google-70-1', pg_temp.uid(1), 'google', '{"sub": "google-70-1"}', now(), now()),
  (gen_random_uuid(), pg_temp.uid(1)::text, pg_temp.uid(1), 'phone', '{}', now(), now()),
  (gen_random_uuid(), 'apple-70-2', pg_temp.uid(2), 'apple', '{"sub": "apple-70-2"}', now(), now());
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(1, 9) n);
insert into public.admins (user_id) values (pg_temp.uid(8)), (pg_temp.uid(9));
insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(2));
insert into public.devices (id, user_id, platform, push_token) values (pg_temp.id('d1', 1), pg_temp.uid(1), 'android', 'token-70-1');
insert into private.device_secrets (device_id, totp_secret) values (pg_temp.id('d1', 1), extensions.gen_random_bytes(20));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Ban Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.id('c1', 1), pg_temp.id('b1', 1), 'Ban Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Ban Area', 'Lahore', 'live');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Ban Readers', 'ban-readers-70', 'Book circle', 'Books', 'Ban Area', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status) values
  (pg_temp.id('e1', 1), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Coming', now() + interval '3 days', now() + interval '75 hours', 4, 'confirmed'),
  (pg_temp.id('e1', 2), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Over', now() - interval '3 days', now() - interval '70 hours', 4, 'confirmed');
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.id('e1', 1), pg_temp.uid(1), 'going'), (pg_temp.id('e1', 1), pg_temp.uid(3), 'going'), (pg_temp.id('e1', 1), pg_temp.uid(4), 'going'),
  (pg_temp.id('e1', 1), pg_temp.uid(5), 'going'), (pg_temp.id('e1', 2), pg_temp.uid(1), 'going');
insert into private.people_reports (id, kind, thing, person_id, reporter_id, reason, snapshot) values
  (pg_temp.id('4e', 1), 'person', pg_temp.uid(1)::text, pg_temp.uid(1), pg_temp.uid(4), 'Asks for money or sells something', '{"name": "Person 1"}');

-- The event is full, so 6 waits.
select pg_temp.act(6, format('select public.rsvp_going(%L)', pg_temp.id('e1', 1)));

-- Who may, and what is refused --------------------------------------------------------------------------
select is(pg_temp.ban(4, 1), '42501', 'a person cannot ban');
select is(pg_temp.ban(0, 1), '42501', 'nor somebody signed out');
select is(pg_temp.lift(4, 1), '42501', 'nor lift a ban');
select is(pg_temp.act(4, 'select public.team_bans()'), '42501', 'nor read them');
select is(pg_temp.ban(9, 1, ' '), '22023 reason', 'a ban needs a reason');
select is(pg_temp.ban(9, 77), 'P0002 not_found', 'and a person');
select is(pg_temp.ban(9, 8), '55000 on_team', 'nobody on the team');
select is(pg_temp.lift(9, 1), '55000 not_banned', 'nothing to lift');
select is(pg_temp.act(1, 'select public.my_settings() is not null'), 'true', 'before: the account works');
select is((select count(*) from private.account_bans) + (select count(*) from private.banned_identities), 0::bigint, 'nothing was written');

-- Banned --------------------------------------------------------------------------------------------------
select is(pg_temp.act(9, format('select public.team_ban_person(%L, ''Asked people for money'', %L)', pg_temp.uid(1), array[pg_temp.id('4e', 1)])), '', 'the team bans 1');
select is(pg_temp.bans(), 'Person 1 | Asked people for money | Person 9 | false', 'with who and why');
select is((select r.status from private.people_reports r where r.id = pg_temp.id('4e', 1)), 'banned', 'the report is answered');
select is(pg_temp.ban(9, 1), '55000 already_banned', 'once');
select ok((select u.banned_until > now() + interval '50 years' and isfinite(u.banned_until) from auth.users u where u.id = pg_temp.uid(1)), 'the sign-in service refuses them');
select is((select string_agg(right(s.user_id::text, 1), '') from auth.sessions s where s.user_id in (pg_temp.uid(1), pg_temp.uid(2))), '2', 'every phone is signed out');
select is((select concat_ws(' ', d.revoked_at is not null, d.push_token is null, exists (select 1 from private.device_secrets s where s.device_id = d.id))
             from public.devices d where d.id = pg_temp.id('d1', 1)), 't t f', 'the check-in code is over and no push goes there');
select is((select string_agg(right(r.user_id::text, 1), '' order by r.user_id) from public.event_rsvps r where r.event_id = pg_temp.id('e1', 1) and r.status = 'going'), '3456',
  'their place goes to who waited');
select is((select count(*) from public.event_rsvps r where r.event_id = pg_temp.id('e1', 2)), 1::bigint, 'an event that was stays as it was');

-- What is left of a token ----------------------------------------------------------------------------------
select is(pg_temp.act(1, format('select public.rsvp_going(%L)', pg_temp.id('e1', 1))), 'CF100 banned', 'a function is refused');
select is(pg_temp.act(1, $$update public.users set display_name = 'Somebody else' where id = auth.uid() returning id$$), 'CF100 banned', 'and so is a table');
select is(pg_temp.act(2, 'select public.my_settings() is not null'), 'true', 'nobody else''s is');
select is(pg_temp.act(0, 'select 1'), '1', 'nor that of a phone with no account, such as the counter''s');
select ok(exists (select 1 from pg_roles r where r.rolname = 'authenticator' and 'pgrst.db_pre_request=public.check_request' = any (r.rolconfig)),
  'the API asks before each request');

-- The same sign-in ------------------------------------------------------------------------------------------
select is((select string_agg(concat_ws(' ', p, i, private.is_banned_identity(p, i)), ', ' order by p collate "C", i collate "C") from (values ('google', 'google-70-1'), ('apple', 'google-70-1'),
    ('google', 'google-70-2'), ('phone', '923007000001'), ('phone', '+923007000001'), ('phone', '923007000003')) t(p, i)),
  'apple google-70-1 f, google google-70-1 t, google google-70-2 f, phone +923007000001 t, phone 923007000001 t, phone 923007000003 f',
  'their Google account and number are refused, and no others');
select ok(private.is_banned_identity(null, null) is false and private.is_banned_identity('google', null) is false, 'and nothing is no match');
select ok(not exists (select 1 from private.banned_identities b where b.hash in (
    extensions.digest('google:google-70-1', 'sha256'), extensions.digest('google-70-1', 'sha256'), extensions.hmac('google:google-70-1', '', 'sha256'))),
  'the hash needs the key');
select is((select count(*) from vault.secrets s where s.name = 'banned_identity_key' and s.secret <> ''), 1::bigint, 'which is in the vault');
select is((select string_agg(a.attname, ', ') from pg_attribute a where a.attrelid = 'private.banned_identities'::regclass and a.attnum > 0), 'hash', 'there is nothing beside the hash');

-- Lifted ------------------------------------------------------------------------------------------------------
select is(pg_temp.lift(8, 1), '', 'another of the team lifts it');
select is(pg_temp.bans(), null, 'nobody is banned');
select is((select concat_ws(' ', b.lifted_at is not null, b.lifted_by = pg_temp.uid(8)) from private.account_bans b), 't t', 'the note stays, with who lifted it');
select is((select u.banned_until from auth.users u where u.id = pg_temp.uid(1)), null, 'they can sign in');
select is(pg_temp.act(1, 'select public.my_settings() is not null'), 'true', 'and use the app');
select is((select count(*) from private.banned_identities), 0::bigint, 'and no hash is left');

-- Somebody who deleted their account to get away from it ---------------------------------------------------------
select private.archive_account(pg_temp.uid(2));
insert into auth.users (id, email) values (pg_temp.uid(12), 'hidden@example.com');
insert into auth.identities (id, provider_id, user_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'apple-70-2', pg_temp.uid(12), 'apple', '{"sub": "apple-70-2"}', now(), now());
update public.users set display_name = 'Person 2 again' where id = pg_temp.uid(12);
select is(pg_temp.act(12, 'select public.my_settings() is not null'), 'true', 'a new account with the same sign-in works');
select is(pg_temp.ban(9, 2), '', 'the team bans the deleted one');
select is(pg_temp.bans(), 'Person 2 | Asked people for money | Person 9 | true, Person 2 again | Asked people for money | Person 9 | false', 'which bans the new one too');
select is(pg_temp.act(12, 'select public.my_settings()'), 'CF100 banned', 'and it is refused');
select ok(private.is_banned_identity('apple', 'apple-70-2'), 'as is any other after it');
delete from auth.users where id = pg_temp.uid(12);
select private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(2)));
select ok((select u.banned_until > now() from auth.users u where u.id = pg_temp.uid(2)), 'put back, they are still banned');
select is(pg_temp.act(2, 'select public.my_settings()'), 'CF100 banned', 'and still refused');

-- Nobody through the API ------------------------------------------------------------------------------------------
select is_empty($$
  select r.role, t.t from (values ('anon'), ('authenticated')) r(role), unnest(array['private.account_bans', 'private.banned_identities']) t(t)
   where has_table_privilege(r.role, t.t, 'select, insert, update, delete') or not (select c.relrowsecurity from pg_class c where c.oid = t.t::regclass)
$$, 'the tables are closed');
select is_empty($$
  select r.role, f.f from (values ('anon'), ('authenticated')) r(role), unnest(array['private.identity_hash(text, text)', 'private.is_banned_identity(text, text)',
      'private.account_identities(uuid)', 'private.archive_account(uuid)']) f(f)
   where has_function_privilege(r.role, f.f, 'execute')
$$, 'and so are the helpers');
select ok(not has_function_privilege('anon', 'public.team_ban_person(uuid, text, uuid[])', 'execute')
      and not has_function_privilege('anon', 'public.team_lift_ban(uuid)', 'execute') and not has_function_privilege('anon', 'public.team_bans()', 'execute'), 'signed out, the team''s are not there');

select * from finish();
rollback;
