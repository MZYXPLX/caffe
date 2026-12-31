-- Events at cafés with a card and without one, and everybody who can look at them, for tests 255, 256, 258 and 259. Names are
-- invented.
-- A database made with supabase/seed.sql, as on GitHub, has events and cafés of its own: out of the way, so that every count
-- and every neighbourhood here is of what follows.
delete from public.events;
update public.cafes set status = 'paused' where status = 'live';
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('05500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '5500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- One value as person n; 0 is signed out. A refusal is its code and its word.
create function pg_temp.as_person(n integer, q text) returns text language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims', case when n = 0 then '{"role": "anon"}' else json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n = 0 then 'anon' else 'authenticated' end, true);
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
-- A moment of today in Lahore, at whatever hour this runs: behind us, and still to come. 0 to 1.
create function pg_temp.past(f numeric) returns timestamptz language sql stable as $$
  select private.lahore_midnight() + (now() - private.lahore_midnight()) * f::double precision
$$;
create function pg_temp.later(f numeric) returns timestamptz language sql stable as $$
  select now() + (private.lahore_midnight(1) - now()) * f::double precision
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- People: 1 not verified, 2 a verified man, 3 a verified woman, 4 the host (a verified man), 5 the co-host, not verified,
-- 6 works at the café with a card, not verified, 7 a verified man the host blocked, 8 owns the café with a card, 9 the team,
-- 10 worked at the café that lost its card, not verified, 11 and 12 host other communities, 13 to 20 more verified men,
-- 21 to 24 more women.
insert into auth.users (id, phone) select pg_temp.uid(n), '923005500' || lpad(n::text, 3, '0') from generate_series(1, 24) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '05500000-%';
select pg_temp.verify(n, false) from unnest(array[2, 4, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) n;
select pg_temp.verify(n, true) from unnest(array[3, 21, 22, 23, 24]) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(4), pg_temp.uid(7));

insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink'), (pg_temp.id('b', 2), 'Old Mill', 8, '8 punches = 1 free drink');
-- 1 has a card. 2, 3, 4 and 5 have none and no brand; 4 is alone in its neighbourhood. 6 had one.
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status)
select card, pg_temp.id('c', n), b, name, short, extensions.st_point(74.34 + n * 0.01, 31.51, 4326)::extensions.geography, area, address, 'live'
  from (values (true, 1, pg_temp.id('b', 1), 'Lantern Coffee House', 'Lantern', 'Gulberg III', '12-B, Copperfield Road, Gulberg III'),
               (false, 2, null, 'Sorrel & Rye', null, 'Model Town', '9 Rowan Lane, Model Town'),
               (false, 3, null, 'Thimble Corner', null, 'Model Town', '2 Alder Lane, Model Town'),
               (false, 4, null, 'Juniper Room', 'Juniper', 'Copse End', '7 Larch Walk, Copse End'),
               (false, 5, null, 'Bramble Rooms', null, 'Gulberg III', '4 Willow Lane, Gulberg III'),
               (true, 6, pg_temp.id('b', 2), 'Old Mill', null, 'Model Town', '1 Aspen Road, Model Town')) x(card, n, b, name, short, area, address);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Hina', 'barista', pg_temp.uid(6)), (pg_temp.id('f', 2), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(8)),
  (pg_temp.id('f', 3), pg_temp.id('c', 6), 'Bilal', 'barista', pg_temp.uid(10));
update public.cafes set has_card = false where id = pg_temp.id('c', 6);

insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-055', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Juniper Readers', 'juniper-readers-055', 'Book circle', 'Books', 'Copse End', 'Every Friday'),
  (pg_temp.id('a', 3), 'Alley Cats', 'alley-cats-055', 'Run crew', 'Running', 'Model Town', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Omer H'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Sara K'),
  (pg_temp.id('a', 2), pg_temp.uid(11), 'organiser', 'Bilal R'), (pg_temp.id('a', 3), pg_temp.uid(12), 'organiser', 'Zain M');
-- An event of community a at café c, confirmed.
create function pg_temp.event(n integer, a integer, c integer, title text, starts timestamptz, ends timestamptz, au text default 'open',
  p_capacity integer default 10, p_walk_ins boolean default false, p_approval boolean default false, p_status text default 'confirmed') returns void language sql as $$
  insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, audience, walk_ins, approval)
  values (pg_temp.id('e', n), pg_temp.id('a', a), pg_temp.id('c', c), title, 'Bring a mug.', starts, ends, p_capacity, p_status::public.event_status, au, p_walk_ins, p_approval)
$$;
