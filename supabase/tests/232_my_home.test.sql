-- What Home asks (20270124120000): the next event somebody goes to or hosts, its place only where they may know it, and
-- whether it is their first day. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('23200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.home(n integer) returns jsonb language plpgsql as $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  r := public.my_home();
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.short(n integer) returns text language sql as $$
  select coalesce((h #>> '{event,title}') || case when (h #> '{event,hosting}')::boolean then ', hosting' else '' end, 'none') from pg_temp.home(n) h
$$;

-- 1 and 2 are verified, 2 a woman; 3 is not verified; 4 is new; 5 runs the community.
insert into auth.users (id, phone) select pg_temp.uid(n), '9230232000' || lpad(n::text, 2, '0') from generate_series(1, 6) n;
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', n = 2, 5, now(), n = 2, now() from unnest(array[1, 2, 5]) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(200), 'Home Brand', 6, 'One free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
values (pg_temp.uid(201), pg_temp.uid(200), 'Café Hearth', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live', true);
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(400), 'Hearth Readers', 'hearth-readers-232', 'Book circle', 'Books', 'Gulberg III', 'Every week');
insert into public.community_roles (community_id, user_id, display_name) values (pg_temp.uid(400), pg_temp.uid(5), 'Person 5');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, audience, status)
select pg_temp.uid(500 + n), pg_temp.uid(400), pg_temp.uid(201), title, now() + starts, now() + ends, 20, audience, status::public.event_status
  from (values (1, 'Over', interval '-3 hours', interval '-1 second', 'open', 'confirmed'), (2, 'Asked for', interval '1 hour', interval '2 hours', 'open', 'requested'),
               (3, 'Cancelled', interval '2 hours', interval '3 hours', 'open', 'cancelled'), (4, 'For women', interval '1 day', interval '26 hours', 'women', 'confirmed'),
               (5, 'Chess night', interval '2 days', interval '50 hours', 'open', 'confirmed')) e(n, title, starts, ends, audience, status);

select is(pg_temp.home(4), '{"area": null, "event": null, "first_day": true}'::jsonb, 'somebody new');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.uid(500 + e), pg_temp.uid(n), 'going' from unnest(array[1, 2, 3]) n, unnest(array[1, 2, 3, 5]) e;
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.uid(504), pg_temp.uid(2), 'going', null), (pg_temp.uid(504), pg_temp.uid(1), 'going', null), (pg_temp.uid(505), pg_temp.uid(6), 'waitlist', now());
select is(pg_temp.short(2), 'For women', 'the next one she goes to: not one that is over, only asked for or cancelled');
select is(pg_temp.short(1), 'Chess night', 'one that somebody may not see is not there, also with a place in it');
select is(pg_temp.short(5), 'For women, hosting', 'an organiser: the next one of their community');
select is(pg_temp.short(6), 'none', 'on the waitlist is not going');
select is(pg_temp.home(1) #> '{event,place}', '{"lat": 31.51, "lon": 74.34}'::jsonb, 'where it is');
select is(pg_temp.home(1) #>> '{event,cafe,name}', 'Café Hearth', 'and at which café');
select is(pg_temp.home(3) #> '{event,place}', 'null'::jsonb, 'somebody who is not verified: no place');
-- For them an event is on until its day in Lahore is over: nothing they read says the hour (docs/contracts/events-access.md).
select is(pg_temp.short(3), case when private.lahore_date(now() - interval '3 hours') = private.lahore_date(now()) then 'Over' else 'Chess night' end,
  'only that there is one');
select ok(pg_temp.home(3)::text !~ format('Hearth"|31\.51|74\.34|%s|\d\d:\d\d', pg_temp.uid(201)), 'neither the café nor the hour');
update public.events set starts_at = now() - interval '1 hour' where id = pg_temp.uid(505);
select is(pg_temp.short(1), 'Chess night', 'until it ends');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.home(1)) k), 'area event first_day', 'three things');
select is(pg_temp.home(n) -> 'first_day', 'false'::jsonb, 'not the first day any more for person ' || n) from unnest(array[1, 3, 5]) n;

-- What nobody is shown is not on Home either, and an organiser who is not verified is told no more than others.
update public.events set withdrawn = true where id = pg_temp.uid(505);
select is(pg_temp.short(1), 'none', 'one that was taken back');
update public.events set withdrawn = false where id = pg_temp.uid(505);
update public.communities set hidden_at = now() where id = pg_temp.uid(400);
select is(pg_temp.short(n), 'none', 'a hidden community has no event, for person ' || n) from unnest(array[1, 3, 5]) n;
update public.communities set hidden_at = null where id = pg_temp.uid(400);
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.uid(400), pg_temp.uid(6), 'co-host', 'Person 6');
select is(pg_temp.home(6) #> '{event,place}', 'null'::jsonb, 'an organiser who is not verified: no place');

-- The first of anything ends the first day.
insert into public.cards (user_id, brand_id) values (pg_temp.uid(4), pg_temp.uid(200));
select is(pg_temp.home(4) -> 'first_day', 'false'::jsonb, 'a card');
delete from public.cards where user_id = pg_temp.uid(4);
select is(pg_temp.home(4) -> 'first_day', 'true'::jsonb, 'without it');
insert into private.kept_cafes (user_id, cafe_id) values (pg_temp.uid(4), pg_temp.uid(201));
select is(pg_temp.home(4) -> 'first_day', 'false'::jsonb, 'a check-in that is deleted by now');
delete from private.kept_cafes;
insert into private.friends (person_a, person_b) values (pg_temp.uid(4), pg_temp.uid(6));
select is(pg_temp.home(n) -> 'first_day', 'false'::jsonb, 'a friend, for person ' || n) from unnest(array[4, 6]) n;

select ok(not has_function_privilege('anon', 'public.my_home()', 'execute'), 'not without signing in');

select * from finish();
rollback;
