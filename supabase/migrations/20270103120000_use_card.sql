-- A customer scans a one-time card with their own phone. The visit goes through
-- private.record_visit_core, as a scan at the counter does: punches, XP with its limits, the first
-- visit, challenges and the large_order flag, in one transaction, with the barista who switched the
-- card on. No event is passed: attendance needs a barista's scan at the door.
--
--   status 'recorded'       what staff_record_visit answers, and cafe {id, name}. The same person again
--                           gets the first answer with repeat true, and nothing is written.
--   status 'undone'         they used it, and a barista took the visit back
--   status 'staff_here'     they work at a café of this brand. The card stays on.
--   status 'too_many_tries' 10 refused tries in the last hour; try_again_at
--   status 'not_a_card', 'not_on', 'used', 'over', 'withdrawn'   a refused try
-- All but not_a_card and too_many_tries have cafe. 42501: signed out, or the account is gone.
create function public.use_card(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_tries constant integer := 10;
  c_tries_within constant interval := interval '1 hour';
  -- The flag: this many cards of one barista, used by one person within this time.
  c_flag_cards constant integer := 3;
  c_flag_days constant integer := 7;
  v_user uuid := private.require_signed_in();
  v_card private.one_time_cards;
  v_cafe public.cafes;
  v_brand public.brands;
  v_about jsonb := '{}'::jsonb;
  v_status text;
  v_tried_at timestamptz;
  v_result jsonb;
begin
  -- The per-customer lock of visits, before the card's, so the card, the daily XP limits and the
  -- number of tries all see every earlier visit and try.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_user::text));
  if not exists (select 1 from public.users u where u.id = v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  -- Locked: of two people with one card, the second waits here and then finds it used.
  select c.* into v_card from private.one_time_cards c
   where c.code_hash = private.secret_digest(private.one_time_card_code(p_code))
     for update;
  if found then
    select c.* into v_cafe from public.cafes c where c.id = v_card.cafe_id;
    select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;
    v_about := jsonb_build_object('cafe', jsonb_build_object('id', v_cafe.id, 'name', v_cafe.name));

    if v_card.used_by = v_user then
      if exists (select 1 from public.visits v where v.id = v_card.visit_id and v.undone_at is not null) then
        return jsonb_build_object('status', 'undone') || v_about;
      end if;
      return (select r.result from private.visit_results r where r.visit_id = v_card.visit_id)
        || jsonb_build_object('repeat', true);
    end if;
  end if;

  select t.tried_at into v_tried_at
    from private.card_tries t
   where t.user_id = v_user and t.tried_at > now() - c_tries_within
   order by t.tried_at desc
  offset c_tries - 1 limit 1;
  if v_tried_at is not null then
    return jsonb_build_object('status', 'too_many_tries', 'try_again_at', v_tried_at + c_tries_within);
  end if;

  if v_card.id is null then
    v_status := 'not_a_card';
  elsif private.is_brand_staff(v_user, v_brand.id) then
    return jsonb_build_object('status', 'staff_here') || v_about;
  else
    v_status := private.one_time_card_state(v_card);
  end if;
  if v_status <> 'on' then
    delete from private.card_tries t where t.user_id = v_user and t.tried_at <= now() - c_tries_within;
    insert into private.card_tries (user_id) values (v_user);
    return jsonb_build_object('status', case when v_status in ('new', 'off') then 'not_on' else v_status end)
      || v_about;
  end if;

  v_result := private.record_visit_core(v_cafe, v_brand, v_card.staff_id, v_user, 'card', null, null,
                                        v_card.drinks) || v_about;
  update private.one_time_cards c
     set used_at = now(), used_by = v_user, visit_id = (v_result ->> 'visit_id')::uuid
   where c.id = v_card.id;
  insert into private.visit_results (visit_id, result)
  values ((v_result ->> 'visit_id')::uuid, v_result);

  -- Trust. After the team answers, only cards used since count.
  insert into public.flags (kind, cafe_id, user_id, staff_id, detail)
  select 'card_customer', v_cafe.id, v_user, v_card.staff_id,
         jsonb_build_object('cards', count(*), 'days', c_flag_days, 'drinks', sum(v.drinks))
    from private.one_time_cards c
    join public.visits v on v.id = c.visit_id
   where c.used_by = v_user and c.staff_id = v_card.staff_id
     and c.used_at > now() - make_interval(days => c_flag_days)
     and v.undone_at is null
     and not exists (select 1 from public.flags f
                      where f.kind = 'card_customer' and f.staff_id = c.staff_id and f.user_id = c.used_by
                        and f.resolved_at >= c.used_at)
  having count(*) >= c_flag_cards
  on conflict do nothing;

  return v_result;
end;
$$;

revoke all on function public.use_card(text) from public, anon, authenticated;
grant execute on function public.use_card(text) to authenticated, service_role;
