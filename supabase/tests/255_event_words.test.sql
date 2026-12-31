-- An event at any active café: the area counts them all, and a title that gives the café away gives way
-- (docs/contracts/events-access.md, "What a title gives away").
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc

-- The area ------------------------------------------------------------------------------------------------
select pg_temp.event(1, 1, 1, 'December read', now() + interval '1 day', now() + interval '1 day 2 hours');
select pg_temp.event(2, 1, 2, 'Poems at Sorrel and Rye', now() + interval '2 days', now() + interval '2 days 2 hours');
select pg_temp.event(3, 2, 4, 'Winter read', now() + interval '3 days', now() + interval '3 days 2 hours');
create function pg_temp.area(e integer) returns text language sql as $$
  select pg_temp.as_person(1, 'select public.event_page(pg_temp.id(''e'', ' || e || ')) ->> ''area''')
$$;
select is(pg_temp.area(1), 'Lahore', 'two active cafés, one with a card and one without: the city');
insert into public.cafes (id, name, location, area, status) values (pg_temp.id('c', 8), 'Tansy Yard', extensions.st_point(74.5, 31.6, 4326)::extensions.geography, 'Gulberg III', 'live');
select is(pg_temp.area(1), 'Gulberg III', 'a third, without a card: the neighbourhood');
select is(pg_temp.area(2), 'Model Town', 'a café without a card beside others without');
select is(pg_temp.area(3), 'Lahore', 'the only active café there, without a card: the city');
insert into public.cafes (id, name, location, area, status)
select pg_temp.id('c', n), name, extensions.st_point(74.5, 31.6, 4326)::extensions.geography, 'Copse End', 'live' from (values (7, 'Fern'), (9, 'Marrow Yard')) x(n, name);
select is(pg_temp.area(3), 'Copse End', 'two more open, without a card: the neighbourhood');
update public.cafes set status = 'paused' where id = pg_temp.id('c', 7);
select is(pg_temp.area(3), 'Lahore', 'it goes on hold: the city again');
select is(pg_temp.as_person(2, $$select public.event_page(pg_temp.id('e', 3)) ->> 'area'$$), 'Copse End', 'a verified person reads the neighbourhood');

-- What names the café or its street -------------------------------------------------------------------------
insert into public.cafes (id, name, short_name, location, area, address, status)
select pg_temp.id('c', n), name, null, extensions.st_point(74.3, 31.5, 4326)::extensions.geography, 'Copse End', address, 'live'
  from (values (20, 'Grové & Co', '13-C Main Boulevard, Copse End'), (21, 'Butler''s', '12 M.M. Alam Road, Copse End'), (22, 'Qi', 'Street 12, Copse End'),
               (23, 'The Coffee House', null), (24, 'Book Nook', '4 Salt and Pepper Lane'), (25, 'Salt & Stone', '5th Street'), (26, 'Café 9', '')) x(n, name, address);
select is(private.names_place(w.said, pg_temp.id('c', w.c))::text, w.got, 'café ' || w.c || ': ' || w.said)
  from (values
    (20, 'An evening at GROVE', '{cafe}'), (20, E'Grove\u0301 by night', '{cafe}'), (20, 'grové-co meetup', '{cafe}'), (20, 'Ｇｒｏｖｅ nights', '{cafe}'), (20, 'G.R.O.V.E.', '{cafe}'),
    (20, 'Engrove yourself', '{}'), (20, 'Picnic on Main Boulevard', '{street}'), (20, 'The main thing', '{}'),
    (21, 'Butlers and books', '{cafe}'), (21, 'Butler’s night', '{cafe}'), (21, 'With the butler', '{cafe}'), (21, 'MM Alam Road stroll', '{street}'), (21, 'Off M. M. Alam', '{street}'),
    (22, 'Tea at Qi', '{cafe}'), (22, 'Quiet hour', '{}'), (22, 'Street 12 cricket', '{street}'), (22, 'Street 120 cricket', '{}'),
    (23, 'Reading at the Coffee House', '{cafe}'), (23, 'Meet me at Coffee House', '{cafe}'), (23, 'A coffee, a house, a story', '{}'),
    (24, 'Booknook swap', '{cafe}'), (24, 'The book-nook', '{cafe}'), (24, 'A nook for a book', '{}'), (24, 'Salt and Pepper Lane at dusk', '{street}'),
    (25, 'Salt and Stone sketching', '{cafe}'), (25, 'SALT&STONE', '{cafe}'), (25, 'A walk on 5th Street', '{street}'),
    (26, 'Evening at cafe 9', '{cafe}'), (26, 'Chapter 19', '{}')) w(c, said, got);
select is(private.names_place('December read', pg_temp.id('c', n)), '{}'::text[], 'an ordinary title names no café: ' || n) from unnest(array[1, 2, 3, 4, 5, 6, 20, 21, 22, 23, 24, 25, 26]) n;
delete from public.cafes where id in (select pg_temp.id('c', n) from generate_series(20, 26) n);

-- The title, wherever it stands ------------------------------------------------------------------------------
select pg_temp.event(4, 2, 4, 'Tea at Juniper', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(5, 2, 4, 'Copse End by candle', now() + interval '4 days', now() + interval '4 days 2 hours');
select is(pg_temp.as_person(n, 'select public.event_page(pg_temp.id(''e'', ' || e || ')) ->> ''title'''), got, who || ' reads the title: ' || e)
  from (values (0, 'signed out'), (1, 'not verified'), (5, 'a host who is not verified')) w(n, who)
  cross join (values (1, 'December read'), (2, 'An event by Page Turners'), (3, 'Winter read'), (4, 'An event by Juniper Readers'), (5, 'An event by Juniper Readers')) t(e, got);
select is(pg_temp.as_person(2, $$select public.event_page(pg_temp.id('e', 4)) ->> 'title'$$), 'Tea at Juniper', 'verified: as it was written');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(1), 'going' from generate_series(1, 5) e;
insert into public.community_members (community_id, user_id) select pg_temp.id('a', a), pg_temp.uid(1) from generate_series(1, 3) a;
create temporary table ways as select * from (values
  ('the tab', 'select public.community_events()::text'), ('the community''s page', 'select public.community_events(pg_temp.id(''a'', 1))::text'),
  ('my events', 'select public.my_events()::text'), ('home', 'select public.my_home()::text'), ('the list over the map', 'select public.hangouts_near() ->> ''events'''),
  ('my data', 'select public.my_data()::text'), ('the button', 'select public.event_button(pg_temp.id(''e'', 2))::text')) x(way, q);
grant select on ways to anon, authenticated;
select ok(pg_temp.as_person(1, q) !~* 'sorrel|rowan|tea at|by candle|copse', 'not verified, nothing names the café: ' || way) from ways order by way;
select ok(pg_temp.as_person(1, q) ~ 'An event by Page Turners', 'and the title stands in: ' || way) from ways where way not in ('home', 'the button') order by way;

-- A notice: the title stands in there too, with a capital only where a sentence starts.
delete from public.notifications;
update public.event_rsvps set status = 'cancelled' where event_id = pg_temp.id('e', 2);
update public.events set status = 'requested' where id = pg_temp.id('e', 2);
update public.events set status = 'confirmed' where id = pg_temp.id('e', 2);
select is((select string_agg(n.title || ' / ' || n.body, ' + ') from public.notifications n where n.user_id = pg_temp.uid(1)),
  'Page Turners has a new event / An event by Page Turners, ' || private.day_text(now() + interval '2 days') || ', in Model Town. Verify to see where.', 'a new event, to a member who is not verified');
select private.tell(pg_temp.uid(2), 'payment', 'A place is held for you at An event by Page Turners', 'An event by Page Turners has moved. See An event by Alley Cats.', jsonb_build_object('screen', 'event', 'eventId', pg_temp.id('e', 2)), 'pay_hold:x');
select is((select n.title || ' / ' || n.body from public.notifications n where n.user_id = pg_temp.uid(2) and n.source_key = 'pay_hold:x'),
  'A place is held for you at an event by Page Turners / An event by Page Turners has moved. See an event by Alley Cats.', 'in the middle of a sentence it has a small letter');

-- An announcement about an event, for who is not verified --------------------------------------------------------
create function pg_temp.reads(txt text, about integer) returns text language plpgsql as $$
begin
  delete from public.announcements;
  insert into public.announcements (community_id, author_id, event_id, text) values (pg_temp.id('a', 1), pg_temp.uid(4), pg_temp.id('e', about), txt);
  return pg_temp.as_person(1, 'select coalesce(x ->> ''text'', ''waits'') || '' '' || (x ->> ''verify'') from jsonb_array_elements(public.community_announcements(pg_temp.id(''a'', 1))) x');
end $$;
select is(pg_temp.reads(w.txt, 1), 'waits true', 'about an event, with its time: ' || w.txt)
  from (values ('Doors open at 7'), ('We start 7:30 sharp'), ('Come by 7 pm'), ('19:00, bring a mug'), ('See you at eight'), ('From half past six'), ('Until midnight'), ('7PM!'), ('At 6.30 p.m. please')) w(txt);
select is(pg_temp.reads(w.txt, 1), w.txt || ' false', 'about an event, without: ' || w.txt)
  from (values ('We are 7 already'), ('Bring 2 books'), ('One more thing: a mug'), ('Look at page 12'), ('Read chapter 19 before')) w(txt);
select is(pg_temp.reads('Doors open at 7', null), 'Doors open at 7 false', 'about no event: as it was written');
select is(pg_temp.reads('Upstairs at Sorrel and Rye', null), 'waits true', 'and one that names a café without a card waits');

select * from finish();
rollback;
