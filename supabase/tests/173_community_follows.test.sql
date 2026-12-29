-- Following a community, its alerts, and who hears of what (12.3, 12.8, 12.9).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('73000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '7300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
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
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;

-- 1 not verified, 2 a verified man, 3 a verified woman, 4 the organiser, 5 the co-host, 6 who runs the other
-- community, 7 nobody in particular, 9 on the team. Every name is invented.
insert into auth.users (id, phone) select pg_temp.uid(n), '923001730' || lpad(n::text, 3, '0') from generate_series(1, 12) n;
update public.users set display_name = 'Person ' || right(id::text, 2) where id in (select pg_temp.uid(n) from generate_series(1, 12) n);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', w, 8, now(), now(), w
  from (values (2, false), (3, true), (4, true), (5, false), (6, false)) x(n, w);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, status) values
  (true, pg_temp.id('c', 1), pg_temp.id('b', 1), 'Lantern Coffee House', 'Lantern', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'Testville', 'live'),
  (true, pg_temp.id('c', 2), pg_temp.id('b', 1), 'Quince Corner', null, extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Test Area', 'Testville', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Bilal', 'barista');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-1730', 'Book circle', 'Books', 'Test Area', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Lamp Runners', 'lamp-runners-1730', 'Run crew', 'Running', 'Test Area', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Four'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Five'),
  (pg_temp.id('a', 2), pg_temp.uid(6), 'organiser', 'Six');
insert into public.community_members (community_id, user_id) values
  (pg_temp.id('a', 1), pg_temp.uid(4)), (pg_temp.id('a', 1), pg_temp.uid(5)), (pg_temp.id('a', 2), pg_temp.uid(6));

create function pg_temp.follow(n integer, c integer default 1) returns text language sql as $$
  select pg_temp.act(n, format('select public.follow_community(%L) ->> ''kind''', pg_temp.id('a', c)))
$$;
create function pg_temp.leave(n integer, c integer default 1) returns text language sql as $$
  select pg_temp.act(n, format('select public.leave_community(%L) ->> ''kind''', pg_temp.id('a', c)))
$$;
create function pg_temp.join_it(n integer, c integer default 1) returns text language sql as $$
  select pg_temp.act(n, format('insert into public.community_members (community_id, user_id) values (%L, %L) returning ''joined''', pg_temp.id('a', c), pg_temp.uid(n)))
$$;
create function pg_temp.alerts(n integer, events text, announcements text) returns text language sql as $$
  select pg_temp.act(n, format('select a ->> ''events'' || '' '' || (a ->> ''announcements'') from public.set_community_alerts(%L, %s, %s) a', pg_temp.id('a', 1), events, announcements))
$$;
create function pg_temp.stands(n integer) returns text language sql as $$
  select concat_ws(' ', s ->> 'kind', s ->> 'events', s ->> 'announcements') from private.community_standing(pg_temp.id('a', 1), pg_temp.uid(n)) s
$$;
-- "title / body" of the notices of person n whose key starts so.
create function pg_temp.heard(n integer, k text) returns text language sql as $$
  select string_agg(x.title || ' / ' || x.body, ' + ' order by x.id) from public.notifications x
   where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) = k
$$;
create function pg_temp.reach(n integer) returns text language sql as $$
  select pg_temp.act(n, format('select (r ->> ''members'') || '' '' || (r ->> ''followers'') from public.announcement_reach(%L) r', pg_temp.id('a', 1)))
$$;

-- Who may --------------------------------------------------------------------------------------------
select is_empty($$
  select p.proname from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('follow_community', 'leave_community', 'set_community_alerts')
     and (has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute'))
$$, 'signed-in people only');
select ok(not has_table_privilege(r::name, 'public.' || t, 'insert, update, delete'), r || ' does not write ' || t)
  from unnest(array['anon', 'authenticated']) r, unnest(array['community_followers', 'community_alerts']) t;

-- Following and joining --------------------------------------------------------------------------------
select is(pg_temp.stands(1), 'none true true', 'nothing yet');
select is(pg_temp.follow(1), 'follower', 'not verified, and they may follow');
select is(pg_temp.follow(1), 'follower', 'a second tap changes nothing');
select is((select count(*) from public.community_followers f where f.community_id = pg_temp.id('a', 1)), 1::bigint, 'one row');
select is((select public.member_count(c) from public.communities c where c.id = pg_temp.id('a', 1)), 2, 'a follower does not count as a member');
select is(pg_temp.act(1, 'select count(*) from public.community_followers') || pg_temp.act(2, 'select count(*) from public.community_followers')
  || pg_temp.act(4, 'select count(*) from public.community_followers') || pg_temp.act(9, 'select count(*) from public.community_followers'), '1000', 'each reads their own row, not the organiser and not the team');
select is(pg_temp.act(1, format('insert into public.community_followers values (%L, %L)', pg_temp.id('a', 2), pg_temp.uid(1))), '42501', 'only through the function');

select is(pg_temp.alerts(2, 'false', 'null'), 'CF212 not_in', 'no alerts for somebody who is not in it');
select is(pg_temp.alerts(1, 'null', 'false'), 'true false', 'a follower switches the announcements off');
select is(pg_temp.join_it(1), 'joined', 'the follower joins, as the app does it now');
select is(pg_temp.stands(1), 'member true false', 'a member and not a follower too, with the alerts as they were');
select is((select count(*) from public.community_followers f where f.user_id = pg_temp.uid(1)), 0::bigint, 'and the follow is gone');
select is(pg_temp.follow(1), 'member', 'following as a member changes nothing');
select is(pg_temp.leave(1), 'none', 'leaves');
select is(pg_temp.leave(1), 'none', 'and again');
select is(pg_temp.join_it(1) || ' ' || pg_temp.stands(1), 'joined member true true', 'joining again starts with both on');
select is(pg_temp.act(1, format('delete from public.community_members where community_id = %L returning ''left''', pg_temp.id('a', 1))) || ' ' || pg_temp.stands(1), 'left none true true', 'an older app leaves with a row of its own');
select is(pg_temp.leave(4), 'CF211 organiser', 'whoever runs it cannot leave');
select is(pg_temp.leave(5), 'CF211 organiser', 'nor the co-host');
select is(pg_temp.follow(4), 'member', 'they are a member already');
select is(pg_temp.act(1, format('select public.follow_community(%L)', pg_temp.uid(1))), 'P0002 not_found', 'no such community');

-- Who hears of a new event ------------------------------------------------------------------------------
-- 1, 2, 3 and 7 follow, 8 is a member, 10 follows and wants no events, 11 a member who wants none.
select pg_temp.follow(n) from unnest(array[1, 2, 3, 7, 10]) n;
select pg_temp.join_it(n) from unnest(array[8, 11]) n;
select is(pg_temp.alerts(10, 'false', 'null') || ' ' || pg_temp.alerts(11, 'false', 'true'), 'false true false true', 'two want no events');
select is(pg_temp.reach(4), '4 5', 'the organiser reads how many a message reaches');
select is(pg_temp.reach(6), '42501 not_organiser', 'and nobody else does');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), t, '2031-06-05 18:00+05', '2031-06-05 20:00+05', 10, 'requested', au
  from (values (1, 'December read', 'open'), (2, 'Her stories', 'women'), (3, 'January read', 'open')) x(n, t, au);
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by)
select e.id, 'new', e.cafe_id, e.starts_at, e.ends_at, pg_temp.uid(4), now() + interval '2 days' from public.events e where e.community_id = pg_temp.id('a', 1);
delete from public.notifications;
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);
select ok(pg_temp.heard(2, 'new_event') ~ '^Page Turners has a new event / December read, .* 6 pm, in Test Area\.$', 'a verified follower: the time and the neighbourhood');
select ok(pg_temp.heard(1, 'new_event') ~ 'Verify to see where\.$' and pg_temp.heard(1, 'new_event') !~* '6 pm|lantern', 'not verified: the day, no time and no café');
select ok(pg_temp.heard(8, 'new_event') is not null, 'a member hears it as before');
select is(coalesce(pg_temp.heard(10, 'new_event'), pg_temp.heard(11, 'new_event')), null, 'switched off is silent, for a follower and a member');
select is(coalesce(pg_temp.heard(4, 'new_event'), pg_temp.heard(5, 'new_event'), pg_temp.heard(12, 'new_event')), null, 'the organisers hear it another way, and a stranger not at all');
update public.events set status = 'confirmed' where id = pg_temp.id('e', 2);
select is((select string_agg(right(n.user_id::text, 2), ' ' order by n.user_id) from public.notifications n where n.body ~ 'Her stories' or n.target ->> 'eventId' = pg_temp.id('e', 2)::text), '03', 'one for women: only the verified woman hears that it is there');

-- Announcements ------------------------------------------------------------------------------------------
select is(pg_temp.alerts(2, 'null', 'false'), 'true false', 'a follower wants no announcements');
select is(pg_temp.act(5, format('select (p ->> ''members'') || '' '' || (p ->> ''followers'') from public.post_announcement(%L, ''Bring a pen.'') p', pg_temp.id('a', 1))), '4 4', 'a post says how many it went to');
select is((select string_agg(right(n.user_id::text, 2), ' ' order by n.user_id) from public.notifications n where n.source_key like 'announcement:%'), '01 03 04 07 08 10 11', 'followers and members, without the author and whoever switched it off');
select is(pg_temp.heard(1, 'announcement'), 'An announcement from Page Turners / Bring a pen.', 'the words');

-- A hidden community ---------------------------------------------------------------------------------------
delete from public.notifications;
update public.communities set hidden_at = now() where id = pg_temp.id('a', 1);
select is(pg_temp.follow(12), 'P0002 not_found', 'nobody can follow it');
select is(pg_temp.alerts(1, 'false', 'null'), 'P0002 not_found', 'nor change the alerts');
insert into public.announcements (community_id, author_id, text) values (pg_temp.id('a', 1), pg_temp.uid(4), 'Still here.');
update public.events set status = 'confirmed' where id = pg_temp.id('e', 3);
select is((select count(*) from public.notifications n where n.source_key ~ '^(announcement|new_event):'), 0::bigint, 'and it tells nobody anything');
select is(pg_temp.leave(10), 'none', 'a follower can still stop following');

-- The limit, and an account that goes ------------------------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a', 100 + n), 'Circle ' || n, 'circle-1730-' || n, 'Test circle', 'Books', 'Test Area', 'Weekly' from generate_series(1, 61) n;
select is((select count(*) from (select pg_temp.follow(12, 100 + n) as r from generate_series(1, 60) n) t where t.r = 'follower'), 60::bigint, '60 in a day');
select is(pg_temp.follow(12, 161), 'CF122 day', 'not 61');
select is(pg_temp.follow(12, 101), 'follower', 'what is followed already does not count');
select is(pg_temp.act(12, 'select jsonb_array_length(public.my_data() -> ''following'')'), '60', 'the copy of a person''s data has them');
select is(pg_temp.act(2, 'select public.my_data() -> ''community_alerts'' -> 0 ->> ''announcements'''), 'false', 'and the alerts');
select private.archive_account(pg_temp.uid(12));
select is((select count(*) from public.community_followers f where f.user_id = pg_temp.uid(12)), 0::bigint, 'a deleted account follows nothing');

select * from finish();
rollback;
