-- The barista's scan at an event. A verified person who may come is checked in, inside the time of the
-- event, with a place or, when walk-ins are on, while there is room. Everybody else gets their punches
-- as usual, and the barista reads one reason, "not_on_list", whatever it is: the counter does not say
-- that somebody is not verified or is not a woman.
--
-- Replaced, otherwise as they were in their newest versions: staff_scan, staff_record_visit with an event
-- (event_full is gone), and the attendance in private.record_visit_core, whose arguments and other answers
-- are the same.

create function private.may_check_in(p_user uuid, p_event public.events)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.may_attend(p_user, p_event) and p_event.status = 'confirmed'
     and now() between private.event_opens_at(p_event) and p_event.ends_at
     and case (select r.status from public.event_rsvps r where r.event_id = p_event.id and r.user_id = p_user)
           when 'going' then true
           when 'declined' then false
           else p_event.walk_ins and public.places_left(p_event) > 0 end
$$;
revoke all on function private.may_check_in(uuid, public.events) from public, anon, authenticated;

create or replace function public.staff_scan(p_shift_token text, p_payload text)
returns jsonb
language plpgsql
-- A new secret can be written here, so the API must not give it a read-only transaction.
volatile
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
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id,
               'title', e.title,
               'community_name', m.name,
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
          select private.may_check_in(v_pass.user_id, e) as may, exists (
                   select 1 from public.event_attendance a
                    where a.event_id = e.id and a.user_id = v_pass.user_id) as in_already
        ) h
       where e.cafe_id = v_cafe_id
         and e.status = 'confirmed'
         and now() between private.event_opens_at(e) and e.ends_at
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.staff_record_visit(p_shift_token text, p_payload text, p_drinks integer, p_event_id uuid)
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
  v_event public.events;
  v_result jsonb;
begin
  v_shift := private.live_shift(p_shift_token);
  select c.* into v_cafe from public.cafes c where c.id = v_shift.cafe_id;
  select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

  if p_drinks is null or p_drinks < 0 or (p_drinks = 0 and p_event_id is null) then
    raise exception 'drinks must be at least 1' using errcode = '22023',
      hint = 'Only a scan for an event may have 0 drinks.';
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

  if p_event_id is not null then
    -- Locked, as rsvp_going does, so two people cannot take the last place.
    select e.* into v_event from public.events e
     where e.id = p_event_id and e.cafe_id = v_cafe.id
       for update;
    if not found then
      return jsonb_build_object('status', 'event_not_here');
    end if;
    if v_event.status <> 'confirmed' then
      return jsonb_build_object('status', 'event_not_confirmed');
    end if;
    if now() not between private.event_opens_at(v_event) and v_event.ends_at then
      return jsonb_build_object('status', 'event_outside_window',
        'opens_at', private.event_opens_at(v_event), 'ends_at', v_event.ends_at);
    end if;
    if exists (
      select 1 from public.event_attendance a
       where a.event_id = v_event.id and a.user_id = v_pass.user_id
    ) then
      if p_drinks = 0 then
        return jsonb_build_object('status', 'already_attended');
      end if;
    elsif p_drinks = 0 and not private.may_check_in(v_pass.user_id, v_event) then
      return jsonb_build_object('status', 'not_on_list');
    end if;
  end if;

  v_result := private.record_visit_core(v_cafe, v_brand, v_shift.cafe_staff_id, v_pass.user_id,
                                        'pass', v_pass.device_id, v_pass.code_window, p_drinks, p_event_id);
  insert into private.visit_results (visit_id, result)
  values ((v_result ->> 'visit_id')::uuid, v_result);
  return v_result;
end;
$$;

create or replace function private.record_visit_core(
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_method text,
  p_device_id uuid,
  p_code_window bigint,
  p_drinks integer,
  p_event_id uuid default null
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
  c_event_xp constant integer := 30;
  c_xp_events_per_day constant integer := 2;
  c_flag_above constant integer := 10;
  v_visit_id uuid;
  v_punches integer := 0;
  v_rewards jsonb := '[]'::jsonb;
  v_day_start timestamptz;
  v_prior_checkins integer;
  v_counted_drinks integer;
  v_xp_drinks integer := 0;
  v_xp_first integer := 0;
  v_xp_event integer := 0;
  v_xp_challenges integer := 0;
  v_challenges jsonb;
  v_xp_total integer;
  v_attends boolean := false;
  v_was_in boolean := false;
  v_no_xp_reason text;
  v_season uuid;
  v_result jsonb;
begin
  -- Only somebody this event may count, whom private.may_check_in lets in. For everybody else it is an
  -- ordinary visit, and the answer gives one reason for all of them.
  if p_event_id is not null then
    v_was_in := exists (
      select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p_user_id);
    v_attends := not v_was_in
      and exists (select 1 from public.events e where e.id = p_event_id and e.cafe_id = p_cafe.id
                     and private.may_check_in(p_user_id, e));
  end if;

  -- The visit.
  insert into public.visits (user_id, cafe_id, staff_id, device_id, drinks, method, code_window, event_id)
  values (p_user_id, p_cafe.id, p_staff_id, p_device_id, p_drinks, p_method, p_code_window,
          case when v_attends then p_event_id end)
  returning id into v_visit_id;

  -- Punches: one per drink on the brand's card, and the event's perk. No drinks, no card.
  if p_drinks > 0 then
    v_rewards := private.punch_card(p_user_id, p_brand, p_cafe.id, v_visit_id, p_staff_id, p_drinks, now());
    select sum(p.delta) into v_punches
      from public.punch_ledger p
     where p.visit_id = v_visit_id and p.reason in ('visit', 'event_perk');
  end if;

  -- XP for drinks. Per customer, per café, per Asia/Karachi day: only the first 2 check-ins with
  -- drinks earn, and across them only 3 drinks. Undone visits do not count.
  v_day_start := date_trunc('day', now() at time zone c_tz) at time zone c_tz;

  select count(*) into v_prior_checkins
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null
     and v.drinks > 0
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

  -- Attendance and its XP: once per event, at most 2 events per Asia/Karachi day at any café, and
  -- never for the community's own organisers and co-hosts. The host café's staff never get here:
  -- the visit itself is refused.
  if v_attends then
    insert into public.event_attendance (event_id, user_id, visit_id)
    values (p_event_id, p_user_id, v_visit_id);

    if exists (
      select 1
        from public.events e
        join public.community_roles r on r.community_id = e.community_id
       where e.id = p_event_id and r.user_id = p_user_id
    ) then
      v_no_xp_reason := 'organiser';
    elsif (
      select count(*)
        from public.xp_ledger x
        join public.visits v on v.id = x.visit_id
       where x.user_id = p_user_id and x.source = 'event'
         and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
         and v.undone_at is null
    ) >= c_xp_events_per_day then
      v_no_xp_reason := 'daily_limit';
    else
      v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
      select p_user_id, v_season, p_cafe.city, c_event_xp, 'event',
             concat_ws(':', p_event_id, p_user_id, count(*)), p_cafe.id, v_visit_id
        from public.xp_ledger x
        join public.xp_ledger u on u.source = 'undo' and u.source_id = x.id::text
       where x.user_id = p_user_id and x.source = 'event'
         and x.source_id like concat_ws(':', p_event_id, p_user_id, '%');
      v_xp_event := c_event_xp;
    end if;
  elsif p_event_id is not null then
    v_no_xp_reason := case when v_was_in then 'already_attended' else 'not_on_list' end;
  end if;

  -- Challenges this visit moves, and the XP of any it completes.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, now());
  if v_challenges <> '[]'::jsonb then
    select sum((c ->> 'xp')::integer) into v_xp_challenges from jsonb_array_elements(v_challenges) c;
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
  end if;

  v_xp_total := v_xp_drinks * c_xp_per_drink + v_xp_first + v_xp_event + v_xp_challenges;
  if v_xp_total > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp_total, now())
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

  v_result := jsonb_build_object(
    'status', 'recorded',
    'repeat', false,
    'visit_id', v_visit_id,
    'customer', jsonb_build_object('display_name', private.customer_name(p_user_id)),
    'drinks', p_drinks,
    'punches_added', v_punches,
    'rewards_created', v_rewards,
    'card', private.card_state(p_user_id, p_brand.id),
    'xp_added', v_xp_total,
    'xp', jsonb_build_object('drinks', v_xp_drinks * c_xp_per_drink, 'first_visit', v_xp_first)
  );
  if v_challenges <> '[]'::jsonb then
    v_result := jsonb_set(v_result, '{xp,challenges}', to_jsonb(v_xp_challenges))
      || jsonb_build_object('challenges', v_challenges);
  end if;
  if p_event_id is null then
    return v_result;
  end if;

  return jsonb_set(v_result, '{xp,event}', to_jsonb(v_xp_event)) || (
    select jsonb_build_object('event', jsonb_build_object(
             'id', e.id,
             'title', e.title,
             'community_name', m.name,
             'attendance', v_attends,
             'bonus_punches', v_punches - p_drinks,
             'xp', v_xp_event,
             'no_xp_reason', v_no_xp_reason))
      from public.events e
      join public.communities m on m.id = e.community_id
     where e.id = p_event_id
  );
end;
$$;
