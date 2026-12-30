-- The two piles of photos on a page (20270124100000): three in each, adding, arranging, Undo, and the app installed before
-- them, which knows one list. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('23000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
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
-- Photo k of person n, by its number.
create function pg_temp.file(n integer, k integer) returns text language sql immutable as $$
  select pg_temp.uid(n) || '/' || pg_temp.uid(1000 + k) || '.jpg'
$$;
create function pg_temp.photo(n integer, k integer) returns uuid language sql as $$
  select p.id from private.page_photos p where p.path = pg_temp.file(n, k)
$$;
create function pg_temp.photos(n integer, variadic k integer[]) returns uuid[] language sql as $$
  select array_agg(pg_temp.photo(n, t.k) order by t.o) from unnest(k) with ordinality t(k, o)
$$;
-- An answer as "1 2 | 3": the numbers in the coffee pile, then those in the activities.
create function pg_temp.piles(r text) returns text language sql as $$
  select case when r like '{%' then (
    select concat_ws(' | ', coalesce(string_agg(x.k, ' ' order by x.o) filter (where x.pile = 'coffee'), '-'),
                            coalesce(string_agg(x.k, ' ' order by x.o) filter (where x.pile = 'activities'), '-'))
      from (select ltrim(right(left(p.v ->> 'path', -4), 3), '0') as k, p.v ->> 'pile' as pile, p.o
              from jsonb_array_elements(r::jsonb -> 'photos') with ordinality p(v, o)) x) else r end
$$;
create function pg_temp.add(n integer, k integer, pile text default null) returns text language plpgsql as $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name) values ('person-photos', pg_temp.file(n, k)) on conflict do nothing;
  end if;
  -- As the installed app calls it: without the pile.
  return pg_temp.piles(pg_temp.act(n, case when pile is null then format('select public.add_page_photo(p_path => %L)', pg_temp.file(n, k))
    else format('select public.add_page_photo(%L, %L)', pg_temp.file(n, k), pile) end));
end $$;
create function pg_temp.off(n integer, k integer) returns text language sql as $$
  select pg_temp.piles(pg_temp.act(n, format('select public.remove_page_photo(%L)', pg_temp.photo(n, k))))
$$;
create function pg_temp.arrange(n integer, coffee integer[], activities integer[]) returns text language sql as $$
  select pg_temp.piles(pg_temp.act(n, format('select public.arrange_page_photos(%L, %L)', pg_temp.photos(n, variadic coffee), pg_temp.photos(n, variadic activities))))
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '9230230000' || lpad(n::text, 2, '0') from generate_series(1, 4) n;
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(2));
select pg_temp.act(n, format('select public.accept_meeting_terms(%L, true)', private.meeting_terms_version())) from unnest(array[1, 2, 4]) n;

-- Adding
select is(pg_temp.add(1, 1, 'activities'), '- | 1', 'into the pile that was picked');
select is(pg_temp.add(1, 2, 'coffee'), '2 | 1', 'the coffee pile comes first');
select is(pg_temp.add(1, 3, 'activities'), '2 | 1 3', 'last in its pile');
select is(pg_temp.add(1, 4, 'activities'), '2 | 1 3 4', 'three');
select is(pg_temp.add(1, 5, 'activities'), 'CF072 pile_full', 'and no fourth');
select is(pg_temp.add(1, 5, 'coffees'), '22023 pile', 'there are two piles');
select is(pg_temp.add(1, 5), '2 5 | 1 3 4', 'the installed app names none: the first with room');
select is(pg_temp.add(1, 6), '2 5 6 | 1 3 4', 'six');
select is(pg_temp.add(1, 7), 'CF072 six_photos', 'six at most');
select is(pg_temp.add(1, 7, 'coffee'), 'CF072 six_photos', 'with a pile too');
select is(pg_temp.add(3, 1, 'coffee'), 'CF070 terms', 'not before the terms');
select is(pg_temp.act(2, format('select public.add_page_photo(%L, ''coffee'')', pg_temp.file(1, 8))), '22023 path', 'nor from the folder of another person');
select is(pg_temp.piles(pg_temp.act(2, format('select public.person_page(%L)', pg_temp.uid(1)))), '2 5 6 | 1 3 4', 'a friend sees them in their piles');
select is(pg_temp.act(2, format('select public.person_page(%L) #>> ''{photos,0,id}''', pg_temp.uid(1))), pg_temp.photo(1, 2)::text, 'the first of the coffee pile first');

-- The profile picture is none of the photos: it is the one the team approved.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at) values (pg_temp.uid(1), array['straight', 'left', 'right'], now(), 'waiting', false, 5, now());
select is(pg_temp.act(2, format('select public.person_page(%L) ->> ''picture''', pg_temp.uid(1))), null, 'one that waits for the team is on no page');
update private.verification_tries t set state = 'approved', woman = false, decided_at = now() where t.user_id = pg_temp.uid(1);
create function pg_temp.picture() returns text language sql as $$ select t.picture_path from private.verification_tries t where t.user_id = pg_temp.uid(1) and t.state = 'approved' $$;
select is(pg_temp.act(n, format('select public.person_page(%L) ->> ''picture''', pg_temp.uid(1))), pg_temp.picture(), 'an approved one is, for person ' || n) from unnest(array[1, 2]) n;
select is(pg_temp.act(1, 'select public.my_page() ->> ''picture'''), pg_temp.picture(), 'and in what they edit');
select is(private.person_tag(pg_temp.uid(2), pg_temp.uid(1)) - array['id', 'name', 'initials'], jsonb_build_object('photo', null, 'picture', pg_temp.picture()), 'a row about them has it too, and no photo of the page');
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at) values (pg_temp.uid(1), array['straight', 'left', 'right'], now(), 'waiting', false, 5, now());
select is(pg_temp.act(2, format('select public.person_page(%L) ->> ''picture''', pg_temp.uid(1))), pg_temp.picture(), 'while a new one waits the old one stays');
select pg_temp.act(1, $$select public.set_page_visibility('private')$$);
select is(pg_temp.act(2, format('select public.person_page(%L)', pg_temp.uid(1)))::jsonb ->> 'state' || coalesce(private.person_tag(pg_temp.uid(2), pg_temp.uid(1)) ->> 'picture', ', none'), 'private, none', 'a private page gives none, in a row either');
select pg_temp.act(1, $$select public.set_page_visibility('everyone')$$);

-- Arranging
select is(pg_temp.arrange(1, array[4, 2, 3], array[6, 1, 5]), '4 2 3 | 6 1 5', 'the order in both, and from one to the other');
select is(pg_temp.arrange(1, array[4, 2], array[6, 1, 5]), '55000 changed', 'every photo is in it');
select is(pg_temp.arrange(1, array[4, 2, 3], array[6, 1, 1]), '55000 changed', 'once');
select is(pg_temp.arrange(1, array[4, 2, 3, 6], array[1, 5]), 'CF072 pile_full', 'three in each');
select is(pg_temp.act(2, format('select public.arrange_page_photos(%L, ''{}'')', pg_temp.photos(1, 4, 2, 3))), '55000 changed', 'nobody arranges the photos of another person');
select is(pg_temp.piles(pg_temp.act(4, $$select public.arrange_page_photos('{}', null)$$)), '- | -', 'none is an order too');

-- Taking off, and Undo
select is(pg_temp.off(1, 2), '4 3 | 6 1 5', 'taken off');
select is(pg_temp.add(1, 2), '4 2 3 | 6 1 5', 'Undo: back in its place, in its pile');
select pg_temp.off(1, 2), pg_temp.add(1, 7, 'coffee');
select is(pg_temp.off(1, 6), '4 3 7 | 1 5', 'something else took its place');
select is(pg_temp.add(1, 2), '4 3 7 | 2 1 5', 'then it comes back in the other pile: nothing is lost');
select is(pg_temp.off(1, 1), '4 3 7 | 2 5', 'one off, more than a minute ago');
update private.page_photos p set removed_at = now() - interval '2 minutes' where p.id = pg_temp.photo(1, 1);
select is(pg_temp.add(1, 1), '4 3 7 | 2 5 1', 'later it goes last in its pile');

-- The installed app's one list
select is(pg_temp.piles(pg_temp.act(1, format('select public.order_page_photos(%L)', pg_temp.photos(1, 1, 4, 3, 7, 2, 5)))), '1 4 3 | 7 2 5', 'comes back in the order it was sent');
select pg_temp.off(1, 1), pg_temp.off(1, 4);
select is(pg_temp.piles(pg_temp.act(1, format('select public.order_page_photos(%L)', pg_temp.photos(1, 5, 2, 7, 3)))), '5 | 2 7 3', 'each pile keeps as many as it had');
select is(pg_temp.act(1, format('select public.order_page_photos(%L)', pg_temp.photos(1, 5, 2, 7))), '55000 changed', 'every one of them, as before');

-- The photos from before the piles, as the migration put them: one that was taken off counts for its place, not as a photo.
insert into private.page_photos (user_id, path, position, removed_at)
select pg_temp.uid(4), pg_temp.file(4, k), k * 2, case when k in (2, 7) then now() end from generate_series(1, 7) k;
update private.page_photos p
   set pile = 'activities'
 where p.user_id = pg_temp.uid(4)
   and (select count(*) from private.page_photos o
         where o.user_id = p.user_id and o.removed_at is null and (o.position, o.id) < (p.position, p.id)) >= 3;
select is(pg_temp.piles(pg_temp.act(4, 'select public.my_page()')), '1 3 4 | 5 6', 'the first three to coffee, the rest to activities');
select is(pg_temp.add(4, 7), '1 3 4 | 5 6 7', 'one that was taken off comes back');
select pg_temp.off(4, 7);
select is(pg_temp.add(4, 2), '1 3 4 | 2 5 6', 'also where its own pile is full');

-- A photo that was reported by two people is held in its pile; the owner still has it.
insert into private.people_reports (kind, thing, person_id, reporter_id, reason, snapshot)
select 'photo', pg_temp.photo(1, 5)::text, pg_temp.uid(1), pg_temp.uid(n), 'Something else', '{}' from unnest(array[3, 4]) n;
select is(pg_temp.piles(pg_temp.act(2, format('select public.person_page(%L)', pg_temp.uid(1)))), '- | 2 7 3', 'others do not see a photo that is held');
select is(pg_temp.piles(pg_temp.act(1, format('select public.person_page(%L)', pg_temp.uid(1)))), '5 | 2 7 3', 'the owner is told nothing');

select is((select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'add_page_photo'), 1::bigint,
  'one function to add a photo: a call without a pile finds it');
select ok(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'), f || ' is for whoever is signed in')
  from unnest(array['public.add_page_photo(text, text)', 'public.arrange_page_photos(uuid[], uuid[])']) f;

select * from finish();
rollback;
