-- What became of an Add or a Redeem whose answer never reached the counter phone.
--
-- The phone judged by the number of punches on the card. A punch that was added and then given to a friend left the
-- same number as before, so the barista read that it was not added, and added it again. The scan now says what is here:
--
--   last_visit         this customer's newest visit at this café in the last hour, not undone, with drinks: {at, drinks},
--                      or null. The phone holds it against the one of the scan before its try.
--   redeemed_rewards   the ids of their rewards that were redeemed at this café in the last hour. A reward that is
--                      neither here nor on the card went with its punches: undone, or shared.
--
-- Older apps pass over both. staff_scan_digits answers them too, because it goes through this function. The rest is the
-- function of 20270104140000_event_gaps.sql, unchanged; "create or replace" keeps who may call it.

create or replace function public.staff_scan(p_shift_token text, p_payload text)
returns jsonb
language plpgsql
-- A new secret can be written here, so the API must not give it a read-only transaction.
volatile
security definer
set search_path = ''
as $$
declare
  c_lately constant interval := interval '1 hour';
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
    'new_card_slots', v_brand.card_slots,
    'phone_masked', (select private.mask_phone(u.phone) from public.users u where u.id = v_pass.user_id),
    'member_since', (
      select c.created_at from public.cards c
       where c.user_id = v_pass.user_id and c.brand_id = v_brand.id
    ),
    'xp_drinks_left', private.xp_drinks_left(v_pass.user_id, v_cafe_id),
    'first_visit', not exists (
      select 1 from public.visits v
       where v.user_id = v_pass.user_id and v.cafe_id = v_cafe_id and v.undone_at is null
    ),
    -- What a counter phone whose last try got no answer goes by, and no older than that needs. Here only: the
    -- barista reads nothing of other cafés, nor of a visit of last week.
    'last_visit', (
      select jsonb_build_object('at', v.created_at, 'drinks', v.drinks)
        from public.visits v
       where v.user_id = v_pass.user_id and v.cafe_id = v_cafe_id
         and v.drinks > 0 and v.undone_at is null and v.created_at > now() - c_lately
       order by v.created_at desc limit 1
    ),
    'redeemed_rewards', coalesce((
      select jsonb_agg(r.id order by r.redeemed_at, r.id)
        from public.rewards r
       where r.user_id = v_pass.user_id and r.redeemed_cafe_id = v_cafe_id and r.redeemed_at > now() - c_lately
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id,
               -- One for women is not named over somebody who is not on its list.
               'title', case when h.shown then e.title end,
               'community_name', case when h.shown then m.name end,
               'starts_at', e.starts_at,
               'ends_at', e.ends_at,
               'going', (h.in_already or h.may) and exists (
                 select 1 from public.event_rsvps r
                  where r.event_id = e.id and r.user_id = v_pass.user_id and r.status = 'going'),
               'attended', h.in_already,
               'has_room', (h.in_already or h.may) and public.places_left(e) > 0,
               'perk', case when h.in_already or h.may then public.perk(e) else 'none' end,
               -- One reason for everybody this scan would not check in. Others at the counter can read it.
               'can_check_in', h.may and not h.in_already,
               'reason', case when not h.in_already and not h.may then 'not_on_list' end
             ) order by e.starts_at, e.id)
        from public.events e
        join public.communities m on m.id = e.community_id
        cross join lateral (
          select x.may, x.in_already, x.may or x.in_already or e.audience <> 'women' as shown
            from (select private.may_check_in(v_pass.user_id, e) as may, exists (
                           select 1 from public.event_attendance a
                            where a.event_id = e.id and a.user_id = v_pass.user_id) as in_already) x
        ) h
       where e.cafe_id = v_cafe_id
         and e.status = 'confirmed'
         and now() between private.event_opens_at(e) and e.ends_at
    ), '[]'::jsonb)
  );
end;
$$;
