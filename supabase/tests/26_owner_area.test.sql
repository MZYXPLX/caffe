-- The café owner's area (C7): which cafés, the week's numbers against a small known history, the
-- look and its 30 days, the event perk, and who is refused. now() stands still in a test, so the
-- edges of days and of the 30 days are exact.
begin;
create extension if not exists pgtap with schema extensions;
select plan(86);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('26000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c2600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.brand(n integer) returns uuid language sql immutable as $$
  select ('b2600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f2600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.event(n integer) returns uuid language sql immutable as $$
  select ('e2600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- A time of day in Lahore, d days ago.
create function pg_temp.at(d integer, t interval default '0') returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') - make_interval(days => d) + t)
         at time zone 'Asia/Karachi'
$$;
-- A visit with its punches, as the scan writes them; an undone one has its punches reversed.
create function pg_temp.visit(n integer, c integer, at timestamptz, drinks integer,
                              undone boolean default false, event uuid default null)
returns void language plpgsql as $$
declare
  v_visit uuid;
  v_brand uuid := (select brand_id from public.cafes where id = pg_temp.cafe(c));
  v_row bigint;
begin
  insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at, event_id,
                             undone_at, undone_staff_id)
  values (pg_temp.uid(n), pg_temp.cafe(c), pg_temp.staff(c), drinks, private.code_window(at), at, event,
          case when undone then at + interval '1 minute' end, case when undone then pg_temp.staff(c) end)
  returning id into v_visit;
  if drinks > 0 then
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, created_at)
    values (pg_temp.uid(n), v_brand, pg_temp.cafe(c), drinks, 'visit', v_visit, at) returning id into v_row;
    if undone then
      insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reverses, created_at)
      values (pg_temp.uid(n), v_brand, pg_temp.cafe(c), -drinks, 'undo', v_visit, v_row, at + interval '1 minute');
    end if;
  end if;
end $$;

-- Fixtures, all invented. Brand 1 has cafés 1, 2 and 4 (paused); brand 2 has café 3. Person 20 owns
-- brand 1's cafés, 21 is a barista at café 1, 23 owns café 3, 24 owned café 1 before, 25 is on the
-- team, 1 to 8 and 22 are customers.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230026000' || lpad(n::text, 2, '0') from generate_series(1, 25) n;
update public.users set display_name = 'Customer Name' where id in (select pg_temp.uid(n) from generate_series(1, 8) n);
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.brand(1), 'Owner Brand', 8, '8 punches = 1 free drink'),
  (pg_temp.brand(2), 'Other Owner Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status, building, paint)
select true, pg_temp.cafe(n), pg_temp.brand(b), nm, extensions.st_point(74.34, 31.51, 4326)::extensions.geography,
       'Test Area', 'Ownerpur', st::public.cafe_status, 'cottage', 'olive'
  from (values (1, 1, 'Owner Café B', 'live'), (2, 1, 'Owner Café A', 'live'), (3, 2, 'Owner Café C', 'live'),
               (4, 1, 'Owner Café D', 'paused')) t(n, b, nm, st);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id, created_at, removed_at)
select pg_temp.staff(n), pg_temp.cafe(c), nm, r::public.staff_role, pg_temp.uid(u), now() - ago, gone
  from (values
    (1, 1, 'Second', 'barista', null::integer, interval '40 days', null::timestamptz),
    (2, 2, 'Elsewhere', 'barista', null, interval '40 days', null),
    (3, 3, 'Third', 'barista', null, interval '40 days', null),
    (4, 4, 'Fourth', 'barista', null, interval '40 days', null),
    (20, 1, 'Boss', 'owner', 20, interval '60 days', null),
    (30, 2, 'Boss', 'owner', 20, interval '60 days', null),
    (31, 4, 'Boss', 'owner', 20, interval '60 days', null),
    (21, 1, 'First', 'barista', 21, interval '50 days', null),
    (22, 1, 'Gone', 'barista', null, interval '50 days', now()),
    (23, 3, 'Boss', 'owner', 23, interval '60 days', null),
    (24, 1, 'Old boss', 'owner', 24, interval '60 days', now())) t(n, c, nm, r, u, ago, gone);
insert into public.admins (user_id) values (pg_temp.uid(25));
insert into public.communities (id, name, slug, kind, tag, area, often, mark) values
  ('a2600000-0000-4000-8000-000000000001', 'Test Readers', 'test-readers-26', 'Book circle', 'Books',
   'Test Area', 'Every Thursday', 'marks/readers.png');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.event(n), 'a2600000-0000-4000-8000-000000000001', pg_temp.cafe(1), 'Evening',
       s, s + interval '2 hours', 10, st::public.event_status
  from (values (1, pg_temp.at(3, '14 hours'), 'confirmed'), (2, now() + interval '3 days', 'requested'),
               (3, now() + interval '3 days', 'confirmed'), (4, now() + interval '3 days', 'declined'),
               (5, now(), 'confirmed')) t(n, s, st);

-- ---------------------------------------------------------------------------
-- The first week (14.2)
-- ---------------------------------------------------------------------------
select pg_temp.login(20);
select is(public.owner_cafe(pg_temp.cafe(1)) -> 'first_week', 'true'::jsonb, 'nobody scanned: the first week');
select is(public.owner_cafe(pg_temp.cafe(1)) -> 'week', 'null'::jsonb, 'nobody scanned: no numbers');
select is(public.owner_cafe(pg_temp.cafe(1)) -> 'reviews',
  '{"rating": null, "count": 0, "rank": null, "no_reply": 0}'::jsonb, 'no reviews yet');
reset role;

-- The week shown is days 7 to 1, the week before days 14 to 8.
select pg_temp.visit(1, 1, pg_temp.at(20, '10 hours'), 1);
select pg_temp.visit(1, 1, pg_temp.at(15, '23:59:59'), 1);
select pg_temp.visit(1, 1, pg_temp.at(14), 1);
select pg_temp.visit(6, 1, pg_temp.at(8, '23:59:59'), 6);
select pg_temp.visit(1, 1, pg_temp.at(7), 2);
select pg_temp.visit(3, 2, pg_temp.at(10, '10 hours'), 1);
select pg_temp.visit(3, 1, pg_temp.at(3, '10 hours'), 1);
select pg_temp.visit(4, 1, pg_temp.at(3, '12 hours'), 5, true);
select pg_temp.visit(4, 1, pg_temp.at(2, '12 hours'), 1);
select pg_temp.visit(5, 1, pg_temp.at(3, '15 hours'), 0, false, pg_temp.event(1));
select pg_temp.visit(2, 1, pg_temp.at(1, '23:59:59'), 3);
select pg_temp.visit(7, 1, pg_temp.at(0), 4);
select pg_temp.visit(8, 3, pg_temp.at(2, '10 hours'), 2, true);

insert into public.rewards (user_id, brand_id, cafe_id, reward_text, created_at, expires_at,
                            redeemed_at, redeemed_cafe_id, redeemed_staff_id)
select pg_temp.uid(6), pg_temp.brand(1), pg_temp.cafe(made), '1 free drink', now() - interval '30 days',
       now() + interval '60 days', used, pg_temp.cafe(place), pg_temp.staff(place)
  from (values (2, pg_temp.at(2, '9 hours'), 1), (1, pg_temp.at(8, '9 hours'), 1),
               (1, pg_temp.at(2, '9 hours'), 2), (1, pg_temp.at(0), 1),
               (1, null::timestamptz, null::integer)) t(made, used, place);
insert into public.reviews (cafe_id, user_id, visit_id, visited_at, stars)
select v.cafe_id, v.user_id, v.id, v.created_at, 4 from public.visits v
 where v.cafe_id = pg_temp.cafe(1) and v.user_id in (pg_temp.uid(2), pg_temp.uid(3)) and v.undone_at is null;
insert into public.review_replies (review_id, body, replied_by)
select r.id, 'Thank you', pg_temp.uid(20) from public.reviews r
 where r.cafe_id = pg_temp.cafe(1) and r.user_id = pg_temp.uid(3);

-- ---------------------------------------------------------------------------
-- Which cafés
-- ---------------------------------------------------------------------------
select pg_temp.login(20);
select results_eq($$ select id, name from public.owner_cafes() $$,
  $$ values (pg_temp.cafe(2), 'Owner Café A'), (pg_temp.cafe(1), 'Owner Café B') $$,
  'the live cafés they own, by name; not the paused one');
select pg_temp.login(23);
select results_eq($$ select id from public.owner_cafes() $$, $$ values (pg_temp.cafe(3)) $$, 'another owner: only their own');
select pg_temp.login(21);
select is_empty($$ select * from public.owner_cafes() $$, 'a barista manages no café');
select pg_temp.login(22);
select is_empty($$ select * from public.owner_cafes() $$, 'a customer manages no café');
select pg_temp.login(24);
select is_empty($$ select * from public.owner_cafes() $$, 'an owner who left manages no café');

-- ---------------------------------------------------------------------------
-- The numbers (14.1)
-- ---------------------------------------------------------------------------
select pg_temp.login(20);
create temporary table page on commit drop as select public.owner_cafe(pg_temp.cafe(1)) as j;
select is((select j -> 'first_week' from page), 'false'::jsonb, 'somebody was scanned: no longer the first week');
select is((select (j #>> '{week,from}')::timestamptz from page), pg_temp.at(7), 'from the start of the day 7 days ago in Lahore');
select is((select (j #>> '{week,to}')::timestamptz from page), pg_temp.at(1), 'to yesterday');
select is((select j #> '{week,visits}' from page), '{"now": 5, "before": 2}'::jsonb,
  'visits: midnight to midnight, not today, not undone, an event check-in with no drinks too');
select is((select j #> '{week,punches}' from page), '{"now": 7, "before": 7}'::jsonb, 'punches given, without undone ones');
select is((select j #> '{week,rewards}' from page), '{"now": 1, "before": 1}'::jsonb,
  'rewards redeemed here, one made at the brand''s other café too');
select is((select j #> '{week,new_cards}' from page), '{"now": 2, "before": 1}'::jsonb,
  'new cards: a first punch here; not a card from the other café, an undone visit counts once');
select is((select string_agg(d ->> 'visits', ',' order by n) from page, jsonb_array_elements(j #> '{week,days}') with ordinality t(d, n)),
  '1,0,0,0,2,1,1', 'visits by day, the oldest first');
select is((select string_agg(((pg_temp.at(0)::date - (d ->> 'day')::timestamptz::date))::text, ',' order by n)
             from page, jsonb_array_elements(j #> '{week,days}') with ordinality t(d, n)),
  '7,6,5,4,3,2,1', 'the seven days in order');
select is((select j ->> 'staff_id' from page), pg_temp.staff(20)::text, 'the owner''s staff id');
select is((select j -> 'reviews' from page), '{"rating": null, "count": 2, "rank": null, "no_reply": 1}'::jsonb,
  'reviews: two, one without a reply, no rating under five');
select is((select j -> 'look' from page), '{"building": "cottage", "paint": "olive"}'::jsonb, 'the look');
select is((select j -> 'punch_card' from page), '{"slots": 8, "reward_text": "8 punches = 1 free drink"}'::jsonb, 'the punch card');
select is((select j -> 'staff' from page), '["First", "Second"]'::jsonb,
  'staff: this café''s baristas, the longest there first; no owner, nobody who left');
select ok((select j::text !~ '9230026|Customer' from page), 'no customer''s name or phone number');
select is(public.owner_cafe(pg_temp.cafe(2)) #> '{week,new_cards}', '{"now": 0, "before": 1}'::jsonb,
  'the brand''s other café has the card that began there');
select is(public.owner_cafe(pg_temp.cafe(2)) #> '{week,rewards}', '{"now": 1, "before": 0}'::jsonb, 'and the reward redeemed there');

select pg_temp.login(23);
select is(public.owner_cafe(pg_temp.cafe(3)) -> 'first_week', 'true'::jsonb, 'only an undone visit: still the first week');
reset role;
select pg_temp.visit(8, 3, pg_temp.at(0), 1);
select pg_temp.login(23);
select is(public.owner_cafe(pg_temp.cafe(3)) -> 'first_week', 'false'::jsonb, 'a first scan today ends the first week');
select is(public.owner_cafe(pg_temp.cafe(3)) #> '{week,visits}', '{"now": 0, "before": 0}'::jsonb, 'and counts once today is over');

-- ---------------------------------------------------------------------------
-- Icon and colour (14.8, 14.9)
-- ---------------------------------------------------------------------------
select pg_temp.login(20);
select is(public.owner_look(pg_temp.cafe(1)),
  jsonb_build_object('cafe_id', pg_temp.cafe(1), 'building', 'cottage', 'paint', 'olive', 'next_change_at', null),
  'never changed: it may change now');
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'cottage', 'olive') $$, 'CF032', null, 'the same look: refused');
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), null, 'olive') $$, '22023', null, 'no building: refused');
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'kiosk', null) $$, '22023', null, 'no colour: refused');
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'castle', 'olive') $$, '22P02', null, 'a building that does not exist: refused');
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'kiosk', 'pink') $$, '22P02', null, 'a colour that does not exist: refused');
create temporary table saved on commit drop as select public.owner_save_look(pg_temp.cafe(1), 'kiosk', 'olive') as j;
select is((select j ->> 'building' from saved), 'kiosk', 'saved: the building alone may change');
select is((select (j ->> 'next_change_at')::timestamptz from saved), now() + interval '30 days', 'the next change is 30 days away');
select results_eq($$ select building::text, paint::text from public.explore_cafes('Ownerpur') where id = pg_temp.cafe(1) $$,
  $$ values ('kiosk', 'olive') $$, 'Explore has the new look at the next read');
select is(public.owner_cafe(pg_temp.cafe(1)) -> 'look', '{"building": "kiosk", "paint": "olive"}'::jsonb, 'and so has Manage café');
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'coffeeVan', 'denim') $$, 'CF031', null, 'again at once: refused');
select is(public.owner_look(pg_temp.cafe(1)) ->> 'building', 'kiosk', 'a refused save changes nothing');
select is(public.owner_look(pg_temp.cafe(2)) -> 'next_change_at', 'null'::jsonb, 'the owner''s other café has its own 30 days');

reset role;
update private.owner_looks set changed_at = now() - interval '30 days' + interval '1 second' where cafe_id = pg_temp.cafe(1);
update public.cafes set look_changed_at = now() - interval '30 days' + interval '1 second' where id = pg_temp.cafe(1);
select pg_temp.login(20);
select throws_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'coffeeVan', 'denim') $$, 'CF031', null, 'a second before 30 days: refused');
reset role;
update private.owner_looks set changed_at = now() - interval '30 days' where cafe_id = pg_temp.cafe(1);
update public.cafes set look_changed_at = now() - interval '30 days' where id = pg_temp.cafe(1);
select pg_temp.login(20);
select is(public.owner_look(pg_temp.cafe(1)) -> 'next_change_at', 'null'::jsonb, 'after 30 days it may change again');
select lives_ok($$ select public.owner_save_look(pg_temp.cafe(1), 'coffeeVan', 'denim') $$, 'and it does');

-- The team changes the look at any time; that never starts the owner's 30 days.
reset role;
update private.owner_looks set changed_at = now() - interval '5 days' where cafe_id = pg_temp.cafe(1);
update public.cafes set building = 'roundCafe' where id = pg_temp.cafe(1);
select pg_temp.login(20);
select is(public.owner_look(pg_temp.cafe(1)) -> 'next_change_at', 'null'::jsonb, 'after the team''s change the owner may change it');

-- Only through the functions.
update public.cafes set paint = 'cream', hours = '{"mon": []}' where id = pg_temp.cafe(1);
update public.brands set card_slots = 12 where id = pg_temp.brand(1);
select is((select paint::text from public.cafes where id = pg_temp.cafe(1)), 'denim', 'an owner cannot write the café''s row');
select is((select card_slots::integer from public.brands where id = pg_temp.brand(1)), 8, 'nor the punch card, which is the team''s');
select throws_ok('select * from private.owner_looks', '42501', null, 'nor read who changed looks');

-- ---------------------------------------------------------------------------
-- The event perk (14.3)
-- ---------------------------------------------------------------------------
select is(public.owner_event_perk(pg_temp.event(2)), 'none', 'no perk until the café sets one');
select is(public.owner_set_event_perk(pg_temp.event(2), 'double_punch'), 'double_punch', 'set while the request waits');
select is(public.owner_event_perk(pg_temp.event(2)), 'double_punch', 'and read back');
select is(public.owner_set_event_perk(pg_temp.event(3), 'double_punch'), 'double_punch', 'set on a confirmed event');
select is(public.owner_set_event_perk(pg_temp.event(3), 'none'), 'none', 'and taken away before it starts');
select throws_ok($$ select public.owner_set_event_perk(pg_temp.event(2), 'free_cake') $$, '22023', null, 'a perk not on the list: refused');
select throws_ok($$ select public.owner_set_event_perk(pg_temp.event(2), null) $$, '22023', null, 'no perk given: refused');
select throws_ok($$ select public.owner_set_event_perk(pg_temp.event(4), 'none') $$, 'CF033', null, 'a declined event: refused');
select throws_ok($$ select public.owner_set_event_perk(pg_temp.event(5), 'double_punch') $$, 'CF033', null, 'an event that has started: refused');
select throws_ok($$ select public.owner_event_perk(pg_temp.event(99)) $$, '42501', 'only the café''s owner can do this', 'no such event: as for an event at another café');
select throws_ok($$ select public.owner_set_event_perk(pg_temp.event(99), 'none') $$, '42501', 'only the café''s owner can do this', 'and the same when setting it');
reset role;
update public.events set cafe_id = pg_temp.cafe(3) where id = pg_temp.event(2);
select pg_temp.login(23);
select is(public.owner_event_perk(pg_temp.event(2)), 'none', 'an event that moved to another café starts with no perk');
select throws_ok($$ select public.owner_event_perk(pg_temp.event(3)) $$, '42501', 'only the café''s owner can do this', 'an event at another café: refused');
select throws_ok($$ select public.owner_set_event_perk(pg_temp.event(3), 'none') $$, '42501', 'only the café''s owner can do this', 'and the same when setting it there');

-- ---------------------------------------------------------------------------
-- Who is refused: a barista, a customer, another café's owner, an owner who left
-- ---------------------------------------------------------------------------
create function pg_temp.refused(who text) returns setof text language sql as $$
  select throws_ok(q, '42501', null, who || ': ' || q) from unnest(array[
    'select public.owner_cafe(pg_temp.cafe(1))',
    'select public.owner_look(pg_temp.cafe(1))',
    'select public.owner_save_look(pg_temp.cafe(1), ''gardenCafe'', ''brick'')',
    'select public.owner_event_perk(pg_temp.event(3))',
    'select public.owner_set_event_perk(pg_temp.event(3), ''double_punch'')']) q
$$;
select pg_temp.login(21);
select pg_temp.refused('barista');
select pg_temp.login(22);
select pg_temp.refused('customer');
select pg_temp.login(23);
select pg_temp.refused('another owner');
select pg_temp.login(24);
select pg_temp.refused('owner who left');

select set_config('request.jwt.claims', '{"role": "anon"}', true);
select set_config('role', 'anon', true);
select throws_ok('select * from public.owner_cafes()', '42501', null, 'signed out: no list of cafés');
select throws_ok($$ select public.owner_cafe('c2600000-0000-4000-8000-000000000001') $$, '42501', null, 'signed out: no numbers');
select throws_ok($$ select public.owner_save_look('c2600000-0000-4000-8000-000000000001', 'kiosk', 'brick') $$, '42501', null, 'signed out: no new look');

reset role;
select is((select building::text || ' ' || paint::text from public.cafes where id = pg_temp.cafe(1)), 'roundCafe denim',
  'none of them changed the café');

select * from finish();
rollback;
