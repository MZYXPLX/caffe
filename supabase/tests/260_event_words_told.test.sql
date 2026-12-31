-- What an event is called and where it is said to be, for who may not know the café, and who is told what about it
-- (docs/contracts/events-access.md, posting-events.md, paid-events.md, pushes.md). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc
create function pg_temp.told(n integer, k text default '%') returns text language sql as $$
  select string_agg(x.title || ' / ' || x.body, ' + ' order by x.id) from public.notifications x where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) like k
$$;
create function pg_temp.pushed(n integer, k text default '%') returns text language sql as $$
  select string_agg(o.title || ' / ' || o.body, ' + ' order by o.id) from private.push_outbox o join public.notifications x on x.id = o.notification_id
   where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) like k
$$;
-- What becomes of a push that waits when something changes before it goes out. The change is undone.
create function pg_temp.goes(n integer, k text, change text) returns text language plpgsql as $$
declare r text; begin
  begin
    execute change;
    perform public.claim_pushes(100);
    select concat_ws(', ', o.status, o.error) into r from private.push_outbox o where o.user_id = pg_temp.uid(n) and o.title ~ k;
    raise exception using errcode = 'ZZ001';
  exception when sqlstate 'ZZ001' then return r;
  end;
end $$;
create function pg_temp.reads(n integer, e integer, k text default 'title') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.event_page(%L) ->> %L', pg_temp.id('e', e), k))
$$;
create function pg_temp.fresh() returns void language sql as $$
  delete from public.notifications; delete from private.push_outbox;
$$;
create function pg_temp.post(n integer, e integer, c integer, title text, starts timestamptz, rep text default 'none', a integer default 1) returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''live'', jsonb_array_length(x -> ''event_ids''), x ->> ''warnings'') from public.post_event(%L, %L, %L, %L, %L, %L, 10, p_repeat => %L) x',
    pg_temp.id('e', e), pg_temp.id('a', a), pg_temp.id('c', c), title, starts, starts + interval '2 hours', rep))
$$;
create function pg_temp.move(n integer, e integer, c integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.change_event(%L, p_cafe_id => %L) ->> ''requested''', pg_temp.id('e', e), pg_temp.id('c', c)))
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
insert into public.devices (id, user_id, platform, push_token, created_at)
select pg_temp.id('d', n), pg_temp.uid(n), 'ios', 'ExponentPushToken[w' || n || ']', now() - interval '1 hour' from generate_series(1, 24) n;

-- The neighbourhood: one rule for events and hangouts ----------------------------------------------------------------------
insert into public.cafes (id, name, location, area, status)
select pg_temp.id('c', 30 + n), 'Example ' || n, extensions.st_point(74.5, 31.6, 4326)::extensions.geography, 'Fern Hill Block ' || chr(64 + n), 'live' from generate_series(1, 2) n;
select pg_temp.event(n, 1, 31, t, now() + interval '3 days', now() + interval '3 days 2 hours') from (values (1, 'Winter read'), (2, 'A stroll in Fern Hill'), (3, 'Fern Hill Block A by night')) x(n, t);
create function pg_temp.near(e integer) returns text language sql as $$
  select pg_temp.as_person(1, format('select concat_ws('', '', x ->> ''title'', x ->> ''area'', coalesce(x ->> ''group'', ''no group'')) from jsonb_array_elements(public.hangouts_near() -> ''events'') x where x ->> ''id'' = %L', pg_temp.id('e', e)))
$$;
select is(pg_temp.near(w.e), w.got, 'two cafés in the whole group, the city alone: ' || w.e)
  from (values (1, 'Winter read, Lahore, no group'), (2, 'An event by Page Turners, Lahore, no group'), (3, 'An event by Page Turners, Lahore, no group')) w(e, got);
insert into public.cafes (id, name, location, area, status)
values (pg_temp.id('c', 33), 'Example 3', extensions.st_point(74.5, 31.6, 4326)::extensions.geography, 'Fern Hill Block C', 'live');
select is(pg_temp.near(w.e), w.got, 'three in the group: its name: ' || w.e)
  from (values (1, 'Winter read, Fern Hill, Fern Hill'), (2, 'A stroll in Fern Hill, Fern Hill, Fern Hill'), (3, 'An event by Page Turners, Fern Hill, Fern Hill')) w(e, got);
insert into public.cafes (id, name, location, area, status)
select pg_temp.id('c', 33 + n), 'Example ' || 3 + n, extensions.st_point(74.5, 31.6, 4326)::extensions.geography, 'Fern Hill Block A', 'live' from generate_series(1, 2) n;
select is(pg_temp.near(3), 'Fern Hill Block A by night, Fern Hill Block A, Fern Hill', 'three in the neighbourhood: its own');
select is((select string_agg(c.name, ', ') from public.cafes c cross join lateral (select e from public.events e where e.id = pg_temp.id('e', 1)) x
   where c.status = 'live' and private.area_tells(c.id) is distinct from (private.hangout_shown_area(c.area, c.city) is distinct from c.area)), null, 'hangouts and events say the same of every café');
select is(pg_temp.reads(2, 1, 'area'), 'Fern Hill Block A', 'a verified person reads the neighbourhood');

-- The words of a café's name ----------------------------------------------------------------------------------------------------
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b', 9), 'Marrow Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status)
select b is not null, pg_temp.id('c', n), b, name, short, extensions.st_point(74.4, 31.5, 4326)::extensions.geography, 'Copse End', null, 'live'
  from (values (40, null::uuid, 'Winter Garden', null), (41, null, 'The Garden', null), (42, null, 'Tea House', null), (43, null, 'The Old Mill', null), (44, null, 'Fig & Olive', null),
               (45, null, '7 Sages', null), (46, null, 'Café 1969', null), (47, null, 'Copse End Rooms', null), (48, pg_temp.id('b', 9), 'Tansy & Thyme Coffee Bar', 'Thyme'), (49, null, 'Qi Tea Bar', null), (50, null, 'Zoé''s Kitchen', null)) x(n, b, name, short);
select is(private.names_place(w.said, pg_temp.id('c', w.c))::text, w.got, 'café ' || w.c || ': ' || w.said) from (values
  (2, 'Sorrel mornings', '{cafe}'), (2, 'SORREL''S night', '{cafe}'), (2, 'Rye bread for all', '{}'), (3, 'Thimble night', '{cafe}'), (3, 'A corner to read in', '{}'), (5, 'Bramble, again', '{cafe}'), (5, 'Rooms with a view', '{}'),
  (40, 'Winter read', '{}'), (40, 'A garden party', '{}'), (40, 'Evening at Winter Garden', '{cafe}'), (40, 'WinterGarden', '{cafe}'), (41, 'A garden party', '{}'), (41, 'Tea in The Garden', '{cafe}'),
  (42, 'Tea and poems', '{}'), (42, 'At the tea house', '{cafe}'), (43, 'Old books', '{}'), (43, 'Mill at night', '{cafe}'), (44, 'Figs in season', '{cafe}'), (44, 'An olive branch', '{}'),
  (45, '7 poems', '{}'), (45, 'Sages and saints', '{cafe}'), (46, 'Songs of 1969', '{}'), (46, 'Meet at Cafe 1969', '{cafe}'), (47, 'Rooms with a view', '{}'), (47, 'Copse End Rooms again', '{cafe}'),
  (48, 'Tansy hour', '{cafe}'), (48, 'Thyme after thyme', '{cafe}'), (48, 'To the marrow', '{cafe}'), (48, 'Coffee at the bar', '{}'), (49, 'Books at Qi', '{cafe}'), (49, 'Quiet hour', '{}'), (50, 'Zoe reads', '{cafe}'), (50, 'Kitchen stories', '{}')) w(c, said, got);
select is((select string_agg(w.said || ', ' || c.name, '; ')
  from public.cafes c cross join (values ('December read'), ('Tea and board games'), ('The big book swap'), ('Sunday morning run'), ('Coffee in the garden')) w(said)
 where private.names_place(w.said, c.id) <> '{}'), 'Coffee in the garden, The Garden', 'an ordinary title names no café, but where the whole name stands in it');
delete from public.cafes where id between pg_temp.id('c', 40) and pg_temp.id('c', 50);

-- The title, at a café with a card and at one without --------------------------------------------------------------------------------
select pg_temp.event(4, 2, 4, 'Juniper by candle', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(5, 2, 1, 'Lantern by candle', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(6, 2, 2, 'Sorrel by candle', now() + interval '3 days', now() + interval '3 days 2 hours');
select is(pg_temp.reads(n, e), 'An event by Juniper Readers', 'the community''s name stands in for it, at every café: ' || n || ' ' || e) from generate_series(0, 1) n, generate_series(4, 6) e;
select is(pg_temp.reads(2, 6), 'Sorrel by candle', 'verified: as it was written');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(n), 'pending' from generate_series(5, 6) e, unnest(array[1, 2]) n;
select pg_temp.fresh();
update public.event_rsvps set status = 'going' where event_id in (pg_temp.id('e', 5), pg_temp.id('e', 6));
select ok(pg_temp.told(2, 'answer') ~ 'You are going to Lantern by candle' and pg_temp.told(2, 'answer') ~ 'You are going to Sorrel by candle', 'their list has it as it was written');
select ok((select count(*) from private.push_outbox) = 4 and (select bool_and(o.title = 'You are going to an event by Juniper Readers') from private.push_outbox o), 'a locked screen does not, whoever it is for');

-- A run has one title, and one answer ------------------------------------------------------------------------------------------------------
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 1), pg_temp.uid(13), 'co-host', 'Third');
insert into public.community_members (community_id, user_id) select pg_temp.id('a', 1), pg_temp.uid(n) from unnest(array[1, 2, 4, 5, 13]) n;
create function pg_temp.run(n integer) returns text language sql as $$
  select string_agg(coalesce(pg_temp.as_person(n, format('select public.event_page(%L) ->> ''title''', e.id)), 'none'), ', ' order by e.starts_at)
    from public.events e where e.series_id = (select x.series_id from public.events x where x.id = pg_temp.id('e', 10))
$$;
select pg_temp.fresh();
select is(pg_temp.post(4, 10, 2, 'Sorrel mornings', private.lahore_midnight(4) + interval '11 hours', 'monthly'), 'true 3 ["cafe"]', 'a run at a café without a card, and the host is warned');
select is(pg_temp.run(1), 'An event by Page Turners, An event by Page Turners, An event by Page Turners', 'not verified: the community''s name, on every date');
-- Who hears it: everybody once.
select is(pg_temp.told(2), 'Page Turners has a new event / Sorrel mornings, ' || private.when_text(private.lahore_midnight(4) + interval '11 hours') || ', in Model Town.', 'a member');
select is(pg_temp.told(13), pg_temp.told(2), 'the other host the same, once for a run: no café answers');
select is(pg_temp.told(5), 'Page Turners has a new event / An event by Page Turners, ' || private.day_text(private.lahore_midnight(4)) || ', in Model Town. Verify to see where.', 'a host who is not verified as anybody who is not');
select is(pg_temp.told(1), pg_temp.told(5), 'as that member');
select is(pg_temp.told(4), null, 'not who posted it');
select is((select count(*) from private.push_outbox o where concat(o.title, o.body) ~* 'sorrel'), 0::bigint, 'and no push names the café');
select is((select count(*) from private.push_outbox o where o.body ~ '^An event by Page Turners, '), 4::bigint, 'each has the community''s name');

select pg_temp.fresh();
select is(pg_temp.move(4, 10, 3), 'false', 'one date moves to another café, at once');
select is(pg_temp.run(1), 'An event by Page Turners, An event by Page Turners, An event by Page Turners', 'the title stays hidden on every date');
select ok(pg_temp.told(13) ~ '^Sorrel mornings has moved / It is now .* at Thimble Corner\.$', 'the other host hears where to');
select ok(pg_temp.told(5) ~ '^An event by Page Turners has moved / It is now .*, in Model Town\. Verify to see where\.$', 'the one who is not verified does not');
select is(pg_temp.told(4), null, 'and who moved it is not told');
select is((select count(*) from private.push_outbox o where concat(o.title, o.body) ~* 'sorrel|thimble'), 0::bigint, 'nor does a push say it');

-- Moving to a café with a card is a question first: its name counts from then on.
update public.events set description = 'Thimble or Lantern, we will see.' where id = pg_temp.id('e', 10);
select is(pg_temp.post(4, 14, 3, 'Lantern songs', private.lahore_midnight(5) + interval '11 hours'), 'true 1 []', 'a title with the name of another café');
select is(pg_temp.reads(1, 14), 'Lantern songs', 'stays as it is');
select pg_temp.fresh();
select is(pg_temp.move(4, 14, 1), 'true', 'that café is asked to take it over');
select is(pg_temp.reads(1, 14), 'An event by Page Turners', 'and the title is hidden while it is asked');
select is(pg_temp.told(13), null, 'the other hosts hear the café''s answer, not the question');
create function pg_temp.listed(n integer, e integer, k text) returns text language sql as $$
  select pg_temp.as_person(n, format('select x ->> %L from jsonb_array_elements(public.organiser_events(%L)) x where x ->> ''id'' = %L', k, pg_temp.id('a', 1), pg_temp.id('e', e)))
$$;
update public.events set description = 'Upstairs at Lantern.' where id = pg_temp.id('e', 14);
select is(pg_temp.listed(5, 14, 'title') || ' / ' || pg_temp.listed(5, 14, 'description'), 'An event by Page Turners / ', 'the same in the hosts'' list, for one who is not verified');
select is(pg_temp.listed(4, 14, 'title') || ' / ' || pg_temp.listed(4, 14, 'description'), 'Lantern songs / Upstairs at Lantern.', 'and all of it for one who is');
insert into public.announcements (id, community_id, author_id, text) values (pg_temp.id('8', 1), pg_temp.id('a', 1), pg_temp.uid(4), 'From spring on we are at Lantern.');
create function pg_temp.text_of(n integer, a integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select coalesce(x ->> ''text'', ''waits'') from jsonb_array_elements(public.community_announcements(%L)) x where x ->> ''id'' = %L', pg_temp.id('a', 1), pg_temp.id('8', a)))
$$;
select is(pg_temp.text_of(1, 1) || ' / ' || pg_temp.text_of(2, 1), 'waits / From spring on we are at Lantern.', 'an announcement that names it waits for the verification too');
update public.event_requests set status = 'withdrawn' where event_id = pg_temp.id('e', 14) and status = 'open';
select is(pg_temp.reads(1, 14), 'Lantern songs', 'taken back: as it was written');

-- Who hears it when a café is asked -----------------------------------------------------------------------------------------------------------
select pg_temp.fresh();
select is(pg_temp.post(4, 15, 1, 'Lantern read', private.lahore_midnight(6) + interval '11 hours'), 'false 1 ["cafe"]', 'at a café with a card');
select is(concat(pg_temp.told(13), pg_temp.told(5), pg_temp.told(2)), '', 'nobody hears of a question');
update public.event_requests set status = 'accepted', answered_by = pg_temp.id('f', 2), answered_at = now() where event_id = pg_temp.id('e', 15);
update public.events set status = 'confirmed' where id = pg_temp.id('e', 15);
select is(pg_temp.told(13), 'Lantern Coffee House accepted Lantern read / It is on your community''s page now.', 'its answer is how the hosts hear it, once');
select is(pg_temp.pushed(13), 'Lantern Coffee House accepted an event by Page Turners / It is on your community''s page now.', 'their push says which café, and not the title');
select is(pg_temp.told(5, 'cafe_answer') || ' + ' || coalesce(pg_temp.pushed(5, 'cafe_answer'), 'no push'), 'The café accepted an event by Page Turners / It is on your community''s page now. + no push', 'a host who is not verified reads it in the list only');
select is((select distinct x.kind || ' ' || x.target::text from public.notifications x where x.source_key like 'cafe_answer:%'), 'organiser ' || jsonb_build_object('screen', 'organiser', 'communityId', pg_temp.id('a', 1))::text, 'it is for hosts, and opens their events');
select is(pg_temp.goes(13, 'accepted', w.change), w.got, 'the push with the café: ' || w.what) from (values
  ('nothing changed', 'select 1', 'sending'),
  ('they are no host any more', format('delete from public.community_roles where user_id = %L', pg_temp.uid(13)), 'dropped, taken back'),
  ('they are not verified any more', format('delete from private.verification_tries where user_id = %L', pg_temp.uid(13)), 'dropped, taken back'),
  ('the event is cancelled', format('select pg_temp.as_person(4, %L)', format('select public.cancel_event(%L, '''')::text', pg_temp.id('e', 15))), 'dropped, taken back')) w(what, change, got);
select ok(pg_temp.told(2) ~ '^Page Turners has a new event / Lantern read, ' and pg_temp.pushed(2) ~ '^Page Turners has a new event / An event by Page Turners, ', 'a member: the title on the list, not on a locked screen');
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by)
select e.id, 'change', e.cafe_id, e.starts_at, e.ends_at, pg_temp.uid(4), now() - interval '1 minute' from public.events e where e.id = pg_temp.id('e', 15);
select pg_temp.fresh();
update public.event_requests set status = 'lapsed' where event_id = pg_temp.id('e', 15) and status = 'open';
select is(pg_temp.pushed(13), 'The request for an event by Page Turners has lapsed / Lantern Coffee House did not answer in time.', 'the push of one that ran out');
select is(pg_temp.told(5) || ' + ' || coalesce(pg_temp.pushed(5), 'no push'), 'The request for an event by Page Turners has lapsed / The café did not answer in time. Try another time or another café. + no push', 'in the list only for who is not verified');

-- A form sent twice, and an id that is not this community's --------------------------------------------------------------------------------------
select pg_temp.event(20, 1, 2, 'Her stories', now() + interval '3 days', now() + interval '3 days 2 hours', 'women');
select is(pg_temp.post(12, w.e, 3, '', private.lahore_midnight(6) + interval '11 hours', a => 3), '22023 no_title', 'the first thing that is wrong with the form, whatever the id: ' || w.e) from (values (20), (4), (999)) w(e);
select is(pg_temp.post(4, 14, 1, '', now(), 'none'), 'true 1 []', 'its own id again: the first answer');

-- Times in an announcement about an event ----------------------------------------------------------------------------------------------------------
select is(private.says_time(w.said), w.got, case when w.got then 'a time: ' else 'none: ' end || w.said) from (values
  ('Doors 7', true), ('7-9 this evening', true), ('7 – 9', true), ('7 to 9', true), ('after 7', true), ('Before 8 please', true), ('Starts 7 sharp', true), ('7 baje', true), ('7ish', true), ('See you @7', true),
  ('seven thirty', true), ('1900 hrs', true), ('19h', true), (U&'\0634\0627\0645 7 \0628\062C\06D2', true), ('Doors open at 7', true), ('7 pm', true), ('Until midnight', true),
  ('Bring 2 books', false), ('It lasts 2 hours', false), ('Read chapter 19 before', false), ('We are 7 already', false), ('Look at page 12', false), ('One more thing: a mug', false), ('Two seats left', false), ('Room 12 upstairs', false), ('We read chapters 7 to 9', false), ('Pages 12-14 this week', false), ('Chapters 7 to 9, from 7 to 9', true)) w(said, got);

-- Who wrote a text reads it back ----------------------------------------------------------------------------------------------------------------------
insert into public.announcements (id, community_id, author_id, text) values (pg_temp.id('8', 2), pg_temp.id('a', 1), pg_temp.uid(5), 'Is it Sorrel, or Old Mill?');
select is(pg_temp.text_of(5, 2) || ' / ' || pg_temp.text_of(1, 2), 'Is it Sorrel, or Old Mill? / waits', 'its author as it is, somebody else who is not verified not');
select is(pg_temp.text_of(5, 1), 'waits', 'what another host wrote waits for them too');

-- Soon: only for who may know the time --------------------------------------------------------------------------------------------------------------------
select pg_temp.event(21, 3, 1, 'Lantern laps', now() + interval '2 hours', now() + interval '4 hours');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', 21), pg_temp.uid(n), 'going' from unnest(array[1, 2]) n;
update public.event_rsvps set updated_at = now() - interval '1 day' where event_id = pg_temp.id('e', 21);
select pg_temp.fresh();
select private.tell_events_soon();
select ok(pg_temp.told(2) ~ '^Alley Cats at Lantern Coffee House, .* / You have a place at Lantern laps\.$', 'somebody who is verified');
select ok(pg_temp.pushed(2, 'event_soon') ~ '^Alley Cats at Lantern Coffee House, [0-9:]+ [ap]m / You have a place at an event by Alley Cats\.$', 'their push says where to go, and not the title');
select is(pg_temp.goes(2, 'Alley Cats at', w.change), w.got, 'that push: ' || w.what) from (values
  ('nothing changed', 'select 1', 'sending'),
  ('they gave the place back', format('update public.event_rsvps set status = ''cancelled'' where event_id = %L and user_id = %L', pg_temp.id('e', 21), pg_temp.uid(2)), 'dropped, taken back'),
  ('they are not verified any more', format('delete from private.verification_tries where user_id = %L', pg_temp.uid(2)), 'dropped, taken back'),
  ('the event is cancelled', format('select pg_temp.as_person(12, %L)', format('select public.cancel_event(%L, '''')::text', pg_temp.id('e', 21))), 'dropped, taken back')) w(what, change, got);
select is(pg_temp.told(1), null, 'and nobody who is not');

-- A guest who paid becomes a host ------------------------------------------------------------------------------------------------------------------------------
insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.uid(4), true, 'Example');
select pg_temp.event(n, 1, 2, 'Evening ' || n, now() + interval '26 hours', now() + interval '28 hours') from generate_series(22, 24) n;
select is(pg_temp.as_person(4, format('select public.set_event_price(%L, 1500, ''until_48h'', '''', ''jazzcash'', ''Example'', ''0300 1234567'') ->> ''events''', pg_temp.id('e', e))), '1', 'a price, and no refund this late') from generate_series(22, 24) e;
select is(pg_temp.as_person(14, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', e))), 'held', 'a place to pay for') from generate_series(22, 24) e;
update private.payments p set state = 'received', place = 'going', until = null, proof_at = now() where p.user_id = pg_temp.uid(14) and p.event_id = pg_temp.id('e', 22);
update public.event_rsvps r set status = 'going' where r.user_id = pg_temp.uid(14) and r.event_id = pg_temp.id('e', 22);
update private.payments p set state = 'sent', until = null, proof_at = now() where p.user_id = pg_temp.uid(14) and p.event_id = pg_temp.id('e', 23);
select pg_temp.fresh();
delete from public.community_roles where user_id = pg_temp.uid(13);
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 1), pg_temp.uid(14), 'co-host', 'Fourteen');
select is((select string_agg(concat_ws(' ', p.state, p.place, p.ended, p.refund, p.refund_why), ', ' order by p.event_id) from private.payments p where p.user_id = pg_temp.uid(14)),
  'received gone cancelled owed no_place, sent gone cancelled owed no_place, released gone cancelled', 'what they paid is owed back whatever the rule says, and what they had not paid is let go');
select is(pg_temp.told(14), (select string_agg(x, ' + ' order by o) from (values
    (1, 'You are owed a refund for Evening 22 / You run this event now, so you take no place at it. Whoever took the payment has to refund you outside the app. Tell us if they do not.'),
    (2, 'You are owed a refund for Evening 23 / You run this event now, so you take no place at it. Whoever took the payment has to refund you outside the app. Tell us if they do not.'),
    (3, 'You run Evening 24 now / You take no place at it, so do not pay for one.')) t(o, x)), 'they are told, once for each');
select is(pg_temp.told(4), (select string_agg('Somebody is owed a refund for Evening ' || n || ' / They run the event with you now and take no place at it. Refund them outside the app, then mark it on your list.', ' + ' order by n) from generate_series(22, 23) n), 'and so are the other hosts');
select is(pg_temp.as_person(4, format('select concat_ws('' '', x -> ''counts'' ->> ''refunds_owed'', x -> ''payments'' -> 0 -> ''refund'' ->> ''state'') from public.event_payments(%L) x', pg_temp.id('e', 22))), '1 owed', 'who read it on the event''s list');
select is(pg_temp.as_person(14, format('select x -> ''refund'' ->> ''state'' from jsonb_array_elements(public.my_payments()) x where x ->> ''event_id'' = %L', pg_temp.id('e', 22))), 'owed', 'and the person in their payments');
select ok(not exists (select 1 from private.push_outbox o where concat(o.title, o.body) ~* 'refund|pay |evening'), 'a locked screen says nothing of it');

-- The team cancels --------------------------------------------------------------------------------------------------------------------------------------------------
select pg_temp.event(25, 3, 2, 'Sorrel laps', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(26, 3, 3, 'Slow laps', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(27, 2, 5, 'Last read', now() + interval '3 days', now() + interval '3 days 2 hours');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(n), 'going' from generate_series(25, 27) e, unnest(array[1, 2]) n;
select pg_temp.fresh();
select pg_temp.as_person(9, format('select public.team_cancel_event(%L, ''The owner of Sorrel objects.'')::text', pg_temp.id('e', 25)));
select is(pg_temp.told(2), 'Sorrel laps is cancelled / Commotion cancelled this event.', 'a guest reads who did it');
select is(pg_temp.told(1), 'An event by Alley Cats is cancelled / Commotion cancelled this event.', 'one who is not verified too');
select is(pg_temp.pushed(2) || ' + ' || pg_temp.pushed(1), 'An event by Alley Cats is cancelled / Commotion cancelled this event. + An event by Alley Cats is cancelled / Commotion cancelled this event.', 'and both pushes');
select is(pg_temp.told(12), 'Sorrel laps is cancelled / The Commotion team cancelled this event: The owner of Sorrel objects.', 'the host reads why');
select is(pg_temp.pushed(12), 'An event by Alley Cats is cancelled / The Commotion team cancelled this event. Open the app to read why.', 'and not on a locked screen');
select is(pg_temp.as_person(2, format('select x -> ''cancelled'' ->> ''by'' from public.event_page(%L) x', pg_temp.id('e', 25))), 'Commotion', 'the page says so');
select pg_temp.fresh();
select pg_temp.as_person(12, format('select public.cancel_event(%L, '''')::text', pg_temp.id('e', 26)));
select is(pg_temp.told(2) || ' + ' || pg_temp.pushed(2), 'Slow laps is cancelled / The organisers cancelled this event. + Slow laps is cancelled / The organisers cancelled this event.', 'a host cancels: the organisers did');
select pg_temp.as_person(9, format('select public.team_hide_community(%L)::text', pg_temp.id('a', 2)));
select ok(pg_temp.told(2) ~ 'Last read is cancelled / Commotion cancelled this event\.', 'a community that the team hides: Commotion did');

-- What a locked screen says of a walk-in, a request, a picture and a community ------------------------------------------------------
select pg_temp.fresh();
select pg_temp.event(30, 3, 2, 'Sorrel stroll', now() + interval '3 days', now() + interval '3 days 2 hours');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 30), pg_temp.uid(15), 'pending');
select private.tell_walk_in(e, pg_temp.uid(16)) from public.events e where e.id = pg_temp.id('e', 30);
select is(pg_temp.told(12), 'Someone wants to join Sorrel stroll / They are waiting for your answer. + Person16 is walking in / Sorrel stroll.', 'the list has the title and the name');
select is(pg_temp.pushed(12), 'Someone wants to join your event / They are waiting for your answer. + Someone is walking in / An event by Alley Cats.', 'the pushes neither');
insert into private.community_requests (user_id, name, kind, about, link, people, often)
values (pg_temp.uid(15), 'Example Knitters', 'Games', 'Example', 'example.com/knitters', 'Ten', 'Weekly');
update private.community_requests set status = 'declined', reason = 'Too close to another one.', answered_at = now() where user_id = pg_temp.uid(15);
select is(pg_temp.told(15, 'community_request') || ' + ' || pg_temp.pushed(15, 'community_request'), 'Example Knitters was not approved / Too close to another one. + An answer about Example Knitters / Open the app to read the answer.', 'a community that was not approved');
select private.tell(pg_temp.uid(12), 'community', 'The Commotion team removed a photo from Alley Cats', 'Not your own.', '{"screen": "community"}', 'community_picture:x');
select is(pg_temp.pushed(12, 'community_picture'), 'A message from the Commotion team / Open the app to see why.', 'a picture that the team removed');
insert into public.community_members (community_id, user_id) values (pg_temp.id('a', 3), pg_temp.uid(2)) on conflict do nothing;
insert into public.announcements (community_id, author_id, event_id, text) values (pg_temp.id('a', 3), pg_temp.uid(12), pg_temp.id('e', 30), 'Bring a lamp.');
select is((select distinct x.target from public.notifications x where x.source_key like 'announcement:%'), jsonb_build_object('screen', 'community', 'communityId', pg_temp.id('a', 3)), 'an announcement about an event opens the community''s page, where it is');

-- A host who is not verified any more -----------------------------------------------------------------------------------------------------------------------------------
select pg_temp.fresh();
select pg_temp.event(28, 3, 2, 'Sorrel sprint', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.event(29, 3, 2, 'Slow sprint', now() + interval '3 days', now() + interval '3 days 2 hours');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 28), pg_temp.uid(15), 'pending'), (pg_temp.id('e', 29), pg_temp.uid(15), 'pending');
select private.tell_walk_in(e, pg_temp.uid(16)) from public.events e where e.id in (pg_temp.id('e', 28), pg_temp.id('e', 29));
select pg_temp.as_person(9, format('select public.team_cancel_event(%L, ''The owner of Sorrel objects.'')::text', pg_temp.id('e', 28)));
select is((select count(*) from public.notifications n where n.user_id = pg_temp.uid(12) and concat(n.title, n.body) ~ 'Sorrel'), 3::bigint, 'what they were told as a host names the café');
select pg_temp.as_person(9, format('select public.take_back_verification(%L, ''Example'')::text', pg_temp.uid(12)));
select is((select string_agg(n.title || ' / ' || n.body, ' + ' order by n.id) from public.notifications n where n.user_id = pg_temp.uid(12) and split_part(n.source_key, ':', 1) <> 'verification'),
  'Someone wants to join Slow sprint / They are waiting for your answer. + Person16 is walking in / Slow sprint.', 'only what does not stays');

select * from finish();
rollback;
