-- M3: the loyalty core. Visits, the punch and XP ledgers with their cached totals, rewards,
-- seasons and flags; the check-in pass check; and the counter functions that scan a pass,
-- record a visit, redeem a reward and undo a visit.
--
-- Every write to these tables happens in the security definer functions below, in one
-- transaction. No client role can insert, update or delete any of them.
--
-- The counter phone calls the staff_ functions as anon, authorised only by its shift token
-- (M2c). Errors by SQLSTATE:
--   CF003  the shift is not valid (from private.live_shift)
--   22023  drinks is missing or below 1
-- Everything else a barista can meet at the counter comes back as a status (see each function).
--
-- The check-in pass (shown as a QR on the customer's phone):
--   caffe1:<device_id>:<code>
-- device_id is the lowercase UUID that register_device returned; code is the RFC 6238 TOTP of
-- the device's secret: HMAC-SHA1, 6 digits, 30 second steps from the Unix epoch. The server
-- accepts the current step and one either side, for clock drift.

-- ---------------------------------------------------------------------------
-- Append-only guard for the ledgers. Corrections are new rows (undo). A row goes
-- only with its account: a delete cascading from users runs inside a foreign key trigger, so
-- pg_trigger_depth() is above 1 there and only there.
-- ---------------------------------------------------------------------------
create or replace function private.ledger_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = '55000';
end;
$$;

revoke all on function private.ledger_append_only() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- seasons: one calendar month (Asia/Karachi) per city. Created on demand by the first XP of
-- the month in that city.
-- ---------------------------------------------------------------------------
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  city text not null check (char_length(btrim(city)) between 1 and 60),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint seasons_city_starts_at_key unique (city, starts_at),
  check (ends_at > starts_at)
);

alter table public.seasons enable row level security;

-- ---------------------------------------------------------------------------
-- visits: the verified event. One per customer per pass code window, so a repeat scan of the
-- same code can never count twice. drinks may be 0 only for an event check-in (M9); until
-- events exist the functions require at least 1. An undone visit keeps its row (and its code
-- window stays used) with undone_at set; its punches, rewards and XP are reversed.
-- ---------------------------------------------------------------------------
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id),
  -- The staff member whose shift recorded it (D44).
  staff_id uuid not null references public.cafe_staff (id),
  -- The phone whose pass was scanned.
  device_id uuid references public.devices (id) on delete set null,
  drinks smallint not null check (drinks between 0 and 20),
  -- M9 adds the foreign key to events.
  event_id uuid,
  -- The pass's 30 second time step that was accepted.
  code_window bigint not null check (code_window > 0),
  created_at timestamptz not null default now(),
  -- Set by staff_undo_visit: when, and by which staff member's shift.
  undone_at timestamptz,
  undone_staff_id uuid references public.cafe_staff (id),
  constraint visits_user_id_code_window_key unique (user_id, code_window),
  constraint visits_drinks_need_event check (drinks > 0 or event_id is not null),
  constraint visits_undone_together check (
    (undone_at is null) = (undone_staff_id is null) and (undone_at is null or undone_at >= created_at)
  )
);

create index visits_user_cafe_created_idx on public.visits (user_id, cafe_id, created_at);
create index visits_cafe_created_idx on public.visits (cafe_id, created_at desc);

alter table public.visits enable row level security;

-- What staff_record_visit returned the first time, returned again for a repeat of the same
-- code window. Private: it is a response, not a record clients query.
create table private.visit_results (
  visit_id uuid primary key references public.visits (id) on delete cascade,
  result jsonb not null check (jsonb_typeof(result) = 'object')
);

alter table private.visit_results enable row level security;
revoke all on table private.visit_results from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- rewards: one per full card. Redeemable at any café of the brand (D48); the issuing café is
-- recorded too. Ready while redeemed_at and voided_at are null and expires_at is in the future.
-- Undoing the visit that filled the card voids it.
-- ---------------------------------------------------------------------------
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  brand_id uuid not null references public.brands (id),
  -- The café whose visit filled the card.
  cafe_id uuid not null references public.cafes (id),
  visit_id uuid references public.visits (id),
  -- The brand's reward text when the card filled, so a later change does not alter it.
  reward_text text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- Set by staff_redeem_reward: when, at which café, by which staff member's shift.
  redeemed_at timestamptz,
  redeemed_cafe_id uuid references public.cafes (id),
  redeemed_staff_id uuid references public.cafe_staff (id),
  -- Set when the visit that created it is undone.
  voided_at timestamptz,
  check (expires_at > created_at),
  constraint rewards_redeemed_together check (
    (redeemed_at is null) = (redeemed_cafe_id is null)
    and (redeemed_at is null) = (redeemed_staff_id is null)
  ),
  constraint rewards_redeemed_or_voided check (redeemed_at is null or voided_at is null)
);

create index rewards_user_brand_ready_idx on public.rewards (user_id, brand_id, expires_at)
  where redeemed_at is null and voided_at is null;
create index rewards_visit_idx on public.rewards (visit_id) where visit_id is not null;

alter table public.rewards enable row level security;

-- ---------------------------------------------------------------------------
-- punch_ledger: append-only, in the order written (id). One row per visit with +drinks, one
-- row of -slots for each card that filled (with its reward), and for an undone visit one
-- 'undo' row reversing each of its rows. cards.punches is the cached sum.
-- ---------------------------------------------------------------------------
create table public.punch_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  brand_id uuid not null references public.brands (id),
  cafe_id uuid not null references public.cafes (id),
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('visit', 'card_full', 'undo')),
  visit_id uuid references public.visits (id),
  reward_id uuid references public.rewards (id),
  staff_id uuid references public.cafe_staff (id),
  -- For an 'undo' row, the row it reverses. Each row can be reversed once.
  reverses bigint unique references public.punch_ledger (id),
  created_at timestamptz not null default now(),
  constraint punch_ledger_visit_adds check (reason <> 'visit' or (delta > 0 and visit_id is not null)),
  constraint punch_ledger_card_full_has_reward check (reason <> 'card_full' or (delta < 0 and reward_id is not null)),
  constraint punch_ledger_undo_reverses check ((reason = 'undo') = (reverses is not null))
);

create index punch_ledger_user_brand_idx on public.punch_ledger (user_id, brand_id);
create index punch_ledger_visit_idx on public.punch_ledger (visit_id) where visit_id is not null;

alter table public.punch_ledger enable row level security;

create trigger punch_ledger_append_only
  before update or delete on public.punch_ledger
  for each row execute function private.ledger_append_only();

-- ---------------------------------------------------------------------------
-- cards: one per customer per brand; a chain's locations share it. punches is the cached sum
-- of punch_ledger, always below the brand's slots after a visit.
-- ---------------------------------------------------------------------------
create table public.cards (
  user_id uuid not null references public.users (id) on delete cascade,
  brand_id uuid not null references public.brands (id),
  punches integer not null default 0 check (punches >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, brand_id)
);

alter table public.cards enable row level security;

-- ---------------------------------------------------------------------------
-- xp_ledger: append-only, never spent. Unique on (source, source_id), so each award is written
-- once however often the request is retried.
--   visit        source_id = the visit id      10 per drink that counts today
--   first_visit  source_id = the visit id      40 for a customer's first live visit to a café
--   undo         source_id = the reversed row's id   minus that row, when its visit is undone
-- A first-visit bonus is paid only when the customer has no other live visit at the café, under
-- the per-customer lock, so it is paid once unless that visit is undone, which takes it back.
-- season_totals is the cached sum per customer per season.
-- ---------------------------------------------------------------------------
create table public.xp_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id),
  city text not null,
  delta integer not null check (delta <> 0),
  source text not null check (source in ('visit', 'first_visit', 'undo')),
  source_id text not null check (char_length(source_id) between 1 and 200),
  cafe_id uuid references public.cafes (id),
  visit_id uuid references public.visits (id),
  created_at timestamptz not null default now(),
  constraint xp_ledger_source_key unique (source, source_id)
);

create index xp_ledger_user_season_idx on public.xp_ledger (user_id, season_id);
create index xp_ledger_visit_idx on public.xp_ledger (visit_id) where visit_id is not null;

alter table public.xp_ledger enable row level security;

create trigger xp_ledger_append_only
  before update or delete on public.xp_ledger
  for each row execute function private.ledger_append_only();

-- Ties go to whoever reached the total first, so reached_at moves only when xp grows.
create table public.season_totals (
  user_id uuid not null references public.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id),
  xp integer not null default 0 check (xp >= 0),
  reached_at timestamptz not null default now(),
  primary key (user_id, season_id)
);

create index season_totals_board_idx on public.season_totals (season_id, xp desc, reached_at);

alter table public.season_totals enable row level security;

-- ---------------------------------------------------------------------------
-- flags: patterns for the Caffe team to look at (admin queue, M12).
--   large_order  a visit of more than 10 drinks (D23)
-- ---------------------------------------------------------------------------
create table public.flags (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('large_order')),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  cafe_id uuid references public.cafes (id),
  user_id uuid references public.users (id) on delete set null,
  staff_id uuid references public.cafe_staff (id),
  visit_id uuid references public.visits (id) on delete set null,
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object'),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.users (id) on delete set null
);

create index flags_open_idx on public.flags (created_at desc) where status = 'open';

alter table public.flags enable row level security;

-- ---------------------------------------------------------------------------
-- Grants and row-level security. Clients only read; every write goes through the functions.
-- ---------------------------------------------------------------------------
revoke all on table public.seasons, public.visits, public.rewards, public.punch_ledger,
  public.cards, public.xp_ledger, public.season_totals, public.flags from anon, authenticated;
revoke all on sequence public.punch_ledger_id_seq, public.xp_ledger_id_seq from anon, authenticated;

grant all on table public.seasons, public.visits, public.rewards, public.punch_ledger,
  public.cards, public.xp_ledger, public.season_totals, public.flags to service_role;

grant select on table public.seasons to anon, authenticated;
grant select on table public.visits, public.rewards, public.punch_ledger, public.cards,
  public.xp_ledger, public.season_totals, public.flags to authenticated;

create policy "seasons: anyone reads"
  on public.seasons for select to anon, authenticated
  using (true);

create policy "visits: read own"
  on public.visits for select to authenticated
  using (user_id = (select auth.uid()));
create policy "visits: staff read their café's"
  on public.visits for select to authenticated
  using (cafe_id in (select public.staff_cafe_ids()));
create policy "visits: admins read all"
  on public.visits for select to authenticated
  using ((select public.is_admin()));

create policy "rewards: read own"
  on public.rewards for select to authenticated
  using (user_id = (select auth.uid()));
create policy "rewards: admins read all"
  on public.rewards for select to authenticated
  using ((select public.is_admin()));

create policy "punch_ledger: read own"
  on public.punch_ledger for select to authenticated
  using (user_id = (select auth.uid()));
create policy "punch_ledger: admins read all"
  on public.punch_ledger for select to authenticated
  using ((select public.is_admin()));

create policy "cards: read own"
  on public.cards for select to authenticated
  using (user_id = (select auth.uid()));
create policy "cards: admins read all"
  on public.cards for select to authenticated
  using ((select public.is_admin()));

create policy "xp_ledger: read own"
  on public.xp_ledger for select to authenticated
  using (user_id = (select auth.uid()));
create policy "xp_ledger: admins read all"
  on public.xp_ledger for select to authenticated
  using ((select public.is_admin()));

create policy "season_totals: read own"
  on public.season_totals for select to authenticated
  using (user_id = (select auth.uid()));
create policy "season_totals: admins read all"
  on public.season_totals for select to authenticated
  using ((select public.is_admin()));

create policy "flags: admins read all"
  on public.flags for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- The pass (private helpers; no client can call them).
-- ---------------------------------------------------------------------------

-- RFC 6238 TOTP for one time step: HMAC-SHA1 of the step as 8 bytes big-endian, then RFC 4226
-- dynamic truncation to p_digits digits.
create or replace function private.totp_code(p_secret bytea, p_step bigint, p_digits integer default 6)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_mac bytea;
  v_offset integer;
  v_bin bigint;
begin
  if p_digits not between 6 and 8 then
    raise exception 'a code has 6 to 8 digits' using errcode = '22023';
  end if;
  v_mac := extensions.hmac(int8send(p_step), p_secret, 'sha1');
  v_offset := get_byte(v_mac, 19) & 15;
  v_bin := ((get_byte(v_mac, v_offset) & 127)::bigint << 24)
         | (get_byte(v_mac, v_offset + 1)::bigint << 16)
         | (get_byte(v_mac, v_offset + 2)::bigint << 8)
         | get_byte(v_mac, v_offset + 3)::bigint;
  return lpad((v_bin % (10 ^ p_digits)::bigint)::text, p_digits, '0');
end;
$$;

-- The 30 second step a moment falls in.
create or replace function private.code_window(p_at timestamptz)
returns bigint
language sql
immutable
strict
set search_path = ''
as $$
  select floor(extract(epoch from p_at) / 30)::bigint
$$;

-- Checks a scanned pass. On success: device_id, user_id and the accepted code_window, with
-- problem null. Otherwise problem says why and user_id and code_window are null:
--   format  not a Caffe pass
--   device  unknown or revoked device (signed out, or a pass from an old phone)
--   code    the code is not one of the three accepted windows (an old screenshot)
create or replace function private.verify_pass(p_payload text)
returns table (device_id uuid, user_id uuid, code_window bigint, problem text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_parts text[];
  v_device uuid;
  v_user uuid;
  v_secret bytea;
  v_now bigint := private.code_window(now());
  v_step bigint;
begin
  v_parts := regexp_match(
    btrim(coalesce(p_payload, '')),
    '^caffe1:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):([0-9]{6})$'
  );
  if v_parts is null then
    return query select null::uuid, null::uuid, null::bigint, 'format'::text;
    return;
  end if;
  v_device := v_parts[1]::uuid;

  select d.user_id, s.totp_secret into v_user, v_secret
    from public.devices d
    join private.device_secrets s on s.device_id = d.id
   where d.id = v_device
     and d.revoked_at is null;
  if not found then
    return query select v_device, null::uuid, null::bigint, 'device'::text;
    return;
  end if;

  -- Current step first, so the window recorded is the right one if two steps share a code.
  foreach v_step in array array[v_now, v_now - 1, v_now + 1] loop
    if private.totp_code(v_secret, v_step) = v_parts[2] then
      return query select v_device, v_user, v_step, null::text;
      return;
    end if;
  end loop;

  return query select v_device, null::uuid, null::bigint, 'code'::text;
end;
$$;

-- The season for a city at a moment, created if it does not exist yet.
create or replace function private.season_for(p_city text, p_at timestamptz)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_month timestamp := date_trunc('month', p_at at time zone 'Asia/Karachi');
  v_starts timestamptz := v_month at time zone 'Asia/Karachi';
  v_id uuid;
begin
  insert into public.seasons (city, starts_at, ends_at)
  values (p_city, v_starts, (v_month + interval '1 month') at time zone 'Asia/Karachi')
  on conflict (city, starts_at) do nothing;
  select s.id into v_id from public.seasons s where s.city = p_city and s.starts_at = v_starts;
  return v_id;
end;
$$;

-- Current staff at any café of the brand, by their own account. They cannot earn on the
-- brand's shared card, at this location or another.
create or replace function private.is_brand_staff(p_user_id uuid, p_brand_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
      from public.cafe_staff s
      join public.cafes c on c.id = s.cafe_id
     where s.user_id = p_user_id
       and s.removed_at is null
       and c.brand_id = p_brand_id
  )
$$;

create or replace function private.customer_name(p_user_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((select u.display_name from public.users u where u.id = p_user_id), 'Caffe member')
$$;

-- A customer's card at a brand, as the staff screen shows it. Ready rewards are counted live,
-- so an expired one never shows.
create or replace function private.card_state(p_user_id uuid, p_brand_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'brand_id', b.id,
    'brand_name', b.name,
    'slots', b.card_slots,
    'reward_text', b.reward_text,
    'punches', coalesce((
      select c.punches from public.cards c where c.user_id = p_user_id and c.brand_id = b.id
    ), 0),
    'rewards_ready', (
      select count(*) from public.rewards r
       where r.user_id = p_user_id and r.brand_id = b.id
         and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
    ),
    'rewards', coalesce((
      select jsonb_agg(
               jsonb_build_object('id', r.id, 'reward_text', r.reward_text, 'expires_at', r.expires_at)
               order by r.expires_at, r.id)
        from public.rewards r
       where r.user_id = p_user_id and r.brand_id = b.id
         and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
    ), '[]'::jsonb)
  )
  from public.brands b
  where b.id = p_brand_id
$$;

revoke all on function private.totp_code(bytea, bigint, integer) from public, anon, authenticated;
revoke all on function private.code_window(timestamptz) from public, anon, authenticated;
revoke all on function private.verify_pass(text) from public, anon, authenticated;
revoke all on function private.season_for(text, timestamptz) from public, anon, authenticated;
revoke all on function private.is_brand_staff(uuid, uuid) from public, anon, authenticated;
revoke all on function private.customer_name(uuid) from public, anon, authenticated;
revoke all on function private.card_state(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The counter phone (no user session; authorised by the shift token).
-- ---------------------------------------------------------------------------

-- Scan a customer's pass. Writes nothing.
--   status 'ok'            customer, card, is_staff_here, already_recorded, max_drinks
--   status 'invalid_pass'  reason 'format', 'device' or 'code' (see private.verify_pass)
--   status 'code_used'     this code window was already recorded at another café
--   status 'undone'        this code window was a visit here that was undone: ask for the next code
-- is_staff_here is true for current staff of any café of this brand; recording refuses them.
-- already_recorded is true when this code window is already a visit here: recording returns
-- that first result again.
create or replace function public.staff_scan(p_shift_token text, p_payload text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_brand public.brands;
  v_cafe_id uuid;
  v_pass record;
  v_visit_cafe uuid;
  v_undone_at timestamptz;
begin
  v_shift := private.live_shift(p_shift_token);
  v_cafe_id := v_shift.cafe_id;
  select b.* into v_brand
    from public.brands b join public.cafes c on c.brand_id = b.id
   where c.id = v_cafe_id;

  select * into v_pass from private.verify_pass(p_payload);
  if v_pass.problem is not null then
    return jsonb_build_object('status', 'invalid_pass', 'reason', v_pass.problem);
  end if;

  select v.cafe_id, v.undone_at into v_visit_cafe, v_undone_at
    from public.visits v
   where v.user_id = v_pass.user_id and v.code_window = v_pass.code_window;
  if v_visit_cafe is not null and v_visit_cafe <> v_cafe_id then
    return jsonb_build_object('status', 'code_used');
  end if;
  if v_undone_at is not null then
    return jsonb_build_object('status', 'undone');
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'customer', jsonb_build_object('display_name', private.customer_name(v_pass.user_id)),
    'card', private.card_state(v_pass.user_id, v_brand.id),
    'is_staff_here', private.is_brand_staff(v_pass.user_id, v_brand.id),
    'already_recorded', v_visit_cafe is not null,
    'max_drinks', v_brand.max_drinks_per_scan
  );
end;
$$;

-- Record a visit: the visit, its punches and rewards, its XP and any flag, in one transaction.
--   status 'recorded'         repeat false, visit_id, customer, drinks, punches_added,
--                             rewards_created [{id, expires_at}], card (as staff_scan),
--                             xp_added, xp {drinks, first_visit}
--   status 'recorded' again   a repeat of a code window already recorded here returns the first
--                             result unchanged except repeat true; nothing is written
--   status 'invalid_pass'     reason 'format', 'device' or 'code'
--   status 'code_used'        this code window was already recorded at another café
--   status 'undone'           this code window was a visit here that was undone
--   status 'staff_here'       the customer is current staff of a café of this brand
--   status 'too_many_drinks'  more than the brand's max_drinks_per_scan, given as max_drinks
-- Refusals write nothing.
create or replace function public.staff_record_visit(p_shift_token text, p_payload text, p_drinks integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  c_xp_per_drink constant integer := 10;
  c_xp_drinks_per_day constant integer := 3;
  c_xp_checkins_per_day constant integer := 2;
  c_first_visit_xp constant integer := 40;
  c_reward_life constant interval := interval '90 days';
  c_flag_above constant integer := 10;
  v_shift private.staff_shifts;
  v_cafe public.cafes;
  v_brand public.brands;
  v_pass record;
  v_existing public.visits;
  v_visit_id uuid;
  v_punches integer;
  v_reward_id uuid;
  v_rewards jsonb := '[]'::jsonb;
  v_day_start timestamptz;
  v_prior_checkins integer;
  v_counted_drinks integer;
  v_xp_drinks integer := 0;
  v_xp_first integer := 0;
  v_season uuid;
  v_result jsonb;
begin
  v_shift := private.live_shift(p_shift_token);
  select c.* into v_cafe from public.cafes c where c.id = v_shift.cafe_id;
  select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

  if p_drinks is null or p_drinks < 1 then
    raise exception 'drinks must be at least 1' using errcode = '22023';
  end if;

  select * into v_pass from private.verify_pass(p_payload);
  if v_pass.problem is not null then
    return jsonb_build_object('status', 'invalid_pass', 'reason', v_pass.problem);
  end if;

  -- One visit at a time per customer, so the repeat check, the card and the daily XP caps
  -- below all see every earlier visit.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_pass.user_id::text));

  select v.* into v_existing
    from public.visits v
   where v.user_id = v_pass.user_id and v.code_window = v_pass.code_window;
  if found then
    if v_existing.cafe_id <> v_cafe.id then
      return jsonb_build_object('status', 'code_used');
    end if;
    if v_existing.undone_at is not null then
      return jsonb_build_object('status', 'undone');
    end if;
    return (select r.result from private.visit_results r where r.visit_id = v_existing.id)
      || jsonb_build_object('repeat', true);
  end if;

  if private.is_brand_staff(v_pass.user_id, v_brand.id) then
    return jsonb_build_object('status', 'staff_here');
  end if;

  if p_drinks > v_brand.max_drinks_per_scan then
    return jsonb_build_object('status', 'too_many_drinks', 'max_drinks', v_brand.max_drinks_per_scan);
  end if;

  -- The visit.
  insert into public.visits (user_id, cafe_id, staff_id, device_id, drinks, code_window)
  values (v_pass.user_id, v_cafe.id, v_shift.cafe_staff_id, v_pass.device_id, p_drinks, v_pass.code_window)
  returning id into v_visit_id;

  -- Punches: one per drink on the brand's card. Each full card becomes a reward and the rest
  -- carry on to a new card, so one big order can fill several.
  insert into public.cards (user_id, brand_id) values (v_pass.user_id, v_brand.id)
  on conflict (user_id, brand_id) do nothing;
  select c.punches into v_punches
    from public.cards c
   where c.user_id = v_pass.user_id and c.brand_id = v_brand.id
     for update;

  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id)
  values (v_pass.user_id, v_brand.id, v_cafe.id, p_drinks, 'visit', v_visit_id, v_shift.cafe_staff_id);
  v_punches := v_punches + p_drinks;

  while v_punches >= v_brand.card_slots loop
    insert into public.rewards (user_id, brand_id, cafe_id, visit_id, reward_text, expires_at)
    values (v_pass.user_id, v_brand.id, v_cafe.id, v_visit_id, v_brand.reward_text, now() + c_reward_life)
    returning id into v_reward_id;
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id)
    values (v_pass.user_id, v_brand.id, v_cafe.id, -v_brand.card_slots, 'card_full', v_visit_id,
            v_reward_id, v_shift.cafe_staff_id);
    v_rewards := v_rewards || jsonb_build_array(
      jsonb_build_object('id', v_reward_id, 'expires_at', now() + c_reward_life));
    v_punches := v_punches - v_brand.card_slots;
  end loop;

  update public.cards c
     set punches = v_punches, updated_at = now()
   where c.user_id = v_pass.user_id and c.brand_id = v_brand.id;

  -- XP. Per customer, per café, per Asia/Karachi day: only the first 2 check-ins earn, and
  -- across them only 3 drinks. Undone visits do not count.
  v_day_start := date_trunc('day', now() at time zone c_tz) at time zone c_tz;

  select count(*) into v_prior_checkins
    from public.visits v
   where v.user_id = v_pass.user_id and v.cafe_id = v_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null
     and v.id <> v_visit_id;

  select coalesce(sum(x.delta), 0) / c_xp_per_drink into v_counted_drinks
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit'
     and v.user_id = v_pass.user_id and v.cafe_id = v_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  if v_prior_checkins < c_xp_checkins_per_day then
    v_xp_drinks := greatest(0, least(p_drinks, c_xp_drinks_per_day - v_counted_drinks));
  end if;

  if v_xp_drinks > 0 then
    v_season := private.season_for(v_cafe.city, now());
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (v_pass.user_id, v_season, v_cafe.city, v_xp_drinks * c_xp_per_drink, 'visit',
            v_visit_id::text, v_cafe.id, v_visit_id);
  end if;

  -- First visit to this café: no other live visit there. An undone visit does not count, and
  -- its bonus was taken back with it.
  if not exists (
    select 1 from public.visits v
     where v.user_id = v_pass.user_id and v.cafe_id = v_cafe.id
       and v.undone_at is null and v.id <> v_visit_id
  ) then
    v_season := coalesce(v_season, private.season_for(v_cafe.city, now()));
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (v_pass.user_id, v_season, v_cafe.city, c_first_visit_xp, 'first_visit',
            v_visit_id::text, v_cafe.id, v_visit_id);
    v_xp_first := c_first_visit_xp;
  end if;

  if v_xp_drinks > 0 or v_xp_first > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (v_pass.user_id, v_season, v_xp_drinks * c_xp_per_drink + v_xp_first, now())
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = excluded.reached_at;
  end if;

  -- Trust.
  if p_drinks > c_flag_above then
    insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail)
    values ('large_order', v_cafe.id, v_pass.user_id, v_shift.cafe_staff_id, v_visit_id,
            jsonb_build_object('drinks', p_drinks));
  end if;

  v_result := jsonb_build_object(
    'status', 'recorded',
    'repeat', false,
    'visit_id', v_visit_id,
    'customer', jsonb_build_object('display_name', private.customer_name(v_pass.user_id)),
    'drinks', p_drinks,
    'punches_added', p_drinks,
    'rewards_created', v_rewards,
    'card', private.card_state(v_pass.user_id, v_brand.id),
    'xp_added', v_xp_drinks * c_xp_per_drink + v_xp_first,
    'xp', jsonb_build_object('drinks', v_xp_drinks * c_xp_per_drink, 'first_visit', v_xp_first)
  );

  insert into private.visit_results (visit_id, result) values (v_visit_id, v_result);
  return v_result;
end;
$$;

-- Redeem one of the customer's rewards at any café of its brand (D48). The customer shows their
-- pass, which proves they are at the counter; its code window is not used up, so the same scan
-- can then record drinks, which punch the new card. The free drink adds no punch and no XP.
--   status 'redeemed'           reward {id, reward_text, redeemed_at}, customer, card (after)
--   status 'invalid_pass'       reason 'format', 'device' or 'code'
--   status 'not_found'          no such reward, or it was voided when its visit was undone
--   status 'not_this_customer'  the reward belongs to someone else
--   status 'other_brand'        the reward is from another brand
--   status 'already_redeemed'   redeemed_at, cafe_id and cafe_name of the redemption
--   status 'expired'            expires_at
-- Refusals and repeats write nothing.
create or replace function public.staff_redeem_reward(p_shift_token text, p_payload text, p_reward_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_brand_id uuid;
  v_pass record;
  v_reward public.rewards;
begin
  v_shift := private.live_shift(p_shift_token);
  select c.brand_id into v_brand_id from public.cafes c where c.id = v_shift.cafe_id;

  select * into v_pass from private.verify_pass(p_payload);
  if v_pass.problem is not null then
    return jsonb_build_object('status', 'invalid_pass', 'reason', v_pass.problem);
  end if;

  -- The same per-customer lock as visits and undo.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_pass.user_id::text));

  select r.* into v_reward from public.rewards r where r.id = p_reward_id for update;
  if not found or v_reward.voided_at is not null then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_reward.user_id <> v_pass.user_id then
    return jsonb_build_object('status', 'not_this_customer');
  end if;
  if v_reward.brand_id <> v_brand_id then
    return jsonb_build_object('status', 'other_brand');
  end if;
  if v_reward.redeemed_at is not null then
    return jsonb_build_object(
      'status', 'already_redeemed',
      'redeemed_at', v_reward.redeemed_at,
      'cafe_id', v_reward.redeemed_cafe_id,
      'cafe_name', (select c.name from public.cafes c where c.id = v_reward.redeemed_cafe_id)
    );
  end if;
  if v_reward.expires_at <= now() then
    return jsonb_build_object('status', 'expired', 'expires_at', v_reward.expires_at);
  end if;

  update public.rewards r
     set redeemed_at = now(),
         redeemed_cafe_id = v_shift.cafe_id,
         redeemed_staff_id = v_shift.cafe_staff_id
   where r.id = v_reward.id;

  return jsonb_build_object(
    'status', 'redeemed',
    'reward', jsonb_build_object('id', v_reward.id, 'reward_text', v_reward.reward_text, 'redeemed_at', now()),
    'customer', jsonb_build_object('display_name', private.customer_name(v_pass.user_id)),
    'card', private.card_state(v_pass.user_id, v_reward.brand_id)
  );
end;
$$;

-- Undo a visit: one recorded at this shift's café at most 10 minutes ago, not undone yet, still
-- the customer's latest visit at the brand, and with none of its rewards redeemed. In one
-- transaction, new 'undo' rows reverse each of its punch and XP rows (the ledgers stay
-- append-only), its rewards are voided, the card and season totals are put back, and the visit
-- is marked undone. The customer is then exactly as if it never happened, for the daily XP
-- caps and a later first-visit bonus too. Its code window stays used, and any flag it raised
-- stays.
--   status 'undone'          visit_id, customer, punches_removed, rewards_voided [ids],
--                            xp_removed, card (after)
--   status 'not_found'       no such visit
--   status 'other_cafe'      it was recorded at another café
--   status 'already_undone'  undone_at
--   status 'too_late'        it was recorded more than 10 minutes ago
--   status 'not_latest'      the customer has a later visit at a café of this brand
--   status 'reward_used'     a reward it created has been redeemed
-- Refusals write nothing.
create or replace function public.staff_undo_visit(p_shift_token text, p_visit_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '10 minutes';
  v_shift private.staff_shifts;
  v_visit public.visits;
  v_brand_id uuid;
  v_latest uuid;
  v_net_punches integer;
  v_rewards jsonb;
  v_xp_removed integer;
  v_season uuid;
  v_xp integer;
begin
  v_shift := private.live_shift(p_shift_token);

  select v.* into v_visit from public.visits v where v.id = p_visit_id;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  -- The same per-customer lock as visits and redeem; then read the visit again under it.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_visit.user_id::text));
  select v.* into v_visit from public.visits v where v.id = p_visit_id for update;

  if v_visit.cafe_id <> v_shift.cafe_id then
    return jsonb_build_object('status', 'other_cafe');
  end if;
  if v_visit.undone_at is not null then
    return jsonb_build_object('status', 'already_undone', 'undone_at', v_visit.undone_at);
  end if;
  if v_visit.created_at < now() - c_undo_within then
    return jsonb_build_object('status', 'too_late');
  end if;

  -- The brand card it punched, and the latest live visit on that card, in ledger order.
  select p.brand_id into v_brand_id
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason = 'visit';
  select p.visit_id into v_latest
    from public.punch_ledger p
    join public.visits v on v.id = p.visit_id
   where p.user_id = v_visit.user_id and p.brand_id = v_brand_id
     and p.reason = 'visit' and v.undone_at is null
   order by p.id desc
   limit 1;
  if v_latest is distinct from v_visit.id then
    return jsonb_build_object('status', 'not_latest');
  end if;

  if exists (
    select 1 from public.rewards r where r.visit_id = v_visit.id and r.redeemed_at is not null
  ) then
    return jsonb_build_object('status', 'reward_used');
  end if;

  -- Punches: reverse each of its rows, then put the card back.
  select coalesce(sum(p.delta), 0) into v_net_punches
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason <> 'undo';
  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, reverses)
  select p.user_id, p.brand_id, p.cafe_id, -p.delta, 'undo', p.visit_id, p.reward_id, v_shift.cafe_staff_id, p.id
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason <> 'undo'
   order by p.id;
  update public.cards c
     set punches = c.punches - v_net_punches, updated_at = now()
   where c.user_id = v_visit.user_id and c.brand_id = v_brand_id;

  -- Rewards it created.
  with voided as (
    update public.rewards r set voided_at = now() where r.visit_id = v_visit.id returning r.id
  )
  select coalesce(jsonb_agg(voided.id order by voided.id), '[]'::jsonb) into v_rewards from voided;

  -- XP: reverse each of its rows, then each season total it touched. A total back at 0 goes,
  -- as if never reached; otherwise reached_at returns to the last XP that still stands.
  select coalesce(sum(x.delta), 0) into v_xp_removed
    from public.xp_ledger x
   where x.visit_id = v_visit.id and x.source <> 'undo';
  insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
  select x.user_id, x.season_id, x.city, -x.delta, 'undo', x.id::text, x.cafe_id, x.visit_id
    from public.xp_ledger x
   where x.visit_id = v_visit.id and x.source <> 'undo'
   order by x.id;

  for v_season in
    select distinct x.season_id from public.xp_ledger x where x.visit_id = v_visit.id
  loop
    select coalesce(sum(x.delta), 0) into v_xp
      from public.xp_ledger x
     where x.user_id = v_visit.user_id and x.season_id = v_season;
    if v_xp = 0 then
      delete from public.season_totals t where t.user_id = v_visit.user_id and t.season_id = v_season;
    else
      update public.season_totals t
         set xp = v_xp,
             reached_at = (
               select max(x.created_at)
                 from public.xp_ledger x
                where x.user_id = v_visit.user_id and x.season_id = v_season
                  and x.source <> 'undo'
                  and not exists (
                    select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text
                  )
             )
       where t.user_id = v_visit.user_id and t.season_id = v_season;
    end if;
  end loop;

  update public.visits v
     set undone_at = now(), undone_staff_id = v_shift.cafe_staff_id
   where v.id = v_visit.id;

  return jsonb_build_object(
    'status', 'undone',
    'visit_id', v_visit.id,
    'customer', jsonb_build_object('display_name', private.customer_name(v_visit.user_id)),
    'punches_removed', v_visit.drinks,
    'rewards_voided', v_rewards,
    'xp_removed', v_xp_removed,
    'card', private.card_state(v_visit.user_id, v_brand_id)
  );
end;
$$;

revoke all on function public.staff_scan(text, text) from public, anon, authenticated;
revoke all on function public.staff_record_visit(text, text, integer) from public, anon, authenticated;
revoke all on function public.staff_redeem_reward(text, text, uuid) from public, anon, authenticated;
revoke all on function public.staff_undo_visit(text, uuid) from public, anon, authenticated;
grant execute on function public.staff_scan(text, text) to anon, authenticated, service_role;
grant execute on function public.staff_record_visit(text, text, integer) to anon, authenticated, service_role;
grant execute on function public.staff_redeem_reward(text, text, uuid) to anon, authenticated, service_role;
grant execute on function public.staff_undo_visit(text, uuid) to anon, authenticated, service_role;
