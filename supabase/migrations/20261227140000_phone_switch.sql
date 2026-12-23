-- Adding a customer by phone number, and finding an organiser by one, behind the switch
-- private.sign_in_settings.phone_codes. The code stays; with the switch off each says so:
--   staff_add_customer_check, staff_add_customer   {"status": "phone_off"}, a refusal like their others
--   team_add_organiser                             CF100 phone_off
-- A repeat of a request from before still gets its first result. staff_add_customer_invited only notes
-- how a message went for a customer who was added, so it needs no check. Sign-up by phone is refused in
-- private.before_user_created, and the send-sms function asks sign_in_options before it sends.
--
-- Replaced, with nothing else changed: staff_add_customer_check (20261225110000),
-- staff_add_customer (20261213160000), team_add_organiser (20261224100000).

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
  c_max_customers constant integer := 50;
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
  if not private.phone_codes_on() then
    return jsonb_build_object('status', 'phone_off');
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

  if (select count(distinct v.user_id) >= c_max_customers
             and not coalesce(bool_or(v.user_id = v_user_id), false)
        from public.visits v
       where v.cafe_id = v_shift.cafe_id and v.method = 'phone'
         and v.created_at >= date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi') then
    return jsonb_build_object('status', 'day_limit', 'max_customers', c_max_customers);
  end if;

  return jsonb_build_object('status', 'ok', 'user_id', v_user_id, 'phone', v_phone);
end;
$$;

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
  if not private.phone_codes_on() then
    return jsonb_build_object('result', jsonb_build_object('status', 'phone_off'), 'invite_due', false);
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

create or replace function public.team_add_organiser(
  p_community_id uuid,
  p_phone text,
  p_role public.community_role,
  p_display_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  perform private.require_team();
  perform private.require_phone_codes();
  -- The same lock as the at most three trigger takes.
  perform 1 from public.communities c where c.id = p_community_id for update;
  if not found then
    raise exception 'no such community' using errcode = 'P0002', detail = 'not_found';
  end if;
  select u.id into v_user from public.users u where u.phone = p_phone;
  if not found then
    raise exception 'nobody has signed in with this number' using errcode = 'P0002', detail = 'no_account';
  end if;
  if exists (select 1 from public.community_roles r
              where r.community_id = p_community_id and r.user_id = v_user) then
    raise exception 'already runs this community' using errcode = '23505', detail = 'already_runs';
  end if;
  if (select count(*) from public.community_roles r where r.community_id = p_community_id) >= 3 then
    raise exception 'a community has at most three organisers and co-hosts'
      using errcode = '23514', detail = 'three_already';
  end if;

  insert into public.community_roles (community_id, user_id, role, display_name)
  values (p_community_id, v_user, p_role, btrim(p_display_name));
  insert into public.community_members (community_id, user_id)
  values (p_community_id, v_user)
  on conflict do nothing;
end;
$$;
