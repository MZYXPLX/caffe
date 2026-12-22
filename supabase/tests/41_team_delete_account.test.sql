-- The team deletes an account on request (D8): the same as the person's own deletion, only for the
-- team, with a record that does not say who left. The fixtures are those of 34. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '410000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.rec(tok text, n integer, drinks integer, step integer, e integer default null) returns jsonb language sql as $$
  select public.staff_record_visit(tok, pg_temp.pass(n, step), drinks, pg_temp.id('e1', e))
$$;

-- Every row of every table of ours and of sign-in, as text.
create function pg_temp.world() returns table (tab text, line text) language plpgsql as $$
declare
  t record;
begin
  for t in select n.nspname as s, c.relname as r from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'private', 'auth') and c.relkind = 'r'
              and has_table_privilege(c.oid, 'select') order by 1, 2 loop
    return query execute format('select %L::text, x::text from %I.%I x', t.s || '.' || t.r, t.s, t.r);
  end loop;
end $$;
-- Whether a row says anything of person 1: id, phone's id, number (with or without the +), name, or
-- staff name.
create function pg_temp.of_them(line text) returns boolean language sql immutable as $$
  select line ~ '((00|d1)410000-0000-4000-8000-000000000001|923004100001|Zarmina|Zari)'
$$;

-- Fixtures. 1 leaves. 2 is another customer, 3 waits for a place, 4 owns café 1 with 1, 5 organises
-- community 1 with 1. 1 also works at café 2, whose owner is 6, and gave 2 a punch there.
insert into auth.users (id, phone)
select pg_temp.uid(n), '92300410000' || n from generate_series(1, 9) n;
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(2, 9) n);
update public.users set display_name = 'Zarmina Q' where id = pg_temp.uid(1);
insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(1)), (gen_random_uuid(), pg_temp.uid(2));
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.id('d1', n), pg_temp.uid(n), 'android', 'token-41-' || n from generate_series(1, 3) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.id('d1', n), extensions.gen_random_bytes(20) from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text)
select pg_temp.id('b1', n), 'Leaving Brand ' || n, 6, '6 punches = 1 free drink' from generate_series(1, 3) n;
insert into public.cafes (id, brand_id, name, location, area, city, status)
select pg_temp.id('c1', n), pg_temp.id('b1', n), 'Leaving Café ' || n,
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
select private.secret_digest('tok-41-' || n), pg_temp.id('a7', n), pg_temp.id('c1', n), pg_temp.id('f1', n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
-- 10 is on the team. 9 is the only organiser of community 2, 6 the only owner of cafés 2 and 3.
insert into auth.users (id, phone) values (pg_temp.uid(10), '923004100010');
update public.users set display_name = 'Tariq M' where id = pg_temp.uid(10);
insert into public.admins (user_id) values (pg_temp.uid(10));
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), 'Leavers ' || n, 'leavers-41-' || n, 'Book circle', 'Books', 'Leaving Area', 'Every Thursday' from generate_series(1, 2) n;
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(5), 'organiser', 'Five'), (pg_temp.id('a1', 1), pg_temp.uid(1), 'co-host', 'Zarmina');
insert into public.community_members (community_id, user_id)
select pg_temp.id('a1', c), pg_temp.uid(n) from (values (1, 1), (2, 1), (1, 2), (1, 3)) t(c, n);
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e1', n), pg_temp.id('a1', 2), pg_temp.id('c1', 3), 'Evening ' || n, now() + s, now() + s + interval '3 hours', 4, 'confirmed'
  from (values (1, interval '-1 hour'), (2, interval '5 days')) t(n, s);
insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select pg_temp.id('ca', 1), s.id, 'new_cafes', '{"goal": 1}', 'Visit one new café', 'One new café', 80, s.starts_at, s.ends_at
  from public.seasons s where s.id = private.season_for('Lahore', now());

-- 1: a full card and 2 punches at café 3, one drink at the event there. 2: a visit at café 3 and one
-- given by 1 at café 2. 1, 2 and two more are going to event 2, and 3 waits.
select pg_temp.rec('tok-41-3', 1, 8, -1);
select public.staff_redeem_reward('tok-41-3', pg_temp.pass(1, 1), (select r.id from public.rewards r where r.user_id = pg_temp.uid(1)));
select pg_temp.rec('tok-41-3', 1, 5, 0, 1);
select pg_temp.rec('tok-41-3', 2, 2, -1, 1);
select pg_temp.rec('tok-41-2', 2, 1, 0);
select pg_temp.act(n, format('select public.rsvp_going(%L)', pg_temp.id('e1', 2))) from unnest(array[1, 2, 7, 8, 3]) n;
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, body)
select pg_temp.id('1e', n), pg_temp.id('c1', 3), pg_temp.uid(n), (select min(v.id::text)::uuid from public.visits v where v.user_id = pg_temp.uid(n) and v.cafe_id = pg_temp.id('c1', 3)), now(), 4, 'Good coffee.'
  from generate_series(1, 2) n;
select pg_temp.act(6, format('select public.owner_reply_review(%L, ''Thanks, Zarmina.'')', pg_temp.id('1e', 1)));
insert into public.review_reports (review_id, reporter_id, source, reason) values (pg_temp.id('1e', 2), pg_temp.uid(1), 'customer', 'Fake or spam');
insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(1), pg_temp.uid(2)), (pg_temp.uid(3), pg_temp.uid(1));
select pg_temp.act(1, format('select public.post_announcement(%L, ''Bring a pen.'')', pg_temp.id('a1', 1)));
select pg_temp.act(1, $$select public.set_home_area('Leaving Area')$$);
insert into private.card_invites (phone, brand_id, day, status) values ('+923004100001', pg_temp.id('b1', 3), current_date, 'sent');
insert into public.flags (kind, cafe_id, user_id, detail) values ('large_order', pg_temp.id('c1', 3), pg_temp.uid(1), '{"drinks": 12}');

insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a1', 2), pg_temp.uid(9), 'organiser', 'Nine');

-- Person n deleted by who, from the admin.
create function pg_temp.team_delete(who integer, n integer, source text default 'whatsapp', note text default '') returns text language sql as $$
  select pg_temp.act(who, format('select public.team_delete_account(%L, %L, %L)', pg_temp.uid(n), source, note))
$$;
create function pg_temp.find(who integer, n integer) returns text language sql as $$
  select pg_temp.act(who, format('select public.team_find_account(%L)', '+92300410000' || n))
$$;
-- The database after `q`, which is then taken back. Ids made on the way are left out, and the team's
-- own record, and the moment by the clock at which someone moved up from the waitlist, since the two
-- runs are milliseconds apart.
create function pg_temp.world_after(q text) returns text[] language plpgsql as $$
declare
  v_said text;
  v_world text[];
begin
  begin
    execute q into v_said;
    v_world := array(
      select w.tab || ' ' || regexp_replace(
               case w.tab
                 when 'public.notifications' then regexp_replace(regexp_replace(w.line, '^\(\d+,', '('), ',(place:[^,]+):\d+(\.\d+)?,', ',\1:clock,')
                 when 'public.event_rsvps' then regexp_replace(w.line, ',going,("[^"]+"),"[^"]+",', ',going,\1,clock,')
                 else w.line end,
               '[0-9a-f]{8}-[0-9a-f]{4}-(?!4000-8000-)[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'made', 'g')
        from pg_temp.world() w where w.tab <> 'private.account_deletions' order by 1);
    raise exception 'take it back' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  return array['said ' || coalesce(v_said, '')] || v_world;
end $$;

-- Only the team ---------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', f, 'execute') and not has_function_privilege('service_role', f, 'execute'), 'not signed out, and no server key: ' || f)
  from unnest(array['public.team_find_account(text)', 'public.team_delete_account(uuid,text,text)', 'public.team_account_deletions()']) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), 'nobody calls it directly: ' || f)
  from unnest(array['private.delete_account(uuid)', 'private.account_losses_of(uuid)']) f;
select ok(not has_table_privilege('authenticated', 'private.account_deletions', 'select'), 'nor reads the record');
select is(pg_temp.find(2, 1), '42501', 'a customer cannot look anyone up');
select is(pg_temp.team_delete(2, 1), '42501', 'nor delete someone');
select is(pg_temp.team_delete(1, 1), '42501', 'nor themselves without a code');
select is(pg_temp.team_delete(4, 1), '42501', 'nor can a café owner');
select is(pg_temp.act(2, 'select public.team_account_deletions()'), '42501', 'nor see what the team deleted');

-- Finding -----------------------------------------------------------------------------------------------
select is(pg_temp.find(10, 1)::jsonb - 'joined_at', jsonb_build_object('user_id', pg_temp.uid(1), 'name', 'Zarmina',
  'losses', pg_temp.act(1, 'select public.account_losses()')::jsonb), 'the first name, and what the person would be told themselves');
select is(pg_temp.find(10, 1)::jsonb -> 'losses' ->> 'cards', '1', 'which is not empty');
select is((pg_temp.find(10, 1)::jsonb ->> 'joined_at')::timestamptz, (select u.created_at from public.users u where u.id = pg_temp.uid(1)), 'and when they joined');
select is(pg_temp.act(10, $$select public.team_find_account('+923004100099')$$), null, 'a number with no account');
select is(pg_temp.find(10, 6)::jsonb -> 'losses' -> 'blocked_by', '{"kind": "cafe", "name": "Leaving Café 2"}'::jsonb, 'the only owner of a café is shown');
select is(pg_temp.find(10, 9)::jsonb -> 'losses' -> 'blocked_by', '{"kind": "community", "name": "Leavers 2"}'::jsonb, 'and the only organiser of a community');

-- Refused -------------------------------------------------------------------------------------------------
create temp table untouched as select w.* from pg_temp.world() w;
select is(pg_temp.team_delete(10, 6), 'CF051 only_owner', 'the only owner of a café');
select is(pg_temp.team_delete(10, 9), 'CF051 only_organiser', 'the only organiser of a community');
select is(pg_temp.team_delete(10, 77), 'P0002 not_found', 'nobody');
select is(pg_temp.team_delete(10, 1, 'letter'), '22023 bad_source', 'a source that is not one');
select is(pg_temp.team_delete(10, 1, null), '22023 bad_source', 'no source');
select is(pg_temp.team_delete(10, 1, 'email', repeat('n', 201)), '22023 note_too_long', 'a note of more than 200');
select is(pg_temp.team_delete(10, 1, 'email', 'Wrote from 0300 410 0001.'), '22023 note_names', 'a note with their number');
select is(pg_temp.team_delete(10, 1, 'email', 'zarmina asked twice'), '22023 note_names', 'a note with their name');
select is((select count(*) from ((select tab, line from untouched except select w.tab, w.line from pg_temp.world() w)
    union all (select w.tab, w.line from pg_temp.world() w except select tab, line from untouched)) d), 0::bigint, 'a refusal changes nothing and records nothing');

-- The same as their own -----------------------------------------------------------------------------------
create temp table both_ways as
select pg_temp.world_after($$select pg_temp.act(1, 'select public.delete_my_account()', '1 minute')$$) as own,
       pg_temp.world_after($$select pg_temp.team_delete(10, 1)$$) as team;
select is(b.own[1], 'said ', 'their own deletion went through') from both_ways b;
select ok(not exists (select 1 from unnest(b.own) l where pg_temp.of_them(l)), 'and left nothing of them') from both_ways b;
select is((select string_agg(l, E'\n') from (select unnest(b.own) except all select unnest(b.team)) x(l)), null, 'the team''s leaves out nothing') from both_ways b;
select is((select string_agg(l, E'\n') from (select unnest(b.team) except all select unnest(b.own)) x(l)), null, 'and does nothing more') from both_ways b;
select ok(exists (select 1 from auth.users a where a.id = pg_temp.uid(1)), 'both were taken back');

-- Deleted ---------------------------------------------------------------------------------------------------
create temp table before_it as select w.* from pg_temp.world() w where not pg_temp.of_them(w.line);
create temp table figures as
select private.owner_week(pg_temp.id('c1', 3)) as week,
       (select count(*) || ' ' || sum(p.delta) from public.punch_ledger p where p.cafe_id = pg_temp.id('c1', 3)) as ledger,
       (select count(*) || ' ' || sum(v.drinks) from public.visits v where v.cafe_id = pg_temp.id('c1', 3)) as visits,
       (select count(*) from public.rewards r where r.cafe_id = pg_temp.id('c1', 3)) as rewards;
select is(pg_temp.team_delete(10, 1, 'whatsapp', ' Asked on 3 Dec, answered the same day. '), '', 'the team deletes the account');
select is((select string_agg(distinct w.tab, ', ') from pg_temp.world() w where pg_temp.of_them(w.line)), null, 'nothing of them is left, in any table');
select is((select string_agg(distinct b.tab, ', ' order by b.tab) from (
    select tab, line from before_it except select w.tab, w.line from pg_temp.world() w) b),
  'private.staff_shifts, public.cafe_scores, public.event_rsvps, public.notifications', 'of the rest, only what their own deletion changes');
select is(private.owner_week(pg_temp.id('c1', 3)), f.week, 'the café''s week is as it was') from figures f;
select is((select count(*) || ' ' || sum(p.delta) from public.punch_ledger p where p.cafe_id = pg_temp.id('c1', 3)), f.ledger, 'the punches given') from figures f;
select is((select count(*) || ' ' || sum(v.drinks) from public.visits v where v.cafe_id = pg_temp.id('c1', 3)), f.visits, 'the visits') from figures f;
select is((select count(*) from public.rewards r where r.cafe_id = pg_temp.id('c1', 3)), f.rewards, 'the rewards') from figures f;

-- The record
select is(pg_temp.act(10, 'select public.team_account_deletions()')::jsonb #- '{0,id}' #- '{0,deleted_at}',
  '[{"deleted_by": "Tariq M", "source": "whatsapp", "note": "Asked on 3 Dec, answered the same day."}]'::jsonb, 'one record: who, the source and the note');
select is((select d.deleted_at from private.account_deletions d), now(), 'and when');
select is(pg_temp.find(10, 1), null, 'the number has no account now');
select is(pg_temp.team_delete(10, 1), 'P0002 not_found', 'a second time there is nothing to delete');
select is((select pg_temp.act(10, format('select public.team_delete_account(%L, ''email'', '''')', a.id)) from auth.users a where a.raw_app_meta_data ? 'stands_in'),
  'P0002 not_found', 'the empty account that holds the café''s figures cannot be deleted');
select is(pg_temp.team_delete(10, 8, 'email'), '', 'a request by email, with no note');
select is((select count(*) from private.account_deletions), 2::bigint, 'is recorded too, and the refusals are not');
insert into private.account_deletions (deleted_at, source, note) select now() - n * interval '1 day', 'email', 'Older ' || n from generate_series(1, 60) n;
select is((select jsonb_array_length(l) || ' ' || (l -> 49 ->> 'note') from (select pg_temp.act(10, 'select public.team_account_deletions()')::jsonb) x(l)),
  '50 Older 48', 'the last 50, newest first');
select is(pg_temp.act(10, 'select public.delete_my_account()', '1 minute'), '', 'a team member deletes their own account');
select is((select count(*) || ' ' || count(d.deleted_by) from private.account_deletions d), '62 0', 'the records stay, without their name');

select * from finish();
rollback;
