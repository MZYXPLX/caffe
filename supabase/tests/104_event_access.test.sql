-- Who sees an event (docs/contracts/events-access.md): never where it is for somebody who is not verified, and
-- nothing at all of a women-only one for anybody but verified women, its organisers and the host café's staff.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('04000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '0400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
-- One value as person n; 0 is signed out.
create function pg_temp.as_person(n integer, q text) returns text language plpgsql as $$
declare v text;
begin
  if n = 0 then perform pg_temp.login_anon(); else perform pg_temp.login(n); end if;
  begin
    execute q into v;
  exception when others then
    get stacked diagnostics v = pg_exception_detail;
    v := sqlstate || ' ' || coalesce(nullif(v, ''), sqlerrm);
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;
create function pg_temp.verify(n integer, woman boolean) returns void language sql as $$
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', woman, 8, now(), now(), woman)
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- People: 1 not verified, 2 a verified man, 3 a verified woman, 4 the organiser (a verified man), 5 the
-- co-host, who is not verified, 6 a barista of the host café with an account, not verified, 7 a verified
-- woman who was banned, 8 the host café's owner, 9 an admin, 11 to 14 more men, 21 to 24 more women.
insert into auth.users (id, phone)
select pg_temp.uid(n), '923004000' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '04000000-%';
select pg_temp.verify(n, false) from unnest(array[2, 4, 11, 12, 13, 14]) n;
select pg_temp.verify(n, true) from unnest(array[3, 7, 21, 22, 23, 24]) n;
update auth.users set banned_until = now() + interval '100 years' where id = pg_temp.uid(7);
insert into public.admins (user_id) values (pg_temp.uid(9));

insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink'),
  (pg_temp.id('b', 2), 'Second Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status) values
  (true, pg_temp.id('c', 1), pg_temp.id('b', 1), 'Lantern Coffee House', 'Lantern',
   extensions.st_point(74.3417, 31.5133, 4326)::extensions.geography, 'Gulberg III', '12-B, Copperfield Road, Gulberg III', 'live'),
  (true, pg_temp.id('c', 2), pg_temp.id('b', 2), 'Quince Café', null,
   extensions.st_point(74.40, 31.47, 4326)::extensions.geography, 'DHA Phase 5', '4 Willow Lane, DHA Phase 5', 'live'),
  -- Two more cafés in each neighbourhood, so that naming it tells nobody which one.
  (true, pg_temp.id('c', 8), pg_temp.id('b', 2), 'Bramble Rooms', null,
   extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Gulberg III', '9 Larch Road, Gulberg III', 'live'),
  (true, pg_temp.id('c', 10), pg_temp.id('b', 2), 'Tansy Yard', null,
   extensions.st_point(74.36, 31.52, 4326)::extensions.geography, 'Gulberg III', '3 Larch Road, Gulberg III', 'live'),
  (true, pg_temp.id('c', 11), pg_temp.id('b', 2), 'Marrow Yard', null,
   extensions.st_point(74.42, 31.48, 4326)::extensions.geography, 'DHA Phase 5', '6 Alder Lane, DHA Phase 5', 'live'),
  (true, pg_temp.id('c', 9), pg_temp.id('b', 2), 'Thimble Corner', null,
   extensions.st_point(74.41, 31.48, 4326)::extensions.geography, 'DHA Phase 5', '2 Alder Lane, DHA Phase 5', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Bilal', 'barista', null),
  (pg_temp.id('f', 2), pg_temp.id('c', 1), 'Hina', 'barista', pg_temp.uid(6)),
  (pg_temp.id('f', 3), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(8));
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-04', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Organiser'),
  (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host');

insert into public.communities (id, name, slug, kind, tag, area, often, hidden_at) values
  (pg_temp.id('a', 2), 'Taken Down', 'taken-down-04', 'Run crew', 'Running', 'Gulberg III', 'Never', now());
-- 1 open, 2 for women, 3 names the café in its title, 4 is cancelled, 5 is over, 6 was only asked for, 7 is of a
-- hidden community, 8 was taken back.
insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, audience, approval)
select pg_temp.id('e', n), pg_temp.id('a', a), pg_temp.id('c', 1), t, 'Upstairs at Lantern', now() + s, now() + s + interval '2 hours',
       10, st::public.event_status, au, au = 'women'
  from (values (1, 1, 'December read', interval '1 day', 'confirmed', 'open'), (2, 1, 'Her stories', interval '2 days', 'confirmed', 'women'),
               (3, 1, 'Poems at LANTERN', interval '3 days', 'confirmed', 'open'), (4, 1, 'Short stories', interval '4 days', 'cancelled', 'open'),
               (5, 1, 'November read', interval '-9 days', 'done', 'open'), (6, 1, 'Not yet', interval '5 days', 'requested', 'open'),
               (7, 2, 'A run', interval '1 day', 'confirmed', 'open'), (8, 1, 'Never mind', interval '5 days', 'cancelled', 'open')) x(n, a, t, s, st, au);
update public.events set cancelled_at = now(), cancelled_by = pg_temp.uid(4), cancel_reason = 'Lantern is closed that day' where id = pg_temp.id('e', 4);
update public.events set withdrawn = true where id = pg_temp.id('e', 8);
update public.users set show_name = true, show_name_asked = true where id = pg_temp.uid(3);
insert into public.event_rsvps (event_id, user_id, status) values
  (pg_temp.id('e', 1), pg_temp.uid(3), 'going'), (pg_temp.id('e', 2), pg_temp.uid(3), 'going'), (pg_temp.id('e', 1), pg_temp.uid(1), 'going');
insert into public.announcements (community_id, author_id, event_id, text, created_at) values
  (pg_temp.id('a', 1), pg_temp.uid(4), null, 'We start at eight sharp.', now() - interval '1 day'),
  (pg_temp.id('a', 1), pg_temp.uid(4), pg_temp.id('e', 1), 'See you on Copperfield Road.', now() - interval '2 days'),
  (pg_temp.id('a', 1), pg_temp.uid(4), pg_temp.id('e', 2), 'Her stories needs a reader.', now() - interval '3 days');
insert into public.visits (id, user_id, cafe_id, staff_id, code_window, drinks, event_id, created_at)
select pg_temp.id('d', 1), pg_temp.uid(3), pg_temp.id('c', 1), pg_temp.id('f', 1), 1, 1, pg_temp.id('e', 5), now();
insert into public.event_attendance (event_id, user_id, visit_id) values (pg_temp.id('e', 5), pg_temp.uid(3), pg_temp.id('d', 1));

-- Every way in, for everybody who may not know where it is ------------------------------------------
create temp table ways (way text, q text);
insert into ways values
  ('the tab', 'select public.community_events()::text'),
  ('the community page', 'select public.community_events(pg_temp.id(''a'', 1))::text'),
  ('a link to an event', 'select public.event_page(pg_temp.id(''e'', 1))::text'),
  ('a link to one that names the café', 'select public.event_page(pg_temp.id(''e'', 3))::text'),
  ('a link to a cancelled one', 'select public.event_page(pg_temp.id(''e'', 4))::text'),
  ('a link to one that is over', 'select public.event_page(pg_temp.id(''e'', 5))::text'),
  ('a link to one for women', 'select public.event_page(pg_temp.id(''e'', 2))::text'),
  ('the button', 'select public.event_button(pg_temp.id(''e'', 1))::text'),
  ('the button of a cancelled one', 'select public.event_button(pg_temp.id(''e'', 4))::text'),
  ('my events', 'select public.my_events()::text'),
  ('my answers', 'select jsonb_agg(m)::text from public.my_rsvps() m'),
  ('the map', 'select jsonb_agg(m.events)::text from public.explore_cafes(''Lahore'') m'),
  ('announcements', 'select public.community_announcements(pg_temp.id(''a'', 1))::text'),
  ('the board', 'select public.community_board(''Lahore'')::text'),
  ('the organiser''s list', 'select public.organiser_events(pg_temp.id(''a'', 1))::text'),
  ('the table', 'select jsonb_agg(e)::text from public.events e'),
  ('answers with their event', 'select jsonb_agg(e)::text from public.event_rsvps r join public.events e on e.id = r.event_id'),
  ('attendance', 'select jsonb_agg(e)::text from public.event_attendance e');
grant select on ways to anon, authenticated;

create function pg_temp.tells(n integer, q text) returns boolean language sql as $$
  select coalesce(pg_temp.as_person(n, q), '') ~* 'lantern|copperfield|c0400000|b0400000|31\.51|74\.34|omar|hina'
$$;
select is(pg_temp.tells(w.n, k.q), false, w.who || ' is not told where: ' || k.way)
  from ways k cross join (values (0, 'signed out'), (1, 'not verified'), (5, 'an organiser who is not verified'), (7, 'banned')) w(n, who)
 order by w.n, k.way;
select is(pg_temp.as_person(w.n, k.q) ~ 'Her stories|e0400000-0000-4000-8000-000000000002', false, w.who || ' does not hear of one for women: ' || k.way)
  from ways k cross join (values (0, 'signed out'), (1, 'not verified'), (2, 'a verified man'), (7, 'a banned woman')) w(n, who)
 where pg_temp.as_person(w.n, k.q) is not null order by w.n, k.way;
select is(pg_temp.tells(2, k.q), true, 'a verified man is told: ' || k.way)
  from ways k where k.way in ('the tab', 'the community page', 'a link to an event', 'the map', 'announcements') order by k.way;

-- What they get instead ------------------------------------------------------------------------------
create function pg_temp.keys(n integer, e integer) returns text language sql as $$
  select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.as_person(n, 'select public.event_page(pg_temp.id(''e'', ' || e || '))')::jsonb) k
$$;
select is(pg_temp.keys(0, 1), 'area,button,community,day,id,mine,status,title,verify', 'signed out: a link has these and no more');
select is(pg_temp.keys(1, 4), 'area,button,community,day,id,mine,status,title,verify', 'not verified: a cancelled one, without its reason');
select is((pg_temp.as_person(1, $$select public.event_page(pg_temp.id('e', 1))$$)::jsonb) - 'id' - 'community' - 'day',
  '{"title": "December read", "area": "Gulberg III", "verify": true, "status": "confirmed", "button": {"kind": "verify"},
    "mine": {"status": "going", "walk_in": false}}'::jsonb, 'a place from before the rule is kept, and does not say where');
select is(pg_temp.as_person(1, $$select public.event_page(pg_temp.id('e', 3)) ->> 'title'$$), 'An event by Page Turners', 'a title that names the café gives way to "An event by" and the community''s name');
select is(pg_temp.as_person(2, $$select public.event_page(pg_temp.id('e', 3)) ->> 'title'$$), 'Poems at LANTERN', 'not for a verified person');
select is(pg_temp.as_person(1, $$select count(*) from jsonb_array_elements(public.community_events()) x where x -> 'community' ->> 'id' like 'a04%'$$), '2', 'not verified: two open events on the tab');
select is(pg_temp.as_person(2, $$select count(*) from jsonb_array_elements(public.community_events()) x where x -> 'community' ->> 'id' like 'a04%'$$), '2', 'a verified man: the same two');
select is(pg_temp.as_person(3, $$select count(*) from jsonb_array_elements(public.community_events()) x where x -> 'community' ->> 'id' like 'a04%'$$), '3', 'a verified woman: three');
select is(pg_temp.as_person(4, $$select count(*) from jsonb_array_elements(public.community_events()) x where x -> 'community' ->> 'id' like 'a04%'$$), '3', 'the organiser, a man: three');
select is(pg_temp.as_person(1, $$select x ->> 'text' from jsonb_array_elements(public.community_announcements(pg_temp.id('a', 1))) x where (x ->> 'verify')::boolean$$), null,
  'an announcement with the street has no text');
select is(pg_temp.as_person(1, $$select string_agg(x ->> 'text', '|') from jsonb_array_elements(public.community_announcements(pg_temp.id('a', 1))) x$$), 'We start at eight sharp.', 'and the others have theirs');

-- One for women --------------------------------------------------------------------------------------
select is(pg_temp.as_person(w.n, $$select public.event_page(pg_temp.id('e', 2)) ->> 'verify'$$), w.got, 'a link to one for women: ' || w.who)
  from (values (0, null, 'signed out'), (1, null, 'not verified'), (2, null, 'a verified man'), (3, 'false', 'a verified woman'),
               (4, 'false', 'the organiser, a man'), (5, 'true', 'the co-host, not verified'), (6, 'false', 'the host café''s staff'),
               (7, null, 'a banned woman'), (8, 'false', 'the host café''s owner')) w(n, got, who);
select is(pg_temp.as_person(2, $$select public.event_page(pg_temp.id('e', 2))$$), pg_temp.as_person(2, $$select public.event_page(pg_temp.id('e', 99))$$),
  'the same answer as for an event that does not exist');
select is(pg_temp.as_person(3, 'select public.event_page(pg_temp.id(''e'', ' || w.n || '))::text'), null, 'not there for a verified woman either: ' || w.who)
  from (values (6, 'only asked for'), (7, 'of a hidden community'), (8, 'taken back')) w(n, who);

-- The map and the café's page --------------------------------------------------------------------------
create function pg_temp.map(n integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select sum(jsonb_array_length(m.events)) from public.explore_cafes(''Lahore'') m where m.id::text like ''c04%''')
$$;
select is(pg_temp.map(w.n), w.got, 'the map''s events: ' || w.who)
  from (values (0, '0', 'signed out'), (1, '0', 'not verified'), (2, '2', 'a verified man'), (3, '3', 'a verified woman'), (4, '3', 'the organiser'),
               (5, '0', 'the co-host, not verified'), (6, '0', 'staff, not verified'), (7, '0', 'banned')) w(n, got, who);
select is(pg_temp.as_person(w.n, $$select count(*) from public.cafe_page(pg_temp.id('c', 1)) p where p::text ~ 'December read'$$), w.got, 'the café''s page: ' || w.who)
  from (values (0, '0', 'signed out'), (1, '0', 'not verified'), (2, '1', 'verified')) w(n, got, who);

-- The tables ---------------------------------------------------------------------------------------------
select ok(coalesce(pg_temp.as_person(w.n, 'select count(*) from public.' || t.t), '') in ('0', '42501 permission denied for table ' || t.t), 'nobody reads ' || t.t || ': ' || w.n)
  from (values (0), (1), (3), (4), (6), (8)) w(n) cross join (values ('events'), ('event_rsvps'), ('event_attendance')) t(t);
select is(pg_temp.as_person(9, 'select count(*) > 0 from public.events'), 'true', 'the team does');

-- Names of who is going, and blocks ------------------------------------------------------------------------
create function pg_temp.names(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, 'select count(*) from public.event_shown_going(pg_temp.id(''e'', ' || e || '))')
$$;
select is(pg_temp.names(2, 1), '1', 'a verified person reads who shows their name');
select is(pg_temp.names(1, 1), '0', 'somebody who is not verified does not');
select is(pg_temp.names(2, 2), '0', 'nor a man at one for women');
select is(pg_temp.names(21, 2), '1', 'a woman does');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(3), pg_temp.uid(11)), (pg_temp.uid(4), pg_temp.uid(11));
select is(pg_temp.names(11, 1), '0', 'a blocked person does not read the name of who blocked them');
select is(pg_temp.as_person(11, $$select public.event_page(pg_temp.id('e', 1)) ->> 'verify'$$), 'false', 'and a block by the organiser does not hide the event');

-- The owner's run and one's own check-in ---------------------------------------------------------------------
select is(pg_temp.as_person(8, $$select public.owner_event_run(pg_temp.id('e', 1))::text$$), '{' || pg_temp.id('e', 1) || '}', 'the owner reads the run of an event at their café');
select is(pg_temp.as_person(w.n, $$select public.owner_event_run(pg_temp.id('e', 1))::text$$), null, 'nobody else does: ' || w.n) from (values (3), (4), (6)) w(n);
select is(pg_temp.as_person(3, $$select public.event_check_in(pg_temp.id('d', 1)) -> 'event' ->> 'title'$$), 'November read', 'what the scan gave, to the person who was there');
select is(pg_temp.as_person(2, $$select public.event_check_in(pg_temp.id('d', 1))::text$$), null, 'and to nobody else');
select is(pg_temp.as_person(0, $$select public.my_events()::text$$) ~ '^42501', true, 'signed out: no events of one''s own');

-- The old kind is gone ------------------------------------------------------------------------------------------
select throws_ok($$update public.events set audience = 'adults' where id = pg_temp.id('e', 1)$$, '23514', null, 'no event is for "18 and over" any more');

-- What a text gives away ---------------------------------------------------------------------------------------
select is(private.names_place(w.said, pg_temp.id('c', 1)), w.got::text[], 'names the place? ' || w.said)
  from (values ('Meet at Lantern', '{cafe}'), ('meet at LANTERN COFFEE HOUSE tonight', '{cafe}'), ('Coffee and a house in Gulberg III', '{}'),
               ('Off Copperfield Road, second gate', '{street}'), ('Lantern, Copperfield Rd', '{cafe,street}'), ('December read', '{}'), ('', '{}')) w(said, got);
select is(private.names_place('Quince Cafe it is', pg_temp.id('c', 2)), '{cafe}'::text[], 'an accent makes no difference');

-- A neighbourhood with fewer than three active cafés, in a group that has no more, says too much --------------------
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status) values
  (true, pg_temp.id('c', 3), pg_temp.id('b', 2), 'Juniper Room', null,
   extensions.st_point(74.30, 31.55, 4326)::extensions.geography, 'Copse End', '7 Rowan Lane, Copse End', 'live');
insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, audience)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 3), t, 'A table in Copse End', now() + interval '6 days', now() + interval '6 days 2 hours', 10, 'confirmed', 'open'
  from (values (11, 'Winter read'), (12, 'A walk in Copse End')) x(n, t);
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 11), pg_temp.uid(1), 'going');
insert into public.announcements (community_id, author_id, event_id, text, created_at) values
  (pg_temp.id('a', 1), pg_temp.uid(4), null, 'See you all in Copse End.', now() - interval '4 days');
-- Every function that names the neighbourhood of an event, for somebody who may not know the café.
create temp table area_ways (n integer, q text);
insert into area_ways
select w.n, k.q from (values (0), (1), (5), (7)) w(n) cross join (values
    ('select public.event_page(pg_temp.id(''e'', 11)) ->> ''area'''),
    ('select x ->> ''area'' from jsonb_array_elements(public.community_events()) x where x ->> ''id'' = pg_temp.id(''e'', 11)::text'),
    ('select x ->> ''area'' from jsonb_array_elements(public.community_events(pg_temp.id(''a'', 1))) x where x ->> ''id'' = pg_temp.id(''e'', 11)::text')) k(q)
union all select 1, 'select x ->> ''area'' from jsonb_array_elements(public.my_events()) x where x ->> ''id'' = pg_temp.id(''e'', 11)::text'
union all select 5, 'select x ->> ''area'' from jsonb_array_elements(public.organiser_events(pg_temp.id(''a'', 1))) x where x ->> ''id'' = pg_temp.id(''e'', 11)::text';
grant select on area_ways to anon, authenticated;
create function pg_temp.areas() returns text language sql as $$
  select string_agg(distinct coalesce(pg_temp.as_person(w.n, w.q), 'nothing'), ', ') from area_ways w
$$;
-- The title and the announcement that name it, as somebody who is not verified reads them.
create function pg_temp.texts() returns text language sql as $$
  select pg_temp.as_person(1, 'select public.event_page(pg_temp.id(''e'', 12)) ->> ''title''') || ' / '
      || pg_temp.as_person(1, 'select count(*) from jsonb_array_elements(public.community_announcements(pg_temp.id(''a'', 1))) x where x ->> ''text'' ~ ''Copse End''')
$$;
select is(pg_temp.areas(), 'Lahore', 'one café: the city, in every function');
select is(pg_temp.texts(), 'An event by Page Turners / 0', 'one café: nor by the title or an announcement');
select is(coalesce(pg_temp.as_person(w.n, k.q), '') ~* 'copse', false, 'one café: ' || w.n || ' does not read the neighbourhood: ' || k.way)
  from (values (0), (1), (5), (7)) w(n)
  cross join (select way, q from ways union all values ('its page', 'select public.event_page(pg_temp.id(''e'', 11))::text'), ('my data', 'select public.my_data()::text')) k;
select is(pg_temp.as_person(w.n, $$select (e ->> 'area') || ', ' || (e -> 'cafe' ->> 'area') from public.event_page(pg_temp.id('e', 11)) e$$), 'Copse End, Copse End', 'one café: a verified person reads the neighbourhood: ' || w.n)
  from (values (2), (3), (4)) w(n);
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status) values
  (true, pg_temp.id('c', 4), pg_temp.id('b', 1), 'Sorrel and Rye', null,
   extensions.st_point(74.31, 31.55, 4326)::extensions.geography, 'Copse End', '9 Rowan Lane, Copse End', 'draft');
select is(pg_temp.areas(), 'Lahore', 'a second that is not open yet does not count');
update public.cafes set status = 'paused' where id = pg_temp.id('c', 4);
select is(pg_temp.areas(), 'Lahore', 'nor one that is on hold');
update public.cafes set status = 'live', city = 'Multan' where id = pg_temp.id('c', 4);
select is(pg_temp.areas(), 'Lahore', 'nor one in a neighbourhood of that name in another city');
update public.cafes set city = 'Lahore' where id = pg_temp.id('c', 4);
select is(pg_temp.areas() || ' ' || pg_temp.texts(), 'Lahore An event by Page Turners / 0', 'two cafés: still the city');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status) values
  (false, pg_temp.id('c', 5), null, 'Fern Yard', null,
   extensions.st_point(74.32, 31.55, 4326)::extensions.geography, 'Copse End', '11 Rowan Lane, Copse End', 'live');
select is(pg_temp.areas(), 'Copse End', 'three, with a card or without: the neighbourhood, at once and in every function');
select is(pg_temp.texts(), 'A walk in Copse End / 1', 'and the title and the announcement as written');
update public.cafes set status = 'paused' where id = pg_temp.id('c', 4);
select is(pg_temp.areas() || ' ' || pg_temp.texts(), 'Lahore An event by Page Turners / 0', 'one leaves: the city again');
update public.cafes set status = case id when pg_temp.id('c', 3) then 'paused' else 'live' end::public.cafe_status where id in (pg_temp.id('c', 3), pg_temp.id('c', 4));
select is(pg_temp.areas(), 'Lahore', 'also when the one on hold is the café it is at');
select is(private.names_place('A walk in Copse End', pg_temp.id('c', 3)), '{}'::text[], 'the organisers'' warnings stay for the café and its street');

select * from finish();
rollback;
