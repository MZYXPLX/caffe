-- Who reads what of an event at a café with a card and at one without: whole answers, not single fields
-- (docs/contracts/events-access.md, "Who reads what"). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc
create function pg_temp.page(n integer, e integer) returns jsonb language plpgsql as $$
declare v text := pg_temp.as_person(n, format('select public.event_page(%L)::text', pg_temp.id('e', e)));
begin
  return case when v is null then 'null' when v ~ '^[\[{]' then v::jsonb else to_jsonb(v) end;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1 at a café without a card and without a brand, 2 at a café with one, 3 and 4 the same for women, 5 for women at the café
-- that lost its card. All on one evening, tomorrow. 6 was at the café without a card a month ago.
create function pg_temp.at(h integer) returns timestamptz language sql stable as $$ select private.lahore_midnight(1) + h * interval '1 hour' $$;
select pg_temp.event(1, 1, 2, 'Evening 1', pg_temp.at(19), pg_temp.at(21));
select pg_temp.event(2, 1, 1, 'Evening 2', pg_temp.at(18), pg_temp.at(20));
select pg_temp.event(3, 1, 2, 'Evening 3', pg_temp.at(17), pg_temp.at(19), 'women');
select pg_temp.event(4, 1, 1, 'Evening 4', pg_temp.at(16), pg_temp.at(18), 'women');
select pg_temp.event(5, 1, 6, 'Evening 5', pg_temp.at(15), pg_temp.at(17), 'women');
select pg_temp.event(6, 1, 2, 'Evening 6', now() - interval '30 days', now() - interval '30 days' + interval '2 hours');

-- The page, whole ------------------------------------------------------------------------------------------------
create function pg_temp.locked(e integer, area text) returns jsonb language sql as $$
  select jsonb_build_object('id', pg_temp.id('e', e), 'title', 'Evening ' || e, 'verify', true, 'status', 'confirmed', 'day', private.lahore_date(now()) + 1, 'area', area,
    'community', jsonb_build_object('id', pg_temp.id('a', 1), 'name', 'Page Turners', 'kind', 'Book circle', 'mark', null), 'mine', '{"status": "none"}'::jsonb, 'button', '{"kind": "verify"}'::jsonb)
$$;
select is(pg_temp.page(w.n, 1), pg_temp.locked(1, 'Model Town'), 'at a café without a card: ' || w.who)
  from (values (0, 'signed out'), (1, 'not verified'), (5, 'a host who is not verified'), (6, 'staff of another café, not verified'), (10, 'who worked at a café that lost its card')) w(n, who);
select is(pg_temp.page(w.n, 2), pg_temp.locked(2, 'Lahore'), 'at a café with one, where there are only two: ' || w.who) from (values (0, 'signed out'), (1, 'not verified'), (5, 'a host who is not verified')) w(n, who);
select is(pg_temp.page(2, 1), pg_temp.locked(1, 'Model Town') || jsonb_build_object('verify', false, 'button', '{"kind": "going", "places_left": 10}'::jsonb,
    'starts_at', pg_temp.at(19), 'ends_at', pg_temp.at(21), 'going', 0, 'capacity', 10, 'places_left', 10, 'audience', 'open', 'approval', false, 'perk', 'none',
    'walk_ins', false, 'walk_in_open', false, 'ticket', false, 'in', false, 'price', null, 'payment', null, 'description', 'Bring a mug.', 'organiser', false, 'staff', false, 'there', null,
    'attended', null, 'next', null, 'cancelled', null, 'shown', '[]'::jsonb, 'show_name', '{"show": false, "asked": false}'::jsonb,
    'organisers', '[{"name": "Omer H", "role": "organiser"}, {"name": "Sara K", "role": "co-host"}]'::jsonb,
    'cafe', jsonb_build_object('id', pg_temp.id('c', 2), 'brand_id', null, 'name', 'Sorrel & Rye', 'short_name', 'Sorrel & Rye', 'area', 'Model Town', 'city', 'Lahore',
      'building', 'cornerShop', 'paint', 'brick', 'has_card', false, 'address', '9 Rowan Lane, Model Town', 'lat', 31.51, 'lon', 74.36, 'punches', null)), 'verified: all of it, and that the café has no card');
select is(pg_temp.page(n, 1), pg_temp.page(2, 1), 'the same for everybody who is verified: ' || who) from (values (3, 'a woman'), (7, 'somebody the host blocked'), (8, 'who owns another café'), (12, 'who hosts another community')) w(n, who);
select is(pg_temp.page(4, 1), pg_temp.page(2, 1) || '{"organiser": true, "button": null, "attended": 0}', 'the host: that they run it, no button, and how many came so far');
select is(pg_temp.page(2, 2) #>> '{cafe,has_card}', 'true', 'a café with a card says so');
select is(pg_temp.page(6, 2), pg_temp.page(2, 2) || '{"staff": true, "button": {"kind": "verify"}}', 'its staff read it before they are verified, and take a place after');
select is(pg_temp.page(8, 2), pg_temp.page(2, 2) || '{"staff": true}', 'and its owner, who is verified');

-- For women ----------------------------------------------------------------------------------------------------------
select is(pg_temp.page(w.n, x.e) is distinct from 'null', w.n = any (x.reads), 'for women, event ' || x.e || ': person ' || w.n)
  from generate_series(0, 12) w(n) cross join (values (3, array[3, 4, 5]), (4, array[3, 4, 5, 6, 8]), (5, array[3, 4, 5])) x(e, reads) where w.n <> 9;
select is(pg_temp.page(5, 3), pg_temp.locked(3, 'Model Town'), 'a host who is not verified reads it as any other');
-- No answer to a link is told apart from one that leads nowhere, whatever is tapped.
create temporary table taps as select * from (values ('its page', 'select public.event_page(%L)::text'), ('its button', 'select public.event_button(%L)::text'), ('going', 'select public.rsvp_going(%L)::text'),
  ('walking in', 'select public.walk_in(%L)::text'), ('giving back', 'select public.rsvp_cancel(%L)::text'), ('who goes', 'select count(*)::text from public.event_shown_going(%L)'), ('a report', 'select public.report_event(%L, ''Something else'', ''A note'')::text')) x(what, q);
grant select on taps to anon, authenticated;
select is(pg_temp.as_person(w.n, format(t.q, pg_temp.id('e', x.e))), pg_temp.as_person(w.n, format(t.q, pg_temp.id('e', 999))), t.what || ' of ' || x.e || ', as if there were none: ' || w.who)
  from (values (1, 'not verified'), (2, 'a verified man'), (7, 'a man the host blocked'), (10, 'who worked at the café')) w(n, who) cross join taps t cross join (values (3), (5)) x(e) order by w.n, x.e, t.what;
-- And nothing else has a trace of it: every answer is what it is with those events gone.
create temporary table reads as select * from (values ('the tab', 'select public.community_events()::text'), ('the community', 'select public.community_events(pg_temp.id(''a'', 1))::text'),
  ('more of it', 'select public.community_more(pg_temp.id(''a'', 1))::text'), ('where they meet', 'select public.communities_meet_at()::text'), ('my events', 'select public.my_events()::text'), ('home', 'select public.my_home()::text'),
  ('the map', 'select jsonb_agg(to_jsonb(c) order by c.id)::text from public.explore_cafes() c'), ('the café', 'select public.cafe_page(pg_temp.id(''c'', 2))::text'), ('the café that lost its card', 'select public.cafe_page(pg_temp.id(''c'', 6))::text'),
  ('search', 'select public.search_cafes(''Sorrel'')::text'), ('the list over the map', 'select public.hangouts_near()::text'), ('my data', 'select (public.my_data() - ''made_at'')::text')) x(what, q);
grant select on reads to anon, authenticated;
create temporary table heard (at text, n integer, what text, v text);
insert into heard select 'with', w.n, r.what, pg_temp.as_person(w.n, r.q) from unnest(array[0, 1, 2, 3, 7, 10]) w(n) cross join reads r;
create temporary table away as select e.* from public.events e where e.audience = 'women';
delete from public.events where audience = 'women';
insert into heard select 'without', w.n, r.what, pg_temp.as_person(w.n, r.q) from unnest(array[0, 1, 2, 3, 7, 10]) w(n) cross join reads r;
select is((select string_agg(a.n || ' ' || a.what, ', ' order by a.n, a.what) from heard a join heard b using (n, what) where a.at = 'with' and b.at = 'without' and a.v is distinct from b.v and a.n <> 3), null, 'no answer changes with an event for women, for anybody else');
select is((select string_agg(a.what, ', ' order by a.what) from heard a join heard b using (n, what) where a.at = 'with' and b.at = 'without' and a.v is distinct from b.v and a.n = 3),
  'more of it, search, the café, the café that lost its card, the community, the map, the tab', 'and these do for a verified woman');
insert into public.events select * from away;

-- An event at a café without a card, wherever events are ------------------------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', 1), pg_temp.uid(n), 'going' from unnest(array[1, 2]) n;
delete from public.events where id in (pg_temp.id('e', 2), pg_temp.id('e', 4), pg_temp.id('e', 3), pg_temp.id('e', 5));
delete from heard;
insert into heard select 'now', w.n, r.what, pg_temp.as_person(w.n, r.q) from unnest(array[1, 2]) w(n) cross join reads r;
select is((select string_agg(h.what, ', ' order by h.what) from heard h where h.n = 2 and h.v ~ ((pg_temp.id('e', 1))::text || '|Evening 1\M')), 'home, my data, my events, search, the café, the community, the map, the tab', 'verified: it is in all of these');
select is((select string_agg(h.what, ', ' order by h.what) from heard h where h.n = 1 and h.v ~ ((pg_temp.id('e', 1))::text || '|Evening 1\M')), 'home, my data, my events, the community, the list over the map, the tab', 'not verified: in these, and not on the map or at a café');
select is((select string_agg(h.what, ', ' order by h.what) from heard h where h.n = 1 and h.what not in ('the map', 'the café', 'the café that lost its card', 'search') and h.v ~* 'sorrel|rowan|74\.36'), null, 'and nowhere with the café');
select ok((select h.v ~ 'Evening 6' and h.v ~ 'Sorrel' from heard h where h.n = 2 and h.what = 'more of it'), 'what was: at the café without a card too');
select ok((select h.v ~ 'Sorrel' from heard h where h.n = 2 and h.what = 'where they meet'), 'and it counts for where a community meets');
delete from public.notifications;
update public.events set starts_at = now() + interval '2 hours', ends_at = now() + interval '4 hours' where id = pg_temp.id('e', 1);
delete from public.notifications;
update public.event_rsvps set updated_at = now() - interval '1 day';
select private.tell_events_soon();
select ok((select n.title || n.body ~ 'Sorrel' from public.notifications n where n.user_id = pg_temp.uid(2)), 'and the reminder comes, with the café');

-- A café loses its card, and gets one ----------------------------------------------------------------------------------------
update public.cafes set has_card = true where id = pg_temp.id('c', 6);
insert into public.events select * from away where id in (pg_temp.id('e', 5), pg_temp.id('e', 4));
select is(pg_temp.page(10, 5) ->> 'staff', 'true', 'a café that has its card again: its staff see the event for women');
select is(pg_temp.page(6, 4) ->> 'staff', 'true', 'staff of a café with a card');
update public.cafes set has_card = false where id = pg_temp.id('c', 1);
select is(pg_temp.page(6, 4), 'null', 'it loses the card: they do not');
select is(pg_temp.page(3, 4) #>> '{cafe,has_card}', 'false', 'and the event stays, at a café without a card');

select * from finish();
rollback;
