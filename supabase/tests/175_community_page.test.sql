-- An invite link, where a community meets, its past events, and an event that is on or over.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('75000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '7500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
insert into auth.users (id, phone) select pg_temp.uid(n), '923001750' || lpad(n::text, 3, '0') from generate_series(1, 12) n;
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-1750', 'Book circle', 'Books', 'Test Area', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Lamp Runners', 'lamp-runners-1750', 'Run crew', 'Running', 'Test Area', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Four'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Five'),
  (pg_temp.id('a', 2), pg_temp.uid(6), 'organiser', 'Six');
insert into public.community_members (community_id, user_id) values
  (pg_temp.id('a', 1), pg_temp.uid(4)), (pg_temp.id('a', 1), pg_temp.uid(5)), (pg_temp.id('a', 2), pg_temp.uid(6));

create function pg_temp.more(n integer, path text) returns text language sql as $$
  select pg_temp.act(n, format('select public.community_more(%L) #>> %L', pg_temp.id('a', 1), path))
$$;
create function pg_temp.names(n integer, part text) returns text language sql as $$
  select pg_temp.act(n, format('select string_agg(concat_ws('' '', x ->> ''title'', x ->> ''name'', x ->> ''attended''), '', '' order by o) from jsonb_array_elements(public.community_more(%L) -> %L) with ordinality t(x, o)', pg_temp.id('a', 1), part))
$$;
create function pg_temp.event(n integer, e integer, path text) returns text language sql as $$
  select pg_temp.act(n, format('select public.event_page(%L) #>> %L', pg_temp.id('e', e), path))
$$;

-- The invite link ------------------------------------------------------------------------------------------
select is(pg_temp.act(0, 'select public.community_by_invite('' Page-Turners-1750 '')'), format('{"id": "%s", "kind": "Book circle", "name": "Page Turners"}', pg_temp.id('a', 1)), 'signed out: the name and what it is, no more');
select is(pg_temp.act(0, 'select public.community_by_invite(''nothing-here'')'), null, 'a link that leads nowhere');
update public.communities set hidden_at = now() where id = pg_temp.id('a', 2);
select is(pg_temp.act(0, 'select public.community_by_invite(''lamp-runners-1750'')'), null, 'nor to one that is hidden');

-- 1 and 2 are over at café 1 and café 2, 3 was over long ago, 4 was for women, 5 is on, 6 and 7 are to come, 8 is
-- what nobody accepted, 9 was cancelled.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', c), 'Evening ' || n, now() + d * interval '1 hour', now() + (d + 2) * interval '1 hour', 10, s::public.event_status, au
  from (values (1, 1, -48, 'confirmed', 'open'), (2, 2, -72, 'confirmed', 'open'), (3, 1, -3000, 'confirmed', 'open'), (4, 1, -24, 'confirmed', 'women'),
    (5, 1, -1, 'confirmed', 'open'), (6, 1, 48, 'confirmed', 'women'), (7, 1, 72, 'confirmed', 'open'), (8, 2, -30, 'requested', 'open'), (9, 2, -20, 'cancelled', 'open')) x(n, c, d, s, au);
insert into public.event_rsvps (event_id, user_id, status)
select pg_temp.id('e', e), pg_temp.uid(n), 'going' from (values (1, 2), (1, 3), (5, 2), (5, 3)) x(e, n);
insert into public.visits (id, user_id, cafe_id, staff_id, drinks, code_window, event_id)
select pg_temp.id('d', e * 10 + n), pg_temp.uid(n), pg_temp.id('c', 1), pg_temp.id('f', 1), 1, 750000 + e * 10 + n, pg_temp.id('e', e) from (values (1, 3), (1, 6), (5, 3)) x(e, n);
insert into public.event_attendance (event_id, user_id, visit_id)
select pg_temp.id('e', e), pg_temp.uid(n), pg_temp.id('d', e * 10 + n) from (values (1, 3), (1, 6), (5, 3)) x(e, n);
insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
values (pg_temp.uid(3), private.season_for('Testville', now()), 'Testville', 30, 'event', 'test-1750', pg_temp.id('c', 1), pg_temp.id('d', 13));

-- Where it meets, and what is behind it -----------------------------------------------------------------------
select is(pg_temp.names(2, 'meets_at'), 'Lantern Coffee House, Quince Corner', 'the usual café first');
select is(pg_temp.names(2, 'past'), 'Evening 1 2, Evening 2 0, Evening 3 0', 'past events, the newest first, with how many came');
select is(pg_temp.names(3, 'past'), 'Evening 4 0, Evening 1 2, Evening 2 0', 'one for women shows to a verified woman');
select is(pg_temp.act(1, format('select public.community_more(%L)', pg_temp.id('a', 1))), '{"past": [], "meets_at": []}', 'not verified: no café at all');
select ok(pg_temp.act(2, format('select public.community_more(%L)', pg_temp.id('a', 1))) !~ 'Person|75000000-', 'never who came');
select is(pg_temp.act(0, format('select public.community_more(%L)', pg_temp.id('a', 1))), '42501', 'signed out: nothing');
select is(pg_temp.act(2, format('select public.communities_meet_at() -> %L ->> ''short_name''', pg_temp.id('a', 1))), 'Lantern', 'the row of the Communities tab has the usual café');
select is(pg_temp.act(1, 'select public.communities_meet_at()'), '{}', 'and none for somebody who is not verified');

-- An event that is over ------------------------------------------------------------------------------------------
select is(pg_temp.event(3, 1, '{attended}') || ' ' || pg_temp.event(3, 1, '{there}'), '2 yes', 'how many came, and that they were there');
select is(pg_temp.event(2, 1, '{there}'), 'missed', 'going and not scanned');
select is(pg_temp.event(2, 1, '{next,title}'), 'Evening 7', 'what is next, and not the one for women');
select is(pg_temp.event(3, 1, '{next,title}'), 'Evening 6', 'which a verified woman sees');
select is(pg_temp.event(1, 1, '{attended}'), null, 'not verified: none of it');
select is(pg_temp.act(1, format('select (public.event_page(%L) ?| array[''attended'', ''there'', ''ticket'', ''in'', ''next'', ''staff''])::text', pg_temp.id('e', 1))), 'false', 'not even that it is left out');

-- One that is on now ------------------------------------------------------------------------------------------------
select is(pg_temp.event(3, 5, '{in}') || ' ' || pg_temp.event(3, 5, '{ticket}'), 'true false', 'scanned in');
select is(pg_temp.event(2, 5, '{in}') || ' ' || pg_temp.event(2, 5, '{ticket}'), 'false true', 'not yet, with a ticket');
select is(coalesce(pg_temp.event(3, 5, '{there}'), pg_temp.event(2, 5, '{there}')), null, 'and who was there is said once it is over');
select is(coalesce(pg_temp.event(3, 5, '{attended}'), pg_temp.event(3, 5, '{next}')), null, 'nobody is told how many came before it is over');
select is(pg_temp.event(2, 7, '{description}') is not null, true, 'the page is otherwise as it was');

select * from finish();
rollback;
