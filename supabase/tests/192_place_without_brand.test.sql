-- A café without a brand has a name too: no text gives away that an event or a hangout is there (20270119100000).
-- It is also a place to meet, and the nearest café to one.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('19200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

-- 1 starts hangouts, 2 is accepted, 3 is verified and nobody to them.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300192000' || n from generate_series(1, 3) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example' where id::text like '19200000%';
insert into private.meeting_terms_acceptances (user_id, version, adult) select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 3) n;
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), false, now() from generate_series(1, 3) n;

-- Far from every other café. 1 has no brand and no card, 2 is a partner 5.5 km away.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Partner Brand', 6, 'One free drink');
insert into public.cafes (id, brand_id, name, short_name, location, area, city, address, status, has_card) values
  (pg_temp.uid(201), null, 'Thistle House', 'Thistle', extensions.st_point(12, 12, 4326)::extensions.geography, 'Fern Side', 'Fernville', 'Shop 5, Bracken Street, Fern Side', 'live', false),
  (pg_temp.uid(202), pg_temp.uid(100), 'Partner Rooms', null, extensions.st_point(12, 12.05, 4326)::extensions.geography, 'Far Side', 'Fernville', null, 'live', true);

-- What a text says ------------------------------------------------------------------------------------
select is(private.names_place(said, pg_temp.uid(201)), got::text[], 'names the place? ' || said)
  from (values ('Coffee at Thistle', '{cafe}'), ('see you at THISTLE HOUSE', '{cafe}'), ('Off Bracken Street', '{street}'),
               ('Thistle, Bracken St', '{cafe,street}'), ('A house in Fern Side', '{}'), ('Board games', '{}'), ('', '{}')) v(said, got);
select is(private.gives_away('Coffee at Thistle', pg_temp.uid(201)), true, 'so it gives the place away');
select is(private.gives_away('Board games', pg_temp.uid(201)), false, 'and an ordinary title does not');
select is(private.names_place('Partner Brand evening', pg_temp.uid(202)), '{cafe}'::text[], 'a brand still counts where there is one');

-- A hangout there ---------------------------------------------------------------------------------------
create function pg_temp.start(n integer, title text, cafe integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_hangout(%L, %L, 4, false, %L, null, null, null)', title, now() + interval '1 day', pg_temp.uid(cafe)))
$$;
create function pg_temp.page(n integer) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.hangout_page(%L)', (select h.id from private.hangouts h where h.starter_id = pg_temp.uid(1) and h.cancelled_at is null)))::jsonb
$$;
select is(pg_temp.start(1, title, 201), 'CF186 place_in_title', 'refused: ' || title)
  from unnest(array['Coffee at Thistle House', 'thistle on Sunday', 'Meet in Bracken Street']) title;
select matches(pg_temp.start(1, 'Coffee on Sunday', 201), '^\{', 'a café without a card can be the place');
select is(pg_temp.page(1) -> 'place' -> 'cafe' ->> 'name', 'Thistle House', 'who started it reads the café');
select is(pg_temp.page(1) ->> 'area', 'Fern Side', 'and the neighbourhood');
select is((select concat_ws(' ', p ->> 'area', p ->> 'city') from pg_temp.page(3) p), 'Fernville', 'somebody else the city alone: it is the only café in its neighbourhood');
select is(pg_temp.page(3)::text ~* 'thistle|bracken|19200000-0000-4000-8000-000000000201', false, 'and nothing of the place');
select matches(pg_temp.act(2, format('select public.ask_hangout(%L)', pg_temp.page(1) ->> 'id')), '^\{', 'asking to join');
select is(pg_temp.page(2)::text ~* 'thistle|bracken', false, 'does not show it either');
select matches(pg_temp.act(1, format('select public.answer_hangout_request(%L, %L, true)', pg_temp.page(1) ->> 'id', pg_temp.uid(2))), '^\{', 'accepted');
select is(pg_temp.page(2) -> 'place' -> 'cafe' ->> 'name', 'Thistle House', 'now it does');
select is((select string_agg(n.title || ' ' || n.body, ' / ') from public.notifications n where n.user_id = pg_temp.uid(3)) ~* 'thistle', null, 'nobody else was told anything');

select matches(pg_temp.act(1, format('select public.cancel_hangout(%L)', pg_temp.page(1) ->> 'id')), '^\{', 'that one is off');
select is(pg_temp.start(1, 'Chess at home', 999), '22023 cafe', 'a café nobody has is refused');
select matches(pg_temp.act(1, format('select public.start_hangout(%L, %L, 4, false, null, %L, 12.001, 12.001)', 'Chess at home', now() + interval '1 day', 'House 77, Hidden Lane')), '^\{', 'a place that is no café');
select is(pg_temp.page(1) ->> 'area', 'Fern Side', 'is in the neighbourhood of the nearest café, with a card or not');

select * from finish();
rollback;
