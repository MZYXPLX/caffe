-- M4 step 1: what staff_scan adds for the counter's scan result screen (phone_masked,
-- member_since, xp_drinks_left, first_visit). The XP preview is held to what
-- staff_record_visit then pays, across the daily caps, the Asia/Karachi day, undo and a
-- chain's two cafés.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

create function pg_temp.keep(k text, v jsonb) returns void language sql as $$
  select set_config('caffe_test.' || k, v::text, true)
$$;
create function pg_temp.j(k text) returns jsonb language sql as $$
  select nullif(current_setting('caffe_test.' || k, true), '')::jsonb
$$;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('74000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.dev(n integer) returns uuid language sql immutable as $$
  select ('d7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.cafe(n integer) returns uuid language sql immutable as $$
  select ('c7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.staff(n integer) returns uuid language sql immutable as $$
  select ('f7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- The pass device n shows `step` windows from now (0 is the current window).
create function pg_temp.pass(n integer, step integer default 0) returns text language sql as $$
  select 'caffe1:' || s.device_id::text || ':'
         || private.totp_code(s.totp_secret, private.code_window(now()) + step)
    from private.device_secrets s
   where s.device_id = pg_temp.dev(n)
$$;
create function pg_temp.scan(tok text, n integer, step integer default 0) returns jsonb language sql as $$
  select public.staff_scan(tok, pg_temp.pass(n, step))
$$;
create function pg_temp.rec(tok text, n integer, drinks integer, step integer default 0)
returns jsonb language sql as $$
  select public.staff_record_visit(tok, pg_temp.pass(n, step), drinks)
$$;

-- Scans, then records `drinks` with the same code, and says whether the preview held: the drinks
-- XP is least(drinks, xp_drinks_left) x 10 and the bonus is 40 exactly when first_visit.
create function pg_temp.preview_holds(tok text, n integer, drinks integer, step integer default 0)
returns boolean language plpgsql as $$
declare
  v_scan jsonb := pg_temp.scan(tok, n, step);
  v_record jsonb := pg_temp.rec(tok, n, drinks, step);
begin
  return (v_record ->> 'status') = 'recorded'
    and (v_record -> 'xp' ->> 'drinks')::int = least(drinks, (v_scan ->> 'xp_drinks_left')::int) * 10
    and (v_record -> 'xp' ->> 'first_visit')::int =
        case when (v_scan ->> 'first_visit')::boolean then 40 else 0 end;
end;
$$;

create function pg_temp.day_start() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;

-- Fixtures: invented customers 1 to 12, each with one phone (device n). Brand 1 is a chain with
-- cafés 1 and 2.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230074000' || lpad(n::text, 2, '0') from generate_series(1, 12) n;
insert into public.devices (id, user_id, platform)
select pg_temp.dev(n), pg_temp.uid(n), 'android' from generate_series(1, 12) n;
insert into private.device_secrets (device_id, totp_secret)
select pg_temp.dev(n), extensions.gen_random_bytes(20) from generate_series(1, 12) n;

insert into public.brands (id, name, card_slots, reward_text, max_drinks_per_scan) values
  ('b7400000-0000-4000-8000-000000000001', 'Preview Chain', 6, '6 punches = 1 free drink', 20);
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.cafe(1), 'b7400000-0000-4000-8000-000000000001', 'Preview Gulberg',
   extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'Lahore', 'live'),
  (true, pg_temp.cafe(2), 'b7400000-0000-4000-8000-000000000001', 'Preview DHA',
   extensions.st_point(74.40, 31.46, 4326)::extensions.geography, 'DHA Phase 5', 'Lahore', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values
  (pg_temp.staff(1), pg_temp.cafe(1), 'Bilal', 'barista'),
  (pg_temp.staff(2), pg_temp.cafe(2), 'Kamran', 'barista');
insert into public.counter_devices (id, cafe_id) values
  ('e7400000-0000-4000-8000-000000000001', pg_temp.cafe(1)),
  ('e7400000-0000-4000-8000-000000000002', pg_temp.cafe(2));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at) values
  (private.secret_digest('tok-p1'), 'e7400000-0000-4000-8000-000000000001', pg_temp.cafe(1), pg_temp.staff(1), now(), now() + interval '12 hours'),
  (private.secret_digest('tok-p2'), 'e7400000-0000-4000-8000-000000000002', pg_temp.cafe(2), pg_temp.staff(2), now(), now() + interval '12 hours');

-- =============================================================================
-- Helpers are private
-- =============================================================================
select ok(not has_function_privilege('anon', 'private.xp_drinks_left(uuid, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.xp_drinks_left(uuid, uuid)', 'execute')
      and not has_function_privilege('anon', 'private.mask_phone(text)', 'execute')
      and not has_function_privilege('authenticated', 'private.mask_phone(text)', 'execute'),
  'no client role can call the preview helpers');
select is(private.mask_phone('+923001234567'), '+92 300 ••• 4567', 'the middle of the number is hidden');
select is(private.mask_phone(null), null, 'no number, no mask');

-- =============================================================================
-- A new customer
-- =============================================================================
select pg_temp.keep('s1', pg_temp.scan('tok-p1', 1));
select is(pg_temp.j('s1') ->> 'status', 'ok', 'scan: ok');
select is(pg_temp.j('s1') ->> 'phone_masked', '+92 300 ••• 0001', 'scan: the masked number');
select ok(position('+923007400001' in pg_temp.j('s1')::text) = 0
      and position('923007400001' in pg_temp.j('s1')::text) = 0,
  'scan: the full number is not in the answer');
select is(pg_temp.j('s1') -> 'member_since', 'null'::jsonb, 'scan: member_since is null with no card');
select is(pg_temp.j('s1') ->> 'xp_drinks_left', '3', 'scan: 3 drinks can earn XP');
select is(pg_temp.j('s1') ->> 'first_visit', 'true', 'scan: a first visit');

-- =============================================================================
-- After a visit
-- =============================================================================
select ok(pg_temp.preview_holds('tok-p1', 2, 1), 'preview: 1 drink on a first visit');
select pg_temp.keep('s2', pg_temp.scan('tok-p1', 2, 1));
select is(pg_temp.j('s2') ->> 'xp_drinks_left', '2', 'scan: 2 drinks left after 1');
select is(pg_temp.j('s2') ->> 'first_visit', 'false', 'scan: not a first visit any more');
select is((pg_temp.j('s2') ->> 'member_since')::timestamptz,
  (select c.created_at from public.cards c where c.user_id = pg_temp.uid(2)),
  'scan: member_since is when the card was made');

-- Two check-ins use up the café's day, even with drinks to spare.
select ok(pg_temp.preview_holds('tok-p1', 3, 1), 'preview: first check-in');
select ok(pg_temp.preview_holds('tok-p1', 3, 1, 1), 'preview: second check-in');
select is(pg_temp.scan('tok-p1', 3, -1) ->> 'xp_drinks_left', '0', 'scan: no XP left after 2 check-ins');
select ok(pg_temp.preview_holds('tok-p1', 3, 2, -1), 'preview: a third check-in earns nothing');

-- One big order uses up the drinks.
select ok(pg_temp.preview_holds('tok-p1', 4, 4), 'preview: 4 drinks at once');
select is(pg_temp.scan('tok-p1', 4, 1) ->> 'xp_drinks_left', '0', 'scan: no drinks left after 3 or more');

-- Partly used: the next order earns only the rest.
select ok(pg_temp.preview_holds('tok-p1', 5, 2), 'preview: 2 drinks');
select is(pg_temp.scan('tok-p1', 5, 1) ->> 'xp_drinks_left', '1', 'scan: 1 drink left after 2');
select ok(pg_temp.preview_holds('tok-p1', 5, 5, 1), 'preview: 5 drinks with 1 left');

-- =============================================================================
-- Yesterday (Asia/Karachi), undo, and the chain's other café
-- =============================================================================
insert into public.visits (id, user_id, cafe_id, staff_id, device_id, drinks, code_window, created_at) values
  ('a7400000-0000-4000-8000-000000000001', pg_temp.uid(6), pg_temp.cafe(1), pg_temp.staff(1), pg_temp.dev(6), 3, 2001, pg_temp.day_start() - interval '1 second');
insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
values (pg_temp.uid(6), private.season_for('Lahore', pg_temp.day_start() - interval '1 second'), 'Lahore', 30,
        'visit', 'a7400000-0000-4000-8000-000000000001', pg_temp.cafe(1), 'a7400000-0000-4000-8000-000000000001');
select ok(pg_temp.scan('tok-p1', 6) ->> 'xp_drinks_left' = '3'
      and pg_temp.scan('tok-p1', 6) ->> 'first_visit' = 'false',
  'scan: yesterday''s drinks do not count today, but the visit still does');

select pg_temp.keep('r7', pg_temp.rec('tok-p1', 7, 3));
select pg_temp.keep('u7', public.staff_undo_visit('tok-p1', (pg_temp.j('r7') ->> 'visit_id')::uuid));
select is(pg_temp.j('u7') ->> 'status', 'undone', 'undo: done');
select pg_temp.keep('s7', pg_temp.scan('tok-p1', 7, 1));
select ok(pg_temp.j('s7') ->> 'xp_drinks_left' = '3'
      and pg_temp.j('s7') ->> 'first_visit' = 'true'
      and pg_temp.j('s7') -> 'member_since' <> 'null'::jsonb,
  'scan: an undone visit does not count; the card it made stays');

select ok(pg_temp.preview_holds('tok-p1', 8, 3), 'preview: at the first café');
select pg_temp.keep('s8', pg_temp.scan('tok-p2', 8, 1));
select ok(pg_temp.j('s8') ->> 'xp_drinks_left' = '3' and pg_temp.j('s8') ->> 'first_visit' = 'true'
      and pg_temp.j('s8') -> 'member_since' <> 'null'::jsonb,
  'scan: the caps and first visit are per café; the card is the brand''s');

select * from finish();
rollback;
