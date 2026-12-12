-- Local development seed, applied by `supabase db reset`. Not pushed to hosted projects.
-- Every brand and café here is invented. None is a real Lahore business; the coordinates are
-- plausible points in the named neighbourhoods, not real addresses.
--
-- Staff at Grove Coffee (D44): one owner with their own account and two baristas who use only
-- the shared counter phone and a PIN. No admin is seeded; see supabase/README.md to make one.
-- Local PINs: Hina Saleem 1111, Bilal Ahmed 2222, Sana Javed 3333. Local only, never real.

insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  ('a0000000-0000-4000-8000-000000000001', 'Grove Coffee', 8, '8 punches = 1 free drink', 20),
  ('a0000000-0000-4000-8000-000000000002', 'Juniper', 6, '6 punches = 1 free drink', 20),
  ('a0000000-0000-4000-8000-000000000003', 'Oakline', 10, '10 punches = 1 free drink and a pastry', 12);

insert into public.cafes (id, brand_id, name, location, area, city, address, hours, status) values
  (
    'c0000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000001',
    'Grove Coffee',
    extensions.st_point(74.3436, 31.5117, 4326)::extensions.geography,
    'Gulberg III', 'Lahore', 'Example address, Gulberg III',
    '{"mon": [["08:00", "23:00"]], "tue": [["08:00", "23:00"]], "wed": [["08:00", "23:00"]],
      "thu": [["08:00", "23:00"]], "fri": [["08:00", "00:00"]], "sat": [["09:00", "00:00"]],
      "sun": [["09:00", "23:00"]]}',
    'live'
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
    'live'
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
    'live'
  ),
  (
    -- A second Oakline location that is not open yet, to show a draft café and a shared card.
    'c0000000-0000-4000-8000-000000000004',
    'a0000000-0000-4000-8000-000000000003',
    'Oakline Model Town',
    extensions.st_point(74.3256, 31.4834, 4326)::extensions.geography,
    'Model Town', 'Lahore', 'Example address, Model Town',
    '{}',
    'draft'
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
