-- A café with or without a punch card (20270119100000): who can see it, and what it cannot do without one.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
-- The leaderboard is hidden and its board is closed (20270124110000). Opened here, so that the kept code stays tested.
grant execute on function public.season_board(text, text) to authenticated;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('19100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- What a query answers, or "code word" of the refusal. As person n in the app; 0 signed out, -1 the database itself.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  if n >= 0 then
    perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
      else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
    perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  end if;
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
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1 an owner, 2 a customer, 3 on the team. Cafés 1 and 4 have a card; 2 and 3 have none, and 3 has a brand.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300191000' || n from generate_series(1, 3) n;
insert into public.admins (user_id) values (pg_temp.uid(3));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Card Brand', 8, '8 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, created_at)
select pg_temp.uid(200 + n), case when n <> 2 then pg_temp.uid(100) end, name,
       extensions.st_point(30, 30, 4326)::extensions.geography, case n when 5 then 'Alone Area' else 'Card Area' end, city, 'live', n in (1, 4), now() - interval '40 days'
  from (values (1, 'Card Café', 'Cardville'), (2, 'Fern Room', 'Cardville'), (3, 'Brand Only', 'Cardville'),
               (4, 'Second Card', 'Elsewhere'), (5, 'Alone', 'Nocardville')) v(n, name, city);

-- The switch -----------------------------------------------------------------------------------------
select is((select string_agg(format('%s %s', c.has_card, c.card_since = now() - interval '40 days'), ', ' order by c.id)
             from public.cafes c where c.id in (pg_temp.uid(201), pg_temp.uid(202))), 't t, f ', 'a card since the café was added, or none');
select is(left(pg_temp.act(-1, $$update public.cafes set has_card = true where id = pg_temp.uid(202)$$), 5), '23514', 'a card needs a brand');
select is(left(pg_temp.act(-1, $$update public.cafes set brand_id = null where id = pg_temp.uid(201)$$), 5), '23514', 'and keeps it');
select is((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'cafes' and column_name = 'has_card'),
  'false', 'a café is added without a card unless somebody says so');

update public.cafes set has_card = true where id = pg_temp.uid(203);
select is((select card_since from public.cafes where id = pg_temp.uid(203)), now(), 'a card given today is dated today');
update public.cafes set has_card = false where id = pg_temp.uid(203);
update public.cafes set has_card = true, card_since = now() - interval '9 days' where id = pg_temp.uid(203);
select is((select card_since from public.cafes where id = pg_temp.uid(203)), now() - interval '9 days', 'a date given by hand is kept');
update public.cafes set name = 'Brand Alone' where id = pg_temp.uid(203);
select is((select card_since from public.cafes where id = pg_temp.uid(203)), now() - interval '9 days', 'and stays');
update public.cafes set has_card = false where id = pg_temp.uid(203);

insert into public.cafes (id, brand_id, name, location, area, city, has_card, created_at)
values (pg_temp.uid(206), pg_temp.uid(100), 'Opening Soon', extensions.st_point(30, 30, 4326)::extensions.geography, 'Card Area', 'Cardville', true, now() - interval '50 days');
update public.cafes set status = 'live' where id = pg_temp.uid(206);
select is((select card_since from public.cafes where id = pg_temp.uid(206)), now(), 'a draft with a card is new from the day it opens');
delete from public.cafes where id = pg_temp.uid(206);

-- Anybody sees it --------------------------------------------------------------------------------------
create temporary table seen as select * from public.explore_cafes('Cardville');
select is((select format('%s %s %s %s %s %s %s %s %s', has_card, brand_id is null, brand_name is null, slots is null, punches is null,
             reward_ready, days_since_joined is null, is_new, hours_confirmed) from seen where name = 'Fern Room'),
  'f t t t t f t f f', 'a café without a card: no brand, slots, punches or reward, and never new');
select is((select format('%s %s %s %s %s', has_card, brand_name, slots, days_since_joined, is_new) from seen where name = 'Card Café'),
  't Card Brand 8 40 f', 'one with a card as before');
select is((select format('%s %s %s', has_card, slots is null, is_new) from seen where name = 'Brand Alone'), 'f t f', 'a brand alone is no card');
select is((select string_agg(distinct cafes_in_area::text, ',') from seen), '3', 'the area counts every café');
select is(pg_temp.act(0, $$select (p -> 'cafe' ->> 'name') || ' ' || coalesce(p -> 'details' ->> 'reward_text', 'no reward')
  from public.cafe_page(pg_temp.uid(202)) p$$), 'Fern Room no reward', 'its page opens, signed out too');
select is(pg_temp.act(0, $$select public.cafe_page(pg_temp.uid(201)) -> 'details' ->> 'reward_text'$$), '8 punches = 1 free drink', 'a card names its reward');
select is(pg_temp.act(0, $$select public.search_cafes('fern', 'Cardville') -> 'named' -> 0 ->> 'name'$$), 'Fern Room', 'search finds it');
select is(pg_temp.act(0, $$select jsonb_array_length(public.ranked_cafes('Cardville', 'Card Area') -> 'cafes')$$), '3', 'it is in the ranked list');
select is(pg_temp.act(2, $$select (public.explore_map('Cardville') -> 1 ->> 'name')$$), 'Card Café', 'explore_map has the same rows');
select is(coalesce(pg_temp.act(2, $$select public.set_home_area('Alone Area')$$), ''), '', 'its neighbourhood can be a home');

-- Reviews need a verified visit, which it cannot have yet.
select is(pg_temp.act(2, $$select public.post_review(pg_temp.uid(202), 5)$$), 'CF021', 'so nobody can review it');

-- Nobody works there ------------------------------------------------------------------------------------
select is(pg_temp.act(3, $$insert into public.cafe_staff (cafe_id, display_name) values (pg_temp.uid(202), 'Bilal') returning 'in'$$), '55000 no_card', 'no staff');
select is(left(pg_temp.act(-1, $$insert into public.cafe_staff (cafe_id, display_name) values (pg_temp.uid(299), 'Bilal')$$), 5), '23503',
  'a café that does not exist is still for the foreign key');
select is(pg_temp.act(-1, $$insert into public.counter_devices (cafe_id) values (pg_temp.uid(202))$$), '55000 no_card', 'no counter phone');
select is(pg_temp.act(3, $$select public.team_make_role_link('owner', 'Hina', pg_temp.uid(202))$$), '55000 no_card', 'no link that makes an owner');
select is(pg_temp.act(3, $$select public.team_make_role_link('owner', 'Hina', pg_temp.uid(299))$$), 'P0002 not_found', 'no such café');

-- Events, but no challenges. Nobody there is asked: tests 250 to 254.
select is(coalesce(pg_temp.act(-1, format($$select private.check_event_time(pg_temp.uid(%s), now() + interval '1 day', now() + interval '26 hours')$$, n)), ''), got, 'an event at ' || n)
  from (values (201, ''), (202, ''), (203, ''), (299, '22023 not_partner')) v(n, got);
select is(private.area_tells(pg_temp.uid(201)), false, 'the only café with a card in the area, beside one without: its name does not tell where an event is');
update public.cafes set has_card = true where id = pg_temp.uid(203);
select is(private.area_tells(pg_temp.uid(201)), false, 'two with a card: it does not');
update public.cafes set has_card = false where id = pg_temp.uid(203);

create temporary table made as select pg_temp.act(3, format($$select public.create_challenge(%L, 'new_cafes', '{"goal": 3}', 'T', 'T', 100)$$, city)) as id, city
  from unnest(array['Cardville', 'Nocardville']) city;
select is((select id from made where city = 'Nocardville'), '22023', 'no challenge in a city where no café has a card');
select results_eq($$select private.challenge_cafes_left((select c from public.challenges c where c.id::text = (select id from made where city = 'Cardville')), pg_temp.uid(2))$$,
  $$select pg_temp.uid(201)$$, 'a challenge asks for cafés with a card only');
select is(pg_temp.act(2, $$select public.season_board('Nocardville')$$), null, 'and there is no leaderboard there');
select is(pg_temp.act(2, $$select public.community_board('Nocardville')$$), null, 'of communities neither');
do $$ begin perform private.open_month(); end $$;
select is((select count(*) from public.seasons where city = 'Nocardville'), 0::bigint, 'nor a season');

-- A card that is taken away ---------------------------------------------------------------------------------
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.uid(301), pg_temp.uid(201), pg_temp.uid(1), 'Omar', 'owner'),
  (pg_temp.uid(302), pg_temp.uid(201), null, 'Hina', 'barista'),
  (pg_temp.uid(303), pg_temp.uid(201), null, 'Sana', 'barista');
update public.cafe_staff set removed_at = now() where id = pg_temp.uid(303);
insert into public.counter_devices (id, cafe_id) values (pg_temp.uid(401), pg_temp.uid(201));
insert into private.counter_device_secrets (counter_device_id, secret_hash) values (pg_temp.uid(401), private.secret_digest('phone-191'));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, expires_at)
values (private.secret_digest('shift-191'), pg_temp.uid(401), pg_temp.uid(201), pg_temp.uid(302), now() + interval '1 hour');
create temporary table link as select pg_temp.act(3, $$select public.team_make_role_link('barista', 'Hina', pg_temp.uid(201), null, pg_temp.uid(302)) ->> 'code'$$) as code;
grant select on link to authenticated;
create function pg_temp.work() returns text language sql as $$
  select concat_ws(' | ',
    pg_temp.act(1, 'select count(*) from public.owner_cafes()'),
    pg_temp.act(1, 'select public.is_owner_at(pg_temp.uid(201))'),
    left(pg_temp.act(1, 'select public.owner_cafe(pg_temp.uid(201)) ->> ''cafe_id'''), 8),
    left(pg_temp.act(-1, 'select (private.counter_device_for(''phone-191'')).id'), 8),
    left(pg_temp.act(-1, 'select (private.live_shift(''shift-191'')).cafe_staff_id'), 8),
    pg_temp.act(2, 'select public.role_link((select code from link)) ->> ''role'''))
$$;
select is(pg_temp.work(), '1 | true | 19100000 | 19100000 | 19100000 | barista', 'with a card the owner, the counter and a link work');
update public.cafes set has_card = false where id = pg_temp.uid(201);
select is(pg_temp.work(), '0 | false | 42501 | CF001 | CF003 | CF102 withdrawn', 'without it none of them does');
select is(pg_temp.act(3, $$update public.cafe_staff set removed_at = null where id = pg_temp.uid(303) returning 'back'$$), '55000 no_card', 'nobody is put back on the list');
select is(pg_temp.act(3, $$update public.cafe_staff set display_name = 'Hina S' where id = pg_temp.uid(302) returning 'saved'$$), 'saved', 'who is on it stays, and can be renamed');
update public.cafes set has_card = true where id = pg_temp.uid(201);
select is(pg_temp.work(), '1 | true | 19100000 | 19100000 | 19100000 | barista', 'and all of it is there again with the card');

select * from finish();
rollback;
