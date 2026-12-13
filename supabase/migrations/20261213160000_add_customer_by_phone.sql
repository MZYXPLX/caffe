-- M3 step 3: add a customer by phone at the counter (spec: Flows, "Joining at the counter").
--
-- In staff mode the barista types the customer's +92 number and today's drinks. The edge
-- function staff-add-customer calls these functions with the service role, in this order:
--   1. staff_add_customer_check: the shift, the number, staff_here, has_app and the drinks are
--      checked before anything is created.
--   2. If the number has no account, the function creates the auth user (admin API, phone not
--      confirmed); the auth trigger makes public.users.
--   3. staff_add_customer: the same checks again under the customer's lock, then the visit
--      through the same core as staff_record_visit, in one transaction. It also claims the day's
--      invite for this number and brand.
--   4. The function sends the invite, then staff_add_customer_invited records whether it went.
-- A customer who already has the app is refused (has_app): the barista scans their pass, since
-- the pass is the proof they are at the counter.

-- ---------------------------------------------------------------------------
-- visits: how the customer was identified.
-- ---------------------------------------------------------------------------
alter table public.visits
  add column method text not null default 'pass' check (method in ('pass', 'phone')),
  alter column code_window drop not null;

-- A pass visit has its code window. A phone visit has neither a code window nor a device.
alter table public.visits
  add constraint visits_method_fields check (
    case method
      when 'pass' then code_window is not null
      else code_window is null and device_id is null
    end
  );

comment on column public.visits.method is
  'pass: the customer''s check-in pass was scanned. phone: staff added them by number at the counter.';

-- ---------------------------------------------------------------------------
-- The counter phone's request id for an add, so a retry returns the first result.
-- Scoped to the café: another café's ids never match.
-- ---------------------------------------------------------------------------
create table private.add_customer_requests (
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  request_id uuid not null,
  visit_id uuid not null unique references public.visits (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (cafe_id, request_id)
);

alter table private.add_customer_requests enable row level security;
revoke all on table private.add_customer_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Card invites: at most one message per number per brand per Asia/Karachi day. The add claims
-- the day's row ('sending') before the message goes; the function then marks it 'sent' or
-- 'failed'. A failed send sent nothing, so a later add that day may try again.
-- ---------------------------------------------------------------------------
create table private.card_invites (
  phone text not null check (phone ~ '^\+923[0-9]{9}$'),
  brand_id uuid not null references public.brands (id) on delete cascade,
  day date not null,
  visit_id uuid references public.visits (id) on delete set null,
  status text not null check (status in ('sending', 'sent', 'failed')),
  -- The channel that delivered it: 'whatsapp', an SMS gateway's name, or 'log' locally.
  channel text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (phone, brand_id, day)
);

create index card_invites_visit_idx on private.card_invites (visit_id);

alter table private.card_invites enable row level security;
revoke all on table private.card_invites from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers.
-- ---------------------------------------------------------------------------

-- A Pakistani mobile number as typed at the counter, as E.164 (+923001234567), or null.
-- Takes +92, 0092 or 92, then an optional 0, then the 10 digits from the 3; spaces, dashes,
-- dots and brackets are ignored. The staff-add-customer function applies the same rule.
create or replace function private.pk_mobile(p_raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select '+92' || (regexp_match(
    regexp_replace(coalesce(p_raw, ''), '[\s().-]', '', 'g'),
    '^(?:\+92|0092|92)?0?(3[0-9]{9})$'
  ))[1]
$$;

-- Why an add by phone is refused for this customer, or null. Staff first, then the app.
create or replace function private.add_customer_refusal(p_user_id uuid, p_brand public.brands, p_drinks integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when p_user_id is not null and private.is_brand_staff(p_user_id, p_brand.id)
      then jsonb_build_object('status', 'staff_here')
    when p_user_id is not null and exists (
      select 1 from public.devices d where d.user_id = p_user_id and d.revoked_at is null
    )
      then jsonb_build_object('status', 'has_app')
    when p_drinks > p_brand.max_drinks_per_scan
      then jsonb_build_object('status', 'too_many_drinks', 'max_drinks', p_brand.max_drinks_per_scan)
  end
$$;

-- The first result of an add with this request id at this café, marked as a repeat; or
-- {"status":"undone"} if that visit was undone since; or null if the id is new.
create or replace function private.add_customer_repeat(p_cafe_id uuid, p_request_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when v.undone_at is not null then jsonb_build_object('status', 'undone')
    else r.result || jsonb_build_object('repeat', true)
  end
    from private.add_customer_requests q
    join public.visits v on v.id = q.visit_id
    join private.visit_results r on r.visit_id = q.visit_id
   where q.cafe_id = p_cafe_id and q.request_id = p_request_id
$$;

-- The visit and everything it earns: punches and rewards on the brand's card, XP with its daily
-- caps and first-visit bonus, and the large-order flag. The caller has checked the customer and
-- the drinks and holds the customer's visit lock. Returns the 'recorded' result; the caller
-- stores it in private.visit_results.
create or replace function private.record_visit_core(
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_method text,
  p_device_id uuid,
  p_code_window bigint,
  p_drinks integer
)
returns jsonb
language plpgsql
volatile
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
begin
  -- The visit.
  insert into public.visits (user_id, cafe_id, staff_id, device_id, drinks, method, code_window)
  values (p_user_id, p_cafe.id, p_staff_id, p_device_id, p_drinks, p_method, p_code_window)
  returning id into v_visit_id;

  -- Punches: one per drink on the brand's card. Each full card becomes a reward and the rest
  -- carry on to a new card, so one big order can fill several.
  insert into public.cards (user_id, brand_id) values (p_user_id, p_brand.id)
  on conflict (user_id, brand_id) do nothing;
  select c.punches into v_punches
    from public.cards c
   where c.user_id = p_user_id and c.brand_id = p_brand.id
     for update;

  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id)
  values (p_user_id, p_brand.id, p_cafe.id, p_drinks, 'visit', v_visit_id, p_staff_id);
  v_punches := v_punches + p_drinks;

  while v_punches >= p_brand.card_slots loop
    insert into public.rewards (user_id, brand_id, cafe_id, visit_id, reward_text, expires_at)
    values (p_user_id, p_brand.id, p_cafe.id, v_visit_id, p_brand.reward_text, now() + c_reward_life)
    returning id into v_reward_id;
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id)
    values (p_user_id, p_brand.id, p_cafe.id, -p_brand.card_slots, 'card_full', v_visit_id,
            v_reward_id, p_staff_id);
    v_rewards := v_rewards || jsonb_build_array(
      jsonb_build_object('id', v_reward_id, 'expires_at', now() + c_reward_life));
    v_punches := v_punches - p_brand.card_slots;
  end loop;

  update public.cards c
     set punches = v_punches, updated_at = now()
   where c.user_id = p_user_id and c.brand_id = p_brand.id;

  -- XP. Per customer, per café, per Asia/Karachi day: only the first 2 check-ins earn, and
  -- across them only 3 drinks. Undone visits do not count.
  v_day_start := date_trunc('day', now() at time zone c_tz) at time zone c_tz;

  select count(*) into v_prior_checkins
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null
     and v.id <> v_visit_id;

  select coalesce(sum(x.delta), 0) / c_xp_per_drink into v_counted_drinks
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit'
     and v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  if v_prior_checkins < c_xp_checkins_per_day then
    v_xp_drinks := greatest(0, least(p_drinks, c_xp_drinks_per_day - v_counted_drinks));
  end if;

  if v_xp_drinks > 0 then
    v_season := private.season_for(p_cafe.city, now());
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (p_user_id, v_season, p_cafe.city, v_xp_drinks * c_xp_per_drink, 'visit',
            v_visit_id::text, p_cafe.id, v_visit_id);
  end if;

  -- First visit to this café: no other live visit there. An undone visit does not count, and
  -- its bonus was taken back with it.
  if not exists (
    select 1 from public.visits v
     where v.user_id = p_user_id and v.cafe_id = p_cafe.id
       and v.undone_at is null and v.id <> v_visit_id
  ) then
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (p_user_id, v_season, p_cafe.city, c_first_visit_xp, 'first_visit',
            v_visit_id::text, p_cafe.id, v_visit_id);
    v_xp_first := c_first_visit_xp;
  end if;

  if v_xp_drinks > 0 or v_xp_first > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp_drinks * c_xp_per_drink + v_xp_first, now())
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = excluded.reached_at;
  end if;

  -- Trust.
  if p_drinks > c_flag_above then
    insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail)
    values ('large_order', p_cafe.id, p_user_id, p_staff_id, v_visit_id,
            jsonb_build_object('drinks', p_drinks));
  end if;

  return jsonb_build_object(
    'status', 'recorded',
    'repeat', false,
    'visit_id', v_visit_id,
    'customer', jsonb_build_object('display_name', private.customer_name(p_user_id)),
    'drinks', p_drinks,
    'punches_added', p_drinks,
    'rewards_created', v_rewards,
    'card', private.card_state(p_user_id, p_brand.id),
    'xp_added', v_xp_drinks * c_xp_per_drink + v_xp_first,
    'xp', jsonb_build_object('drinks', v_xp_drinks * c_xp_per_drink, 'first_visit', v_xp_first)
  );
end;
$$;

revoke all on function private.pk_mobile(text) from public, anon, authenticated;
revoke all on function private.add_customer_refusal(uuid, public.brands, integer) from public, anon, authenticated;
revoke all on function private.add_customer_repeat(uuid, uuid) from public, anon, authenticated;
revoke all on function private.record_visit_core(public.cafes, public.brands, uuid, uuid, text, uuid, bigint, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- staff_record_visit, now through the shared core. Behaviour and results are unchanged.
-- ---------------------------------------------------------------------------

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
  v_shift private.staff_shifts;
  v_cafe public.cafes;
  v_brand public.brands;
  v_pass record;
  v_existing public.visits;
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
  -- all see every earlier visit.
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

  v_result := private.record_visit_core(v_cafe, v_brand, v_shift.cafe_staff_id, v_pass.user_id,
                                        'pass', v_pass.device_id, v_pass.code_window, p_drinks);
  insert into private.visit_results (visit_id, result)
  values ((v_result ->> 'visit_id')::uuid, v_result);
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Add a customer by phone. Called only by the staff-add-customer edge function (service role);
-- the counter phone calls the function, never these.
-- ---------------------------------------------------------------------------

-- Step 1: check before anything is created. Writes nothing.
--   status 'ok'               user_id (null when the number has no account yet), phone (E.164)
--   any status of staff_add_customer below except 'added' as a first result
-- A repeat of a request id returns the first result, as staff_add_customer does.
create or replace function public.staff_add_customer_check(
  p_shift_token text,
  p_phone text,
  p_drinks integer,
  p_request_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_brand public.brands;
  v_phone text;
  v_user_id uuid;
  v_result jsonb;
begin
  v_shift := private.live_shift(p_shift_token);
  if p_drinks is null or p_drinks < 1 then
    raise exception 'drinks must be at least 1' using errcode = '22023';
  end if;
  if p_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;
  select b.* into v_brand
    from public.brands b join public.cafes c on c.brand_id = b.id
   where c.id = v_shift.cafe_id;

  v_result := private.add_customer_repeat(v_shift.cafe_id, p_request_id);
  if v_result is not null then
    return v_result;
  end if;

  v_phone := private.pk_mobile(p_phone);
  if v_phone is null then
    return jsonb_build_object('status', 'invalid_phone');
  end if;

  select u.id into v_user_id from public.users u where u.phone = v_phone;

  v_result := private.add_customer_refusal(v_user_id, v_brand, p_drinks);
  if v_result is not null then
    return v_result;
  end if;

  return jsonb_build_object('status', 'ok', 'user_id', v_user_id, 'phone', v_phone);
end;
$$;

-- Step 3: record the visit for the number's account, which must exist by now (P0002 if not).
-- Returns {result, invite_due, brand_name, phone}. result is what the counter phone gets:
--   status 'added'            repeat false, visit_id, customer {phone}, drinks, punches_added,
--                             rewards_created, card, xp_added, xp {drinks, first_visit},
--                             invite_sent (false until staff_add_customer_invited says otherwise)
--   status 'added' again      a repeat of the request id at this café: the first result with
--                             repeat true; nothing is written
--   status 'undone'           a repeat whose visit was undone since
--   status 'invalid_phone'    not a Pakistani mobile number
--   status 'staff_here'       the number is current staff of a café of this brand
--   status 'has_app'          the number's account is signed in on a phone: scan their pass
--   status 'too_many_drinks'  more than the brand's max_drinks_per_scan, given as max_drinks
-- invite_due is true when this add claimed the day's invite for the number and brand.
-- Refusals and repeats write nothing.
create or replace function public.staff_add_customer(
  p_shift_token text,
  p_phone text,
  p_drinks integer,
  p_request_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_cafe public.cafes;
  v_brand public.brands;
  v_phone text;
  v_user_id uuid;
  v_result jsonb;
  v_visit_id uuid;
  v_invite_due boolean;
begin
  v_shift := private.live_shift(p_shift_token);
  if p_drinks is null or p_drinks < 1 then
    raise exception 'drinks must be at least 1' using errcode = '22023';
  end if;
  if p_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;
  select c.* into v_cafe from public.cafes c where c.id = v_shift.cafe_id;
  select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

  v_result := private.add_customer_repeat(v_cafe.id, p_request_id);
  if v_result is not null then
    return jsonb_build_object('result', v_result, 'invite_due', false);
  end if;

  v_phone := private.pk_mobile(p_phone);
  if v_phone is null then
    return jsonb_build_object('result', jsonb_build_object('status', 'invalid_phone'), 'invite_due', false);
  end if;

  select u.id into v_user_id from public.users u where u.phone = v_phone;
  if v_user_id is null then
    raise exception 'no account for this number yet' using errcode = 'P0002';
  end if;

  -- The same lock as a scan, redeem or undo for this customer.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_user_id::text));

  -- Again under the lock: a retry of this request may have just finished.
  v_result := private.add_customer_repeat(v_cafe.id, p_request_id);
  if v_result is not null then
    return jsonb_build_object('result', v_result, 'invite_due', false);
  end if;

  v_result := private.add_customer_refusal(v_user_id, v_brand, p_drinks);
  if v_result is not null then
    return jsonb_build_object('result', v_result, 'invite_due', false);
  end if;

  v_result := private.record_visit_core(v_cafe, v_brand, v_shift.cafe_staff_id, v_user_id,
                                        'phone', null, null, p_drinks);
  v_visit_id := (v_result ->> 'visit_id')::uuid;

  -- The barista typed the number, so it is what the result shows, never the account's name.
  v_result := v_result || jsonb_build_object(
    'status', 'added',
    'customer', jsonb_build_object('phone', v_phone),
    'invite_sent', false
  );

  insert into private.add_customer_requests (cafe_id, request_id, visit_id)
  values (v_cafe.id, p_request_id, v_visit_id);
  insert into private.visit_results (visit_id, result) values (v_visit_id, v_result);

  -- The day's invite for this number and brand, unless one went out or is going out already.
  insert into private.card_invites as i (phone, brand_id, day, visit_id, status)
  values (v_phone, v_brand.id, (now() at time zone 'Asia/Karachi')::date, v_visit_id, 'sending')
  on conflict (phone, brand_id, day) do update
    set visit_id = excluded.visit_id, status = 'sending', channel = null, updated_at = now()
    where i.status = 'failed'
  returning true into v_invite_due;

  return jsonb_build_object(
    'result', v_result,
    'invite_due', coalesce(v_invite_due, false),
    'brand_name', v_brand.name,
    'phone', v_phone
  );
end;
$$;

-- Step 4: whether the invite for this visit went out, and by which channel. Returns the stored
-- result with invite_sent set, which a repeat of the request then returns too. Null when the
-- visit has no invite being sent.
create or replace function public.staff_add_customer_invited(p_visit_id uuid, p_sent boolean, p_channel text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  update private.card_invites i
     set status = case when p_sent then 'sent' else 'failed' end,
         channel = case when p_sent then p_channel end,
         updated_at = now()
   where i.visit_id = p_visit_id and i.status = 'sending';
  if not found then
    return null;
  end if;

  update private.visit_results r
     set result = r.result || jsonb_build_object('invite_sent', coalesce(p_sent, false))
   where r.visit_id = p_visit_id
  returning r.result into v_result;
  return v_result;
end;
$$;

revoke all on function public.staff_add_customer_check(text, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.staff_add_customer(text, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.staff_add_customer_invited(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.staff_add_customer_check(text, text, integer, uuid) to service_role;
grant execute on function public.staff_add_customer(text, text, integer, uuid) to service_role;
grant execute on function public.staff_add_customer_invited(uuid, boolean, text) to service_role;
