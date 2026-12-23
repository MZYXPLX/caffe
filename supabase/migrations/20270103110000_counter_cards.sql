-- One-time cards on the counter phone: look one up, switch it on, switch it off, and the list of cards
-- that are on or were used, where a barista finds the visit to undo with public.staff_undo_visit.
--
-- Called as anon with a shift token, like every staff_ function: CF003 when the shift has ended. What a
-- barista can meet at the counter is a status. 22023 (drinks): no drinks, or fewer than 1.

-- The card that was scanned. Changes nothing.
--   status 'ok'          card (private.one_time_card_item), and max_drinks for the stepper
--   status 'not_a_card'  not a one-time card
--   status 'other_cafe'  a card of another café, which includes the brand's others
create function public.staff_card(p_shift_token text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_card private.one_time_cards;
begin
  v_shift := private.live_shift(p_shift_token);
  select c.* into v_card from private.one_time_cards c
   where c.code_hash = private.secret_digest(private.one_time_card_code(p_code));
  if not found then
    return jsonb_build_object('status', 'not_a_card');
  elsif v_card.cafe_id <> v_shift.cafe_id then
    return jsonb_build_object('status', 'other_cafe');
  end if;
  return jsonb_build_object(
    'status', 'ok',
    'card', private.one_time_card_item(v_card),
    'max_drinks', (select b.max_drinks_per_scan
                     from public.brands b join public.cafes c on c.brand_id = b.id
                    where c.id = v_shift.cafe_id));
end;
$$;

-- Switches a card on. One that is on already takes the new drinks and the barista of this shift, so a
-- repeat of the same call changes nothing that matters.
--   status 'on'                         card
--   status 'too_many_drinks'            max_drinks
--   status 'used', 'over', 'withdrawn'  card: it is finished
--   status 'not_a_card', 'other_cafe'   as staff_card
create function public.staff_switch_on_card(p_shift_token text, p_code text, p_drinks integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- A bill is often paid just before closing, and the app may still have to be installed.
  c_at_least constant interval := interval '1 hour';
  v_shift private.staff_shifts;
  v_card private.one_time_cards;
  v_state text;
  v_max integer;
  v_hours jsonb;
begin
  v_shift := private.live_shift(p_shift_token);
  if p_drinks is null or p_drinks < 1 then
    perform private.refuse_event('22023', 'drinks', 'drinks must be at least 1');
  end if;

  select c.* into v_card from private.one_time_cards c
   where c.code_hash = private.secret_digest(private.one_time_card_code(p_code))
     for update;
  if not found then
    return jsonb_build_object('status', 'not_a_card');
  elsif v_card.cafe_id <> v_shift.cafe_id then
    return jsonb_build_object('status', 'other_cafe');
  end if;

  v_state := private.one_time_card_state(v_card);
  if v_state in ('used', 'over', 'withdrawn') then
    return jsonb_build_object('status', v_state, 'card', private.one_time_card_item(v_card));
  end if;

  select b.max_drinks_per_scan, c.hours into v_max, v_hours
    from public.cafes c join public.brands b on b.id = c.brand_id
   where c.id = v_shift.cafe_id;
  if p_drinks > v_max then
    return jsonb_build_object('status', 'too_many_drinks', 'max_drinks', v_max);
  end if;

  update private.one_time_cards c
     set drinks = p_drinks, staff_id = v_shift.cafe_staff_id, switched_on_at = now(),
         works_until = coalesce(c.works_until,
                                greatest(private.cafe_day_end(v_hours, now()), now() + c_at_least)),
         switched_off_at = null, switched_off_staff_id = null
   where c.id = v_card.id
  returning c.* into v_card;
  return jsonb_build_object('status', 'on', 'card', private.one_time_card_item(v_card));
end;
$$;

-- Switches a card off, by any barista on a shift at its café.
--   status 'off'                        card, also when it was off already
--   status 'not_on'                     card: it was never switched on
--   status 'used', 'over', 'withdrawn'  card
--   status 'not_found'                  no such card at this café
create function public.staff_switch_off_card(p_shift_token text, p_card_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_card private.one_time_cards;
  v_state text;
begin
  v_shift := private.live_shift(p_shift_token);
  select c.* into v_card from private.one_time_cards c
   where c.id = p_card_id and c.cafe_id = v_shift.cafe_id
     for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  v_state := private.one_time_card_state(v_card);
  if v_state = 'on' then
    update private.one_time_cards c
       set switched_off_at = now(), switched_off_staff_id = v_shift.cafe_staff_id
     where c.id = v_card.id
    returning c.* into v_card;
    v_state := 'off';
  end if;
  return jsonb_build_object('status', case v_state when 'new' then 'not_on' else v_state end,
                            'card', private.one_time_card_item(v_card));
end;
$$;

-- {on, used}: the café's cards that are on, and those used in the last 12 hours, the newest first.
create function public.staff_cards(p_shift_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_most constant integer := 100;
  v_shift private.staff_shifts;
begin
  v_shift := private.live_shift(p_shift_token);
  return jsonb_build_object(
    'on', (
      select coalesce(jsonb_agg(private.one_time_card_item(x) order by x.switched_on_at desc, x.number), '[]'::jsonb)
        from (select c.* from private.one_time_cards c
               where c.cafe_id = v_shift.cafe_id and c.used_at is null and c.works_until > now()
                 and private.one_time_card_state(c) = 'on'
               order by c.switched_on_at desc, c.number limit c_most) x),
    'used', (
      select coalesce(jsonb_agg(private.one_time_card_item(x) order by x.used_at desc, x.number), '[]'::jsonb)
        from (select c.* from private.one_time_cards c
               where c.cafe_id = v_shift.cafe_id and c.used_at > now() - interval '12 hours'
               order by c.used_at desc, c.number limit c_most) x));
end;
$$;

revoke all on function public.staff_card(text, text), public.staff_switch_on_card(text, text, integer),
  public.staff_switch_off_card(text, uuid), public.staff_cards(text) from public, anon, authenticated;
grant execute on function public.staff_card(text, text), public.staff_switch_on_card(text, text, integer),
  public.staff_switch_off_card(text, uuid), public.staff_cards(text) to anon, authenticated, service_role;
