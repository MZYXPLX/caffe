-- Local development seed, applied by `supabase db reset`. Not pushed to hosted projects.
-- Every brand and café here is invented. None is a real Lahore business; the coordinates are
-- plausible points in the named neighbourhoods, not real addresses.
--
-- Staff at Grove Coffee (D44): one owner with their own account and two baristas who use only
-- the shared counter phone and a PIN. No admin is seeded; see supabase/README.md to make one.
-- Local PINs: Hina Saleem 1111, Bilal Ahmed 2222, Sana Javed 3333. Local only, never real.

-- The local stack keeps phone codes and test logins on, as the test database does. A new hosted database
-- has both off (20261227100000_sign_up.sql).
update private.sign_in_settings set phone_codes = true, test_logins = 'staff';

insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  ('a0000000-0000-4000-8000-000000000001', 'Grove Coffee', 8, '8 punches = 1 free drink', 20),
  ('a0000000-0000-4000-8000-000000000002', 'Juniper', 6, '6 punches = 1 free drink', 20),
  ('a0000000-0000-4000-8000-000000000003', 'Oakline', 10, '10 punches = 1 free drink and a pastry', 12);

insert into public.cafes (id, brand_id, name, location, area, city, address, hours, status,
    building, paint, short_name, description, has_card) values
  (
    'c0000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000001',
    'Grove Coffee',
    extensions.st_point(74.3436, 31.5117, 4326)::extensions.geography,
    'Gulberg III', 'Lahore', 'Example address, Gulberg III',
    '{"mon": [["08:00", "23:00"]], "tue": [["08:00", "23:00"]], "wed": [["08:00", "23:00"]],
      "thu": [["08:00", "23:00"]], "fri": [["08:00", "00:00"]], "sat": [["09:00", "00:00"]],
      "sun": [["09:00", "23:00"]]}',
    'live', 'cottage', 'bottle', 'Grove', 'Slow mornings, single-origin coffee and a quiet upstairs room.', true
  ),
  (
    'c0000000-0000-4000-8000-000000000002',
    'a0000000-0000-4000-8000-000000000002',
    'Juniper',
    extensions.st_point(74.3489, 31.5142, 4326)::extensions.geography,
    'Gulberg III', 'Lahore', 'Example address, Gulberg III',
    '{"mon": [["10:00", "23:00"]], "tue": [["10:00", "23:00"]], "wed": [["10:00", "23:00"]],
      "thu": [["10:00", "23:30"]], "fri": [["10:00", "00:00"]], "sat": [["10:00", "00:00"]],
      "sun": [["12:00", "23:00"]]}',
    'live', 'gardenCafe', 'olive', null, 'Small and bright, with a long table for groups.', true
  ),
  (
    'c0000000-0000-4000-8000-000000000003',
    'a0000000-0000-4000-8000-000000000003',
    'Oakline',
    extensions.st_point(74.4071, 31.4627, 4326)::extensions.geography,
    'DHA Phase 5', 'Lahore', 'Example address, DHA Phase 5',
    '{"mon": [["07:00", "22:00"]], "tue": [["07:00", "22:00"]], "wed": [["07:00", "22:00"]],
      "thu": [["07:00", "22:00"]], "fri": [["07:00", "23:00"]], "sat": [["08:00", "23:00"]],
      "sun": [["08:00", "22:00"]]}',
    'live', 'cornerShop', 'denim', null, 'Early coffee and fresh pastries.', true
  ),
  (
    -- A second Oakline location that is not open yet, to show a draft café and a shared card.
    'c0000000-0000-4000-8000-000000000004',
    'a0000000-0000-4000-8000-000000000003',
    'Oakline Model Town',
    extensions.st_point(74.3256, 31.4834, 4326)::extensions.geography,
    'Model Town', 'Lahore', 'Example address, Model Town',
    '{}',
    'draft', 'roundCafe', 'cream', 'Oakline', null, true
  ),
  (
    -- On the map without a punch card: no brand, no staff, no events, and hours nobody has told us.
    'c0000000-0000-4000-8000-000000000005',
    null,
    'Fernhouse',
    extensions.st_point(74.3461, 31.5129, 4326)::extensions.geography,
    'Gulberg III', 'Lahore', 'Example address, Gulberg III',
    '{}',
    'live', 'pavementCafe', 'cream', null, null, false
  );

-- The owner's account. A minimal auth.users row; the sign-up trigger creates public.users.
-- The token columns are set to '' because Supabase Auth cannot read them as null.
insert into auth.users (
  instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  phone_change, phone_change_token, email_change_token_current, reauthentication_token
) values (
  '00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', '923000000101', now(), now(), now(),
  '{"provider": "phone", "providers": ["phone"]}', '{}',
  '', '', '', '', '', '', '', ''
);

update public.users set display_name = 'Hina Saleem'
 where id = 'e0000000-0000-4000-8000-000000000001';

insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  ('f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   'e0000000-0000-4000-8000-000000000001', 'Hina Saleem', 'owner'),
  ('f0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001',
   null, 'Bilal Ahmed', 'barista'),
  ('f0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001',
   null, 'Sana Javed', 'barista');

insert into private.staff_pins (cafe_staff_id, pin_hash) values
  ('f0000000-0000-4000-8000-000000000001', extensions.crypt('1111', extensions.gen_salt('bf'))),
  ('f0000000-0000-4000-8000-000000000002', extensions.crypt('2222', extensions.gen_salt('bf'))),
  ('f0000000-0000-4000-8000-000000000003', extensions.crypt('3333', extensions.gen_salt('bf')));

-- One invented community (B1): an organiser, a co-host, three more members, and one confirmed
-- event at Juniper at 7 pm four days after the seed runs. Two people are going.
insert into auth.users (
  instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  phone_change, phone_change_token, email_change_token_current, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000', ('e0000000-0000-4000-8000-00000000001' || n)::uuid,
       'authenticated', 'authenticated', '92300000011' || n, now(), now(), now(),
       '{"provider": "phone", "providers": ["phone"]}', '{}',
       '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;

update public.users u set display_name = v.name
  from (values
    ('e0000000-0000-4000-8000-000000000011'::uuid, 'Zara Malik'),
    ('e0000000-0000-4000-8000-000000000012'::uuid, 'Omar Sheikh'),
    ('e0000000-0000-4000-8000-000000000013'::uuid, 'Nida Rafiq'),
    ('e0000000-0000-4000-8000-000000000014'::uuid, 'Hamza Tariq'),
    ('e0000000-0000-4000-8000-000000000015'::uuid, 'Maryam Aslam')
  ) v(id, name)
 where u.id = v.id;

insert into public.communities (id, name, slug, kind, tag, area, often, about) values
  ('d0000000-0000-4000-8000-000000000001', 'Dog Ear Readers', 'dog-ear-readers', 'Book circle',
   'Books', 'Gulberg III', 'Every second week',
   'We read one short book at a time and talk about it over coffee. Come even if you have not finished it.');

insert into public.community_roles (community_id, user_id, role, display_name) values
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000011', 'organiser', 'Zara Malik'),
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000012', 'co-host', 'Omar Sheikh');

-- Zara, Omar and Nida show their names, Hamza hides his, Maryam has not been asked.
update public.users set show_name = true, show_name_asked = true
 where id in ('e0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000012',
              'e0000000-0000-4000-8000-000000000013');
update public.users set show_name_asked = true where id = 'e0000000-0000-4000-8000-000000000014';

insert into public.community_members (community_id, user_id) values
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000011'),
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000012'),
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000013'),
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000014'),
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000015');

insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status)
select 'd1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
       'c0000000-0000-4000-8000-000000000002', 'Short stories evening',
       'Bring one short story you like. We read a few aloud and talk about them.',
       t.starts_at, t.starts_at + interval '2 hours', 12, 'confirmed'
  from (select (date_trunc('day', now() at time zone 'Asia/Karachi') + interval '4 days 19 hours')
          at time zone 'Asia/Karachi' as starts_at) t;

insert into public.event_rsvps (event_id, user_id, status) values
  ('d1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000013', 'going'),
  ('d1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000014', 'going');

-- Reviews (C3), each resting on its own visit. Grove has five, so it is ranked; Juniper has three
-- and shows "New"; Oakline has none. Juniper gets a barista, so its visits have someone who gave
-- them; they have no PIN and cannot sign in at the counter.
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  ('f0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000002',
   null, 'Kamran Ali', 'barista');

with seeded (n, cafe, person, days, stars, coffee, atmosphere, service, tags, body) as (values
  (1, 1, 11, 5, 5, 5, 5, 4, array['Good for work', 'Quiet'],
   'The upstairs room stays quiet until about 9. Come early if you need to work.'),
  (2, 1, 12, 10, 4, 4, 4, 4, array['Good value'], 'Good pour-over and fair prices.'),
  (3, 1, 13, 18, 3, 4, 3, 2, array['Busy at night'],
   'Coffee was good but we waited 20 minutes for two cappuccinos on a Saturday.'),
  (4, 1, 14, 22, 5, 5, 4, 5, array['Friendly staff'], ''),
  (5, 1, 15, 27, 4, 4, 5, 4, array['Plug sockets', 'Good for work'], 'A socket at every window seat.'),
  (6, 2, 11, 3, 4, 4, 4, 5, array['Friendly staff'], 'They remember what you had last time.'),
  (7, 2, 13, 9, 5, 5, null, null, array[]::text[], ''),
  (8, 2, 14, 14, 3, 3, 4, 3, array['Quiet'], 'Calm in the afternoon. The menu is short.')
), visited as (
  insert into public.visits (id, user_id, cafe_id, staff_id, drinks, code_window, created_at)
  select ('b1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
         ('e0000000-0000-4000-8000-0000000000' || person)::uuid,
         ('c0000000-0000-4000-8000-00000000000' || cafe)::uuid,
         case cafe when 1 then 'f0000000-0000-4000-8000-000000000002'::uuid
                   else 'f0000000-0000-4000-8000-000000000004'::uuid end,
         1, private.code_window(now() - make_interval(days => days)), now() - make_interval(days => days)
    from seeded
  returning id, user_id, cafe_id, created_at
)
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, coffee, atmosphere,
                            service, tags, body, created_at, edited_at)
select ('b2000000-0000-4000-8000-' || lpad(s.n::text, 12, '0'))::uuid, v.cafe_id, v.user_id, v.id,
       v.created_at, s.stars, s.coffee, s.atmosphere, s.service, s.tags, s.body,
       v.created_at, v.created_at
  from seeded s
  join visited v on v.id = ('b1000000-0000-4000-8000-' || lpad(s.n::text, 12, '0'))::uuid;

insert into public.review_replies (review_id, body, replied_by) values
  ('b2000000-0000-4000-8000-000000000003',
   'Sorry for the wait. There are two of us behind the counter on Saturdays now.',
   'e0000000-0000-4000-8000-000000000001');

-- This month's Lahore leaderboard (C4): eight invented people with XP. Omar and Nida tie, Omar
-- first. Hamza is hidden from boards. Hina has no XP. The XP has no visits behind it: local only.
insert into auth.users (
  instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  phone_change, phone_change_token, email_change_token_current, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000', ('e0000000-0000-4000-8000-00000000001' || n)::uuid,
       'authenticated', 'authenticated', '92300000011' || n, now(), now(), now(),
       '{"provider": "phone", "providers": ["phone"]}', '{}',
       '', '', '', '', '', '', '', ''
  from generate_series(6, 8) n;

update public.users u set display_name = v.name
  from (values
    ('e0000000-0000-4000-8000-000000000016'::uuid, 'Saad Mirza'),
    ('e0000000-0000-4000-8000-000000000017'::uuid, 'Laiba Anwar'),
    ('e0000000-0000-4000-8000-000000000018'::uuid, 'Danish Rizvi')
  ) v(id, name)
 where u.id = v.id;
update public.users set hidden_from_boards = true where id = 'e0000000-0000-4000-8000-000000000014';

with given as (
  insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, created_at)
  select ('e0000000-0000-4000-8000-00000000001' || n)::uuid, private.season_for('Lahore', now()), 'Lahore',
         xp, 'visit', 'seed-' || n, now() - make_interval(secs => 10 - n)
    from (values (1, 240), (2, 180), (3, 180), (4, 150), (5, 120), (6, 90), (7, 60), (8, 10)) t(n, xp)
  returning user_id, season_id, delta, created_at
)
insert into public.season_totals (user_id, season_id, xp, reached_at)
select user_id, season_id, delta, created_at from given;

-- This month's challenges in Lahore (C5), all invented. There are three live cafés here, so the
-- second one also needs Oakline Model Town set live to finish.
select private.season_for('Lahore', now());
insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select v.id::uuid, s.id, v.kind, v.params::jsonb, v.title, v.short_title, v.xp, s.starts_at, s.ends_at
  from public.seasons s
  cross join (values
    ('ca000000-0000-4000-8000-000000000001', 'neighbourhoods', '{"goal": 5}',
     'Visit cafés in 5 neighbourhoods this month', 'Visit cafés in 5 neighbourhoods', 150),
    ('ca000000-0000-4000-8000-000000000002', 'new_cafes', '{"goal": 4}',
     'Try 4 partner cafés you have not visited', 'Try 4 partner cafés you have not visited', 100),
    ('ca000000-0000-4000-8000-000000000003', 'early', '{"goal": 4, "before_minutes": 540}',
     'Check in before 9 am 4 times', 'Check in before 9 am 4 times', 80)
  ) v(id, kind, params, title, short_title, xp)
 where s.city = 'Lahore' and s.starts_at <= now() and s.ends_at > now();
