-- Deleting an account (7.5 to 7.7) and exporting it (7.3): the fresh code, who is refused, what goes,
-- the figures that stay without the person, and that nothing of anyone else changed. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '340000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

-- Every row of every table of ours and of sign-in, as text, but the archive: it holds what goes, on
-- purpose, and nobody reads it through the app (test 46).
create function pg_temp.world() returns table (tab text, line text) language plpgsql as $$
declare
  t record;
begin
  for t in select n.nspname as s, c.relname as r from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'private', 'auth') and c.relkind = 'r'
              and c.relname <> 'archived_accounts' and has_table_privilege(c.oid, 'select') order by 1, 2 loop
    return query execute format('select %L::text, x::text from %I.%I x', t.s || '.' || t.r, t.s, t.r);
  end loop;
end $$;
-- Whether a row says anything of person 1: id, phone's id, number (with or without the +), name, or
-- staff name.
create function pg_temp.of_them(line text) returns boolean language sql immutable as $$
  select line ~ '((00|d1)340000-0000-4000-8000-000000000001|923003400001|Zarmina|Zari)'
$$;

-- Fixtures. 1 leaves. 2 is another customer, 3 waits for a place, 4 owns café 1 with 1, 5 organises
-- community 1 with 1. 1 also works at café 2, whose owner is 6, and gave 2 a punch there.
insert into auth.users (id, phone)
select pg_temp.uid(n), '92300340000' || n from generate_series(1, 9) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(2, 9) n);
update public.users set display_name = 'Zarmina Q' where id = pg_temp.uid(1);
insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(2));
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.id('d1', n), pg_temp.uid(n), 'android', 'token-34-' || n from generate_series(1, 3) n;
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
select private.secret_digest('tok-34-' || n), pg_temp.id('a7', n), pg_temp.id('c1', n), pg_temp.id('f1', n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), 'Leavers ' || n, 'leavers-34-' || n, 'Book circle', 'Books', 'Leaving Area', 'Every Thursday' from generate_series(1, 2) n;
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
-- given by 1 at café 2. 1, 2 and two more are going to event 2, and 3 waits.
select pg_temp.rec('tok-34-3', 1, 8, -1);
select public.staff_redeem_reward('tok-34-3', pg_temp.pass(1, 1), (select r.id from public.rewards r where r.user_id = pg_temp.uid(1)));
select pg_temp.rec('tok-34-3', 1, 5, 0, 1);
select pg_temp.rec('tok-34-3', 2, 2, -1, 1);
select pg_temp.rec('tok-34-2', 2, 1, 0);
select pg_temp.act(n, format('select public.rsvp_going(%L)', pg_temp.id('e1', 2))) from unnest(array[1, 2, 7, 8, 3]) n;
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, body)
select pg_temp.id('1e', n), pg_temp.id('c1', 3), pg_temp.uid(n), (select min(v.id::text)::uuid from public.visits v where v.user_id = pg_temp.uid(n) and v.cafe_id = pg_temp.id('c1', 3)), now(), 4, 'Good coffee.'
  from generate_series(1, 2) n;
select pg_temp.act(6, format('select public.owner_reply_review(%L, ''Thanks, Zarmina.'')', pg_temp.id('1e', 1)));
insert into public.review_reports (review_id, reporter_id, source, reason) values (pg_temp.id('1e', 2), pg_temp.uid(1), 'customer', 'Fake or spam');
insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(1), pg_temp.uid(2)), (pg_temp.uid(3), pg_temp.uid(1));
select pg_temp.act(1, format('select public.post_announcement(%L, ''Bring a pen.'')', pg_temp.id('a1', 1)));
select pg_temp.act(1, $$select public.set_home_area('Leaving Area')$$);
insert into private.card_invites (phone, brand_id, day, status) values ('+923003400001', pg_temp.id('b1', 3), current_date, 'sent');
insert into public.flags (kind, cafe_id, user_id, detail) values ('large_order', pg_temp.id('c1', 3), pg_temp.uid(1), '{"drinks": 12}');

-- What goes (7.5) --------------------------------------------------------------------------------
select is(pg_temp.act(1, 'select public.account_losses()')::jsonb - 'xp',
  '{"cards": 1, "punches": 1, "rewards": {"count": 1, "cafe": "Leaving Café 3"}, "ranked": true, "communities": 2, "reviews": 1, "events": 1, "blocked_by": null}'::jsonb,
  'the person''s own numbers');
select is((pg_temp.act(1, 'select public.account_losses()')::jsonb ->> 'xp')::integer,
  (select t.xp from public.season_totals t where t.user_id = pg_temp.uid(1)), 'and this season''s XP');
select is(pg_temp.act(9, 'select public.account_losses()')::jsonb,
  '{"cards": 0, "punches": 0, "rewards": {"count": 0, "cafe": null}, "xp": 0, "ranked": false, "communities": 0, "reviews": 0, "events": 0, "blocked_by": null}'::jsonb,
  'someone who has nothing');

-- Export -----------------------------------------------------------------------------------------
create temp table exported as select pg_temp.act(1, 'select public.my_data()')::jsonb as d;
select is(d ->> 'name' || ' ' || (d ->> 'phone') || ' ' || (d ->> 'home_area'), 'Zarmina Q +923003400001 Leaving Area', 'export: the person') from exported;
select is((select string_agg(k || ' ' || jsonb_array_length(d -> k), ', ' order by k)
             from unnest(array['cards', 'visits', 'rewards', 'seasons', 'reviews', 'communities', 'events']) k),
  'cards 1, communities 2, events 1, reviews 1, rewards 2, seasons 1, visits 2', 'export: everything they have') from exported;
select ok(d -> 'challenges' @> '[{"title": "Visit one new café", "done": 1, "goal": 1}]', 'export: their challenges') from exported;
select ok(d::text !~ '-4000-8000-|Person|Boss|Barista', 'export: no ids and nobody else') from exported;

-- Who is refused -----------------------------------------------------------------------------------
create function pg_temp.leave(n integer, ago interval default '1 minute') returns text language sql as $$
  select pg_temp.act(n, 'select public.delete_my_account()', ago)
$$;
select is(pg_temp.leave(1, null), 'CF050 code', 'a session that does not say how it was opened');
select is(pg_temp.leave(1, '6 minutes'), 'CF050 code', 'a code from before');
select is(pg_temp.leave(6), 'CF051 only_owner', 'the only owner of a café');
select is(pg_temp.act(6, 'select public.account_losses()')::jsonb -> 'blocked_by', '{"kind": "cafe", "name": "Leaving Café 2"}'::jsonb, 'with the café''s name');
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a1', 2), pg_temp.uid(9), 'organiser', 'Nine');
select is(pg_temp.leave(9) || ' ' || (pg_temp.act(9, 'select public.account_losses()')::jsonb -> 'blocked_by' ->> 'name'), 'CF051 only_organiser Leavers 2', 'the only organiser of a community');
select ok(not has_function_privilege('anon', 'public.delete_my_account()', 'execute')
      and not has_function_privilege('service_role', 'public.delete_my_account()', 'execute'), 'nobody signed out, and no server key');

-- Deleted -------------------------------------------------------------------------------------------
-- The café's week ends yesterday (14.1).
update public.visits set created_at = created_at - interval '1 day' where cafe_id = pg_temp.id('c1', 3);
update public.rewards set redeemed_at = redeemed_at - interval '1 day' where redeemed_at is not null and cafe_id = pg_temp.id('c1', 3);
select is((select concat_ws(' ', w -> 'visits' ->> 'now', w -> 'punches' ->> 'now', w -> 'rewards' ->> 'now', w -> 'new_cards' ->> 'now')
             from private.owner_week(pg_temp.id('c1', 3)) w), '3 15 1 2', 'before: the café''s week has both people in it');
create temp table before_it as select w.* from pg_temp.world() w where not pg_temp.of_them(w.line);
create temp table figures as
select private.owner_week(pg_temp.id('c1', 3)) as week,
       (select sum(private.guests_came(e)) from public.events e where e.community_id = pg_temp.id('a1', 2)) as attended,
       (select count(*) || ' ' || sum(p.delta) from public.punch_ledger p where p.cafe_id = pg_temp.id('c1', 3)) as ledger,
       (select count(*) from public.visits v where v.cafe_id = pg_temp.id('c1', 3) and v.undone_at is null) as visits,
       (select count(*) from public.rewards r where r.redeemed_cafe_id = pg_temp.id('c1', 3)) as used;
select ok(exists (select 1 from pg_temp.world() w where pg_temp.of_them(w.line) and w.tab = t), 'before: there is something in ' || t)
  from unnest(array['auth.users', 'auth.sessions', 'public.users', 'public.devices', 'public.visits', 'public.cards', 'public.rewards',
    'public.punch_ledger', 'public.xp_ledger', 'public.season_totals', 'public.challenge_progress', 'public.reviews', 'public.review_reports',
    'public.review_replies', 'public.hidden_people', 'public.community_members', 'public.community_roles', 'public.announcements',
    'public.event_rsvps', 'public.event_attendance', 'public.notifications', 'public.cafe_staff', 'public.flags',
    'private.person_settings', 'private.visit_results', 'private.card_invites']) t;

select is(pg_temp.leave(1), '', 'the account is deleted');

select is((select string_agg(distinct w.tab, ', ') from pg_temp.world() w where pg_temp.of_them(w.line)), null, 'nothing of them is left, in any table');
select is((select count(*) from auth.sessions s where s.user_id = pg_temp.uid(1)), 0::bigint, 'every phone is signed out');
select is((select string_agg(distinct b.tab, ', ' order by b.tab) from (
    select tab, line from before_it except select w.tab, w.line from pg_temp.world() w) b),
  'private.staff_shifts, public.cafe_scores, public.event_rsvps, public.notifications',
  'of the rest, only these changed: their shift, the score, the waitlist, and what their post told');
select is((select r.status::text from public.event_rsvps r where r.user_id = pg_temp.uid(3)), 'going', 'the waitlist moves up');
select ok(exists (select 1 from public.notifications n where n.user_id = pg_temp.uid(3) and n.title = 'You have a place at Evening 2'), 'and is told');
select is((select s.reviews from public.cafe_scores s where s.cafe_id = pg_temp.id('c1', 3)), 1, 'the score is worked out again');
select ok(not exists (select 1 from public.notifications n where n.title = 'An announcement from Leavers 1'), 'what they wrote is gone from other people''s lists');

-- The figures, without them
select is(private.owner_week(pg_temp.id('c1', 3)), f.week, 'the café''s week is as it was') from figures f;
select is((select sum(private.guests_came(e)) from public.events e where e.community_id = pg_temp.id('a1', 2)), f.attended, 'and how many came to the community''s events') from figures f;
select is((select count(*) || ' ' || sum(p.delta) from public.punch_ledger p where p.cafe_id = pg_temp.id('c1', 3)), f.ledger, 'the punches given') from figures f;
select is((select count(*) from public.visits v where v.cafe_id = pg_temp.id('c1', 3) and v.undone_at is null), f.visits, 'the visits') from figures f;
select is((select count(*) from public.rewards r where r.redeemed_cafe_id = pg_temp.id('c1', 3)), f.used, 'the rewards used') from figures f;
select is((select count(*) || ' ' || count(u.phone) || ' ' || count(u.display_name) || ' ' || count(a.phone) || ' ' || count(a.email)
             from auth.users a join public.users u on u.id = a.id where a.raw_app_meta_data ? 'stands_in'),
  '1 0 0 0 0', 'they stand on one empty account that nobody can sign in to');
select is((select count(*) from public.xp_ledger x join auth.users a on a.id = x.user_id where a.raw_app_meta_data ? 'stands_in'), 0::bigint, 'which has no XP');
select is((select f.display_name || ' ' || f.role || ' ' || (f.removed_at is not null) from public.cafe_staff f where f.id = pg_temp.id('f1', 2)),
  'Former staff barista true', 'the punches they gave keep a staff row with no name');
select is((select count(*) from public.visits v where v.staff_id = pg_temp.id('f1', 2) and v.user_id = pg_temp.uid(2)), 1::bigint, 'and stay on the other customer''s card');

-- The ledgers are as closed as before
select throws_ok($$ update public.punch_ledger set delta = 99 $$, '55000', null, 'a ledger row does not change');
select throws_ok(format($$ update public.punch_ledger set user_id = %L where user_id = %L $$, pg_temp.uid(3), pg_temp.uid(2)), '55000', null, 'nor move to another person');

-- After
select is(pg_temp.leave(1), '42501', 'the token that is left does nothing');
select is(pg_temp.leave(4), 'CF051 only_owner', 'the other owner is the only one now');
insert into auth.users (id, phone) values (pg_temp.uid(11), '923003400001');
select is(pg_temp.act(11, 'select public.account_losses()')::jsonb ->> 'cards', '0', 'the number can sign up again, from zero');
select is(pg_temp.leave(9), 'CF051 only_organiser', 'a refusal deletes nothing');
select ok(exists (select 1 from public.users u where u.id = pg_temp.uid(9)), 'they are still here');
select is(pg_temp.leave(8), '', 'someone with no visit leaves nothing behind');
select is((select count(*) from auth.users a where a.raw_app_meta_data ? 'stands_in'), 1::bigint, 'and no empty account');

select * from finish();
rollback;
