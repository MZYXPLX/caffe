-- M4 step 1: what the counter's scan result screen shows. staff_scan's 'ok' result gains
--   phone_masked    the customer's number with the middle hidden, "+92 300 ••• 4567", or null
--                   for an account with no number
--   member_since    when their card at this brand was made, or null with no card yet
--   xp_drinks_left  how many more drinks would still earn XP today at this café
--   first_visit     true with no live visit at this café, so recording pays the first-visit bonus
-- staff_scan still writes nothing, and every other status is as before.

-- How many drinks still earn XP today for this customer at this café, by the caps in
-- private.record_visit_core (20261213160000): per Asia/Karachi day only the first 2 live
-- check-ins earn, and across them only 3 drinks. Undone visits do not count. This only feeds
-- the counter's preview; record_visit_core is what pays. Change the two together:
-- 10_scan_preview.test.sql holds them to each other.
create or replace function private.xp_drinks_left(p_user_id uuid, p_cafe_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  with day as (
    select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi' as starts
  ),
  todays as (
    select v.id
      from public.visits v, day
     where v.user_id = p_user_id and v.cafe_id = p_cafe_id
       and v.created_at >= day.starts and v.created_at < day.starts + interval '1 day'
       and v.undone_at is null
  )
  select case
    when (select count(*) from todays) >= 2 then 0
    else greatest(0, 3 - (
      select coalesce(sum(x.delta), 0) / 10
        from public.xp_ledger x
       where x.source = 'visit' and x.visit_id in (select t.id from todays t)
    ))::integer
  end
$$;

revoke all on function private.xp_drinks_left(uuid, uuid) from public, anon, authenticated;

-- A +92 number with the middle hidden, as the counter shows it: +923001234567 becomes
-- "+92 300 ••• 4567". Null in, null out.
create or replace function private.mask_phone(p_phone text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select '+92 ' || substr(p_phone, 4, 3) || ' ••• ' || right(p_phone, 4)
$$;

revoke all on function private.mask_phone(text) from public, anon, authenticated;

-- Scan a customer's pass. Writes nothing.
--   status 'ok'            customer, card, is_staff_here, already_recorded, max_drinks,
--                          phone_masked, member_since, xp_drinks_left, first_visit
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
    'max_drinks', v_brand.max_drinks_per_scan,
    'phone_masked', (select private.mask_phone(u.phone) from public.users u where u.id = v_pass.user_id),
    'member_since', (
      select c.created_at from public.cards c
       where c.user_id = v_pass.user_id and c.brand_id = v_brand.id
    ),
    'xp_drinks_left', private.xp_drinks_left(v_pass.user_id, v_cafe_id),
    'first_visit', not exists (
      select 1 from public.visits v
       where v.user_id = v_pass.user_id and v.cafe_id = v_cafe_id and v.undone_at is null
    )
  );
end;
$$;
