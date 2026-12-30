-- A café gets its punch card, and everybody who asked is told exactly once (20270120100000).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('20100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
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
create function pg_temp.ask(n integer, c integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.ask_for_card(%L)', pg_temp.uid(c)))
$$;
-- The team gives cafés a card: a brand, or the name, slots and reward of a new one.
create function pg_temp.give(n integer, c integer[], brand integer, name text default null, slots integer default null, reward text default null)
returns text language sql as $$
  select pg_temp.act(n, format('select public.team_give_card(%L, %L, %L, %L, %L)',
    (select array_agg(pg_temp.uid(x)) from unnest(c) x), case when brand is not null then pg_temp.uid(brand) end, name, slots, reward))
$$;
-- Who was told about a café: "person times", in order.
create function pg_temp.told(c integer) returns text language sql as $$
  select coalesce(string_agg(x.n || ' ' || x.times, ', ' order by x.n), 'nobody') from (
    select right(n.user_id::text, 2)::integer as n, count(*) as times
      from public.notifications n where n.target ->> 'cafeId' = pg_temp.uid(c)::text group by n.user_id) x
$$;

-- 1 to 6 are customers, 9 is on the team. Everybody has a phone that takes pushes; 3 has reward pushes off.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300201000' || n from generate_series(1, 9) n;
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.uid(500 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[c' || n || ']' from generate_series(1, 6) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
select pg_temp.act(3, $$select public.set_notice_switch('rewards', false)$$);
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Grove Coffee', 8, '8 punches = 1 free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, created_at)
select pg_temp.uid(200 + n), case n when 3 then pg_temp.uid(100) end, name,
       extensions.st_point(30, 30, 4326)::extensions.geography, 'Give Area', 'Giveville', 'live', n = 3, now() - interval '60 days'
  from (values (1, 'Juniper'), (2, 'Juniper Model Town'), (3, 'Grove Coffee'), (4, 'Fernhouse'), (5, 'Grove Coffee DHA'), (6, 'Oakline')) v(n, name);

select pg_temp.ask(n, c) from (values (1, 201), (2, 201), (3, 201), (4, 201), (1, 202), (1, 204), (2, 204), (1, 205), (5, 205), (2, 206)) v(n, c);
-- Somebody who deletes their account hears nothing any more.
do $$ begin perform private.archive_account(pg_temp.uid(4)); end $$;
delete from private.push_outbox;

-- Refused, and then nothing has changed ---------------------------------------------------------------------
select is(pg_temp.give(1, array[201], 100), '42501', 'only the team gives a card');
select is(pg_temp.give(0, array[201], 100), '42501', 'nobody signed out');
select is(pg_temp.give(9, null, 100), '22023 cafes', 'no café');
select is(pg_temp.give(9, array[201], null), '22023 brand', 'no brand');
select is(pg_temp.give(9, array[201], null, 'Juniper of Giveville', 6), '22023 brand', 'half a brand');
select is(pg_temp.give(9, array[201], 100, 'Juniper of Giveville', 6, '6 punches = 1 free drink'), '22023 brand', 'two brands');
select is(left(pg_temp.give(9, array[201], null, 'Juniper of Giveville', 20, '6 punches = 1 free drink'), 5), '23514', 'more slots than a card can have');
select is(pg_temp.give(9, array[201], 199), 'P0002 not_found', 'no such brand');
select is(pg_temp.give(9, array[201, 299], 100), 'P0002 not_found', 'one café that does not exist stops them all');
select is(pg_temp.give(9, array[201, 203], 100), '55000 has_card', 'and so does one that has a card');
select is((select count(*) from public.cafes c where c.city = 'Giveville' and c.has_card), 1::bigint, 'none has a card');
select is((select count(*) from public.brands b where b.name = 'Juniper of Giveville'), 0::bigint, 'and no brand was made');
select is(pg_temp.told(201), 'nobody', 'nobody was told');

-- Two cafés of a new brand at once ----------------------------------------------------------------------------
create temporary table given as
  select pg_temp.give(9, array[201, 202, 201], null, ' Juniper ', 6, '6 punches = 1 free drink')::jsonb as g;
select is((select format('%s %s', g ->> 'cafes', g ->> 'told') from given), '2 3', 'two cafés, three people told');
select is((select string_agg(format('%s %s %s %s %s', c.name, c.has_card, c.card_since = now(), b.name, b.card_slots), ', ' order by c.name)
             from public.cafes c join public.brands b on b.id = c.brand_id and b.id = (select (g ->> 'brand_id')::uuid from given)),
  'Juniper t t Juniper 6, Juniper Model Town t t Juniper 6', 'one brand, one card, dated now');
select is(pg_temp.told(201), '1 1, 2 1, 3 1', 'everybody who asked, once, and not whoever deleted their account');
select is(pg_temp.told(202), '1 1', 'each café tells its own');
select is((select format('%s | %s | %s | %s', n.kind, n.title, n.body, n.target = jsonb_build_object('screen', 'cafe', 'cafeId', pg_temp.uid(201)))
             from public.notifications n where n.user_id = pg_temp.uid(2)),
  'card_here | Juniper now has a punch card | 6 punches = 1 free drink | t', 'in the list, and it opens the café');
select is((select string_agg(format('%s | %s | %s', o.title, o.body, o.status), ', ') from private.push_outbox o where o.user_id = pg_temp.uid(2)),
  'Juniper now has a punch card | 6 punches = 1 free drink | waiting', 'and as a push');
select is((select count(*) from private.push_outbox o where o.user_id = pg_temp.uid(3)), 1::bigint, 'the push comes with the switch for rewards off too: they asked for this card');

-- Taken away and given again -----------------------------------------------------------------------------------
update public.cafes set has_card = false where id = pg_temp.uid(201);
select is(pg_temp.ask(5, 201), array[pg_temp.uid(201), pg_temp.uid(205)]::text, 'somebody new asks while it is gone');
select ok(pg_temp.ask(1, 201) like '{%' || pg_temp.uid(201) || '%', 'somebody who was told taps again');
select ok(pg_temp.give(9, array[201], 100) like '{%', 'the card is back, of another brand');
select is(pg_temp.told(201), '1 1, 2 1, 3 1, 5 1', 'only the new one is told');
delete from public.notifications where user_id = pg_temp.uid(1);
update public.cafes set has_card = false where id = pg_temp.uid(201);
update public.cafes set has_card = true where id = pg_temp.uid(201);
update public.cafes set status = 'paused' where id = pg_temp.uid(201);
update public.cafes set status = 'live' where id = pg_temp.uid(201);
select is(pg_temp.told(201), '2 1, 3 1, 5 1', 'nor again when the old notice is long gone from the list');

-- Not through the function --------------------------------------------------------------------------------------
select is(pg_temp.act(9, format('update public.cafes set brand_id = %L, has_card = true where id = %L returning name', pg_temp.uid(100), pg_temp.uid(204))),
  'Fernhouse', 'the team changes the row itself');
select is(pg_temp.told(204), '1 1, 2 1', 'and everybody who asked is told all the same');

-- A café people cannot see for now --------------------------------------------------------------------------------
update public.cafes set status = 'paused' where id = pg_temp.uid(205);
select is(pg_temp.give(9, array[205], 100)::jsonb ->> 'told', '0', 'a paused café tells nobody yet');
select is(pg_temp.told(205), 'nobody', 'its page would not open');
update public.cafes set status = 'live' where id = pg_temp.uid(205);
select is(pg_temp.told(205), '1 1, 5 1', 'they are told on the day it is back');

select is(pg_temp.told(206), 'nobody', 'nobody hears of a café that still has no card');
update public.cafes set name = 'Oakline Two', brand_id = pg_temp.uid(100) where id = pg_temp.uid(206);
select is(pg_temp.told(206), 'nobody', 'a new name or a brand alone tells nobody');

select * from finish();
rollback;
