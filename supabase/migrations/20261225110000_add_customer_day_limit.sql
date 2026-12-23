-- M12: at most 50 customers a day are added by phone number at one café (D117), by the date in
-- Lahore. It is a refusal like the others here, a status and not an error:
--   {"status": "day_limit", "max_customers": 50}
--
-- Every add of the day counts, also one undone since, because its message went out. A customer who
-- was already added today can be added again: they are not one more. It is checked here, before an
-- account is made or a message goes; staff_add_customer, which only ever follows, stays as it was.
--
-- Replaced, from 20261213160000_add_customer_by_phone.sql: public.staff_add_customer_check.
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
