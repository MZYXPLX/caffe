-- What a push says about real happenings: never where an event is, never what somebody wrote. The
-- list in the app keeps the whole of it. Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '920000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('00', n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  execute q into r;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create temp table seen (words text);
-- The newest push of person n: "title | body".
create function pg_temp.push(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select o.title || ' | ' || o.body into r from private.push_outbox o
   where o.user_id = pg_temp.id('00', n) order by o.id desc limit 1;
  insert into seen select o.title || ' | ' || o.body from private.push_outbox o where o.user_id = pg_temp.id('00', n);
  delete from private.push_outbox o where o.user_id = pg_temp.id('00', n);
  return coalesce(r, 'nothing');
end $$;

-- 1 owns both cafés, 2 organises, 3 is a member who goes, 4 asks to join.
insert into auth.users (id, phone) select pg_temp.id('00', n), '9230092000' || lpad(n::text, 2, '0') from generate_series(1, 5) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.id('d1', n), pg_temp.id('00', n), 'ios', 'ExponentPushToken[w' || n || ']' from generate_series(1, 5) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Quiet Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Quiet Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Quiet Area', 'Lahore', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id)
select pg_temp.id('f1', n), pg_temp.id('c1', n), 'Boss', 'owner', pg_temp.id('00', 1) from generate_series(1, 2) n;
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a1', 1), 'Quiet Readers', 'quiet-readers-92', 'Book circle', 'Books', 'Quiet Area', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.id('00', 2), 'organiser', 'Organiser');
insert into public.community_members (community_id, user_id) values (pg_temp.id('a1', 1), pg_temp.id('00', 3));
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval)
select pg_temp.id('e1', n), pg_temp.id('a1', 1), pg_temp.id('c1', 1), title, now() + s, now() + s + interval '2 hours', 10, 'confirmed', who, who = 'women'
  from (values (1, 'Small table', interval '5 days', 'open'), (2, 'Ladies only', interval '6 days', 'women'),
               (3, 'Tonight''s chapter', interval '2 hours', 'open')) t(n, title, s, who);
delete from private.push_outbox;

-- A proposal, declined and accepted -----------------------------------------------------------
create temp table asked as
select n, pg_temp.act(2, format('select public.propose_event(%L, %L, %L, %L, %L, 10)', pg_temp.id('a1', 1), pg_temp.id('c1', 1),
         'October read ' || n, t.at, t.at + interval '2 hours'))::jsonb -> 'event_ids' ->> 0 as id, t.at
  from (select date_trunc('hour', now()) + interval '8 days' as at) t, generate_series(1, 2) n;
select alike(pg_temp.push(1), 'An event request is waiting | Quiet Readers: October read %', 'the owner');
select pg_temp.act(1, format('select public.owner_answer_event(%L, false, %L)', id, 'The kitchen is being painted.')) from asked where n = 1;
select is(pg_temp.push(2), 'Quiet Café 1 declined October read 1 | Open the app to see why.', 'declined, with the café and without its reason');
select pg_temp.act(1, format('select public.owner_answer_event(%L, true)', id)) from asked where n = 2;
select is(pg_temp.push(2), 'Quiet Café 1 accepted October read 2 | It is on your community''s page now.', 'accepted');
select is(pg_temp.push(3), (select 'Quiet Readers has a new event | October read 2, ' || private.when_text(at) || '.' from asked where n = 2), 'a new event, and not where');
select is((select x.body from public.notifications x where x.user_id = pg_temp.id('00', 3)),
  (select 'October read 2, ' || private.when_text(at) || ', in Quiet Area.' from asked where n = 2), 'the list has the neighbourhood');

-- Joining, moving, cancelling -------------------------------------------------------------------
select pg_temp.act(4, format('select public.rsvp_going(%L)', pg_temp.id('e1', 2)));
select is(pg_temp.push(2), 'Someone wants to join your event | They are waiting for your answer.', 'the organiser');
select pg_temp.act(2, format('select public.answer_join_request(%L, %L, ''approve'')', pg_temp.id('e1', 2), pg_temp.id('00', 4)));
select is(pg_temp.push(4), (select 'You are going to Ladies only | ' || private.when_text(e.starts_at) || '.' from public.events e where e.id = pg_temp.id('e1', 2)),
  'a place, and when');
select alike((select x.body from public.notifications x where x.user_id = pg_temp.id('00', 4)), '%at Quiet Café 1.', 'the list says where');

select pg_temp.act(3, format('select public.rsvp_going(%L)', pg_temp.id('e1', 1)));
update public.events set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = pg_temp.id('e1', 1);
select is(pg_temp.push(3), (select 'Small table has moved | It is now ' || private.when_text(e.starts_at) || '. You keep your place.' from public.events e where e.id = pg_temp.id('e1', 1)), 'a new time');
update public.events set cafe_id = pg_temp.id('c1', 2) where id = pg_temp.id('e1', 1);
select alike(pg_temp.push(3), 'Small table has moved | %. The café has changed. You keep your place.', 'another café, without its name');
select pg_temp.act(2, format('select public.cancel_event(%L, %L)', pg_temp.id('e1', 1), 'The pipes burst at Quiet Café 2.'));
select is(pg_temp.push(3), 'Small table is cancelled | The organisers cancelled this event.', 'cancelled, without what the organiser wrote');

insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e1', 3), pg_temp.id('00', 5), 'going');
alter table public.event_rsvps disable trigger user;
update public.event_rsvps set created_at = now() - interval '2 days', updated_at = now() - interval '2 days' where event_id = pg_temp.id('e1', 3);
alter table public.event_rsvps enable trigger user;
select private.tell_events_soon();
select is(pg_temp.push(5), (select 'Quiet Readers at Quiet Café 1, ' || split_part(private.when_text(e.starts_at), ', ', 2) || ' | You have a place at Tonight''s chapter.'
  from public.events e where e.id = pg_temp.id('e1', 3)), 'it starts soon');

select pg_temp.act(2, format('select public.post_announcement(%L, %L)', pg_temp.id('a1', 1), 'We are at the back of Quiet Café 1.'));
select is(pg_temp.push(3), 'An announcement from Quiet Readers | Open the app to read it.', 'an announcement, without its text');

-- The team's words to one person ------------------------------------------------------------------
select private.tell(pg_temp.id('00', 5), 'community', 'You cannot use hangouts, photos and messages for now', 'Rude messages.', null, 'suspended:1');
select is(pg_temp.push(5), 'A message from the Commotion team | Open the app to read it.', 'nobody beside them reads why');

select is((select count(*) from seen s where s.words ~ 'Quiet Area|painted|pipes|Rude'), 0::bigint, 'no push says in which neighbourhood, or what somebody wrote');
select is((select count(*) from seen s where s.words ~ 'Quiet Café' and s.words !~ '^(Quiet Café 1 (declined|accepted) October read [12]|Quiet Readers at Quiet Café 1, [^|]+) \| '), 0::bigint,
  'and none names a café but its answer to the hosts and the one to who is on the way');

select * from finish();
rollback;
