-- The event perk works. A café's double punch for an event (private.event_perks, set by its owner)
-- is shown to everyone who can read the event and given at the scan.
--
-- The rule: the scan that marks someone at the event punches each of its drinks twice. Drinks on
-- any other scan, before or after, are punched once, as are those of someone who is not marked.
-- XP, the drinks allowed in one scan and the large_order flag all go by drinks, never by punches.
--
--   public.perk(event)  computed field of events, none or double_punch
--   punch_ledger        reason 'event_perk': the extra punches of a visit, a row of their own
--
-- Functions replaced here, each otherwise as it was: private.punch_card, private.record_visit_core,
-- public.staff_undo_visit, public.staff_scan, private.owner_week and private.organiser_event_item.
-- New fields in their answers:
--   staff_scan          events[].perk, and new_card_slots: the slots of the card after this one
--   staff_record_visit  event.bonus_punches, and rewards_created[].slots: those of the card it filled
--   organiser_events    perk

alter table public.punch_ledger
  drop constraint punch_ledger_reason_check,
  add constraint punch_ledger_reason_check
    check (reason in ('visit', 'event_perk', 'card_full', 'undo')),
  add constraint punch_ledger_perk_adds
    check (reason <> 'event_perk' or (delta > 0 and visit_id is not null));

-- What the host café gives people who come. A perk set by a café the event has since left gives
-- nothing. security definer, because event_perks is closed to clients; unnamed argument, as
-- going_count, so the generated types list it on the row.
create function public.perk(public.events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.perk
      from private.event_perks p
      join public.events e on e.id = p.event_id and e.cafe_id = p.cafe_id
     where p.event_id = ($1).id
  ), 'none')
$$;

revoke all on function public.perk(public.events) from public, anon;
grant execute on function public.perk(public.events) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The scan
-- ---------------------------------------------------------------------------

-- As in 20261223130000_card_keeps_slots.sql, with the perk of the event the visit marked. Returns
-- the rewards made, [{id, expires_at, slots}]; slots are those of the card that filled.
create or replace function private.punch_card(
  p_user_id uuid,
  p_brand public.brands,
  p_cafe_id uuid,
  p_visit_id uuid,
  p_staff_id uuid,
  p_drinks integer,
  p_at timestamptz,
  p_reward_key text default null
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_reward_life constant interval := interval '90 days';
  v_punches integer;
  v_slots integer;
  v_extra integer;
  v_reward_id uuid;
  v_rewards jsonb := '[]'::jsonb;
begin
  insert into public.cards (user_id, brand_id, created_at, updated_at)
  values (p_user_id, p_brand.id, p_at, p_at)
  on conflict (user_id, brand_id) do nothing;
  select c.punches, coalesce(c.slots, p_brand.card_slots) into v_punches, v_slots
    from public.cards c
   where c.user_id = p_user_id and c.brand_id = p_brand.id
     for update;

  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id, created_at)
  values (p_user_id, p_brand.id, p_cafe_id, p_drinks, 'visit', p_visit_id, p_staff_id, p_at);
  v_punches := v_punches + p_drinks;

  -- visits.event_id is set only on the visit that marked the attendance.
  select p_drinks into v_extra
    from public.visits v
    join public.events e on e.id = v.event_id
   where v.id = p_visit_id and public.perk(e) = 'double_punch';
  if v_extra > 0 then
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id, created_at)
    values (p_user_id, p_brand.id, p_cafe_id, v_extra, 'event_perk', p_visit_id, p_staff_id, p_at);
    v_punches := v_punches + v_extra;
  end if;

  while v_punches >= v_slots loop
    v_reward_id := case when p_reward_key is null then gen_random_uuid()
      else private.sample_uuid(p_reward_key || '/' || (jsonb_array_length(v_rewards) + 1)) end;
    insert into public.rewards (id, user_id, brand_id, cafe_id, visit_id, reward_text, created_at, expires_at)
    values (v_reward_id, p_user_id, p_brand.id, p_cafe_id, p_visit_id, p_brand.reward_text, p_at,
            p_at + c_reward_life);
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, created_at)
    values (p_user_id, p_brand.id, p_cafe_id, -v_slots, 'card_full', p_visit_id, v_reward_id, p_staff_id, p_at);
    v_rewards := v_rewards || jsonb_build_array(
      jsonb_build_object('id', v_reward_id, 'expires_at', p_at + c_reward_life, 'slots', v_slots));
    v_punches := v_punches - v_slots;
    v_slots := p_brand.card_slots;
  end loop;

  update public.cards c
     set punches = v_punches, slots = case when v_punches > 0 then v_slots end, updated_at = p_at
   where c.user_id = p_user_id and c.brand_id = p_brand.id;
  return v_rewards;
end;
$$;

-- As in 20261223130000_card_keeps_slots.sql. punches_added has the perk's, event.bonus_punches is
-- how many of them those are.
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
  v_no_xp_reason text;
  v_season uuid;
  v_result jsonb;
begin
  v_attends := p_event_id is not null and not exists (
    select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p_user_id
  );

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
    v_no_xp_reason := 'already_attended';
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

-- As in 20261223130000_card_keeps_slots.sql. punches_removed has the perk's too.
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
  v_event jsonb;
  v_challenges jsonb;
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

  -- The brand, and the customer's latest live visit at any of its cafés, in the order recorded.
  -- Visits with 0 drinks count too: they can hold the first-visit bonus.
  select c.brand_id into v_brand_id from public.cafes c where c.id = v_visit.cafe_id;
  select v.id into v_latest
    from private.visit_results s
    join public.visits v on v.id = s.visit_id
    join public.cafes c on c.id = v.cafe_id
   where v.user_id = v_visit.user_id and c.brand_id = v_brand_id
     and v.undone_at is null
   order by s.seq desc
   limit 1;
  if v_latest is distinct from v_visit.id then
    return jsonb_build_object('status', 'not_latest');
  end if;

  if exists (
    select 1 from public.rewards r where r.visit_id = v_visit.id and r.redeemed_at is not null
  ) then
    return jsonb_build_object('status', 'reward_used');
  end if;

  -- Punches: reverse each of its rows, then put the card back. If the visit filled cards, the first
  -- of them is the card that was running before it, and its row in the ledger has that card's slots.
  select coalesce(sum(p.delta), 0) into v_net_punches
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason <> 'undo';
  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, reverses)
  select p.user_id, p.brand_id, p.cafe_id, -p.delta, 'undo', p.visit_id, p.reward_id, v_shift.cafe_staff_id, p.id
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason <> 'undo'
   order by p.id;
  if v_visit.drinks > 0 then
    update public.cards c
       set punches = c.punches - v_net_punches,
           slots = case when c.punches > v_net_punches then coalesce((
             select -p.delta
               from public.punch_ledger p
              where p.visit_id = v_visit.id and p.reason = 'card_full'
              order by p.id
              limit 1
           ), c.slots) end,
           updated_at = now()
     where c.user_id = v_visit.user_id and c.brand_id = v_brand_id;
  end if;

  -- Rewards it created.
  with voided as (
    update public.rewards r set voided_at = now() where r.visit_id = v_visit.id returning r.id
  )
  select coalesce(jsonb_agg(voided.id order by voided.id), '[]'::jsonb) into v_rewards from voided;

  -- From here the visit no longer counts.
  update public.visits v
     set undone_at = now(), undone_staff_id = v_shift.cafe_staff_id
   where v.id = v_visit.id;

  -- XP: reverse each of its rows, bring its challenges up to date, then each season total it
  -- touched. A challenge row on this visit may already be reversed, by the undo of another visit
  -- the challenge stood on. A total back at 0 goes, as if never reached; otherwise reached_at
  -- returns to the last XP that still stands.
  with reversed as (
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    select x.user_id, x.season_id, x.city, -x.delta, 'undo', x.id::text, x.cafe_id, x.visit_id
      from public.xp_ledger x
     where x.visit_id = v_visit.id and x.source <> 'undo'
       and not exists (
         select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text
       )
     order by x.id
    returning delta
  )
  select coalesce(-sum(reversed.delta), 0) into v_xp_removed from reversed;

  v_challenges := private.update_challenges(
    v_visit.user_id, (select c.city from public.cafes c where c.id = v_visit.cafe_id), v_visit.created_at, true);
  select v_xp_removed - coalesce(sum((c ->> 'xp')::integer), 0) into v_xp_removed
    from jsonb_array_elements(v_challenges) c;

  for v_season in
    select x.season_id from public.xp_ledger x where x.visit_id = v_visit.id
    union
    select h.season_id from jsonb_array_elements(v_challenges) c
      join public.challenges h on h.id = (c ->> 'id')::uuid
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

  -- Attendance.
  with gone as (
    delete from public.event_attendance a where a.visit_id = v_visit.id returning a.event_id
  )
  select jsonb_build_object('event', jsonb_build_object('id', e.id, 'title', e.title)) into v_event
    from gone join public.events e on e.id = gone.event_id;

  return jsonb_build_object(
    'status', 'undone',
    'visit_id', v_visit.id,
    'customer', jsonb_build_object('display_name', private.customer_name(v_visit.user_id)),
    'punches_removed', (
      select coalesce(sum(p.delta), 0) from public.punch_ledger p
       where p.visit_id = v_visit.id and p.reason in ('visit', 'event_perk')),
    'rewards_voided', v_rewards,
    'xp_removed', v_xp_removed,
    'card', private.card_state(v_visit.user_id, v_brand_id)
  ) || coalesce(v_event, '{}'::jsonb);
end;
$$;

-- As in 20261222180000_event_attendance.sql, with the perk of each event, and new_card_slots.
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
               'going', exists (
                 select 1 from public.event_rsvps r
                  where r.event_id = e.id and r.user_id = v_pass.user_id and r.status = 'going'),
               'attended', exists (
                 select 1 from public.event_attendance a
                  where a.event_id = e.id and a.user_id = v_pass.user_id),
               'has_room', public.places_left(e) > 0,
               'perk', public.perk(e)
             ) order by e.starts_at, e.id)
        from public.events e
        join public.communities m on m.id = e.community_id
       where e.cafe_id = v_cafe_id
         and e.status = 'confirmed'
         and now() between private.event_opens_at(e) and e.ends_at
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The café owner's numbers and the organiser's events
-- ---------------------------------------------------------------------------

-- As in 20261223110000_owner_area.sql. Punches are those given, the perk's too; visits and new
-- cards count a visit once.
create or replace function private.owner_week(p_cafe_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    -- 1 is yesterday, 7 the first day of the week shown, 14 the first of the week before.
    select d.n,
           (m.today - make_interval(days => d.n)) at time zone 'Asia/Karachi' as starts,
           (m.today - make_interval(days => d.n - 1)) at time zone 'Asia/Karachi' as ends
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
     cross join generate_series(1, 14) d(n)
  ), seen as materialized (
    select v.id, v.user_id, v.created_at, d.n
      from days d
      join public.visits v on v.cafe_id = p_cafe_id and v.undone_at is null
                          and v.created_at >= d.starts and v.created_at < d.ends
  ), punched as materialized (
    select s.user_id, s.created_at, s.n, l.id as ledger_id, l.brand_id, l.delta, l.reason
      from seen s
      join public.punch_ledger l on l.visit_id = s.id and l.reason in ('visit', 'event_perk')
  ), joined as (
    select p.n
      from punched p
     where p.reason = 'visit' and not exists (
       select 1
         from public.punch_ledger e
         join public.visits x on x.id = e.visit_id and x.undone_at is null
        where e.user_id = p.user_id and e.brand_id = p.brand_id and e.reason = 'visit'
          and (x.created_at, e.id) < (p.created_at, p.ledger_id))
  ), redeemed as (
    select d.n
      from days d
      join public.rewards r on r.redeemed_cafe_id = p_cafe_id
                           and r.redeemed_at >= d.starts and r.redeemed_at < d.ends
  )
  select jsonb_build_object(
    'from', (select d.starts from days d where d.n = 7),
    'to', (select d.starts from days d where d.n = 1),
    'visits', (select jsonb_build_object('now', count(*) filter (where s.n <= 7),
                                         'before', count(*) filter (where s.n > 7)) from seen s),
    'punches', (select jsonb_build_object('now', coalesce(sum(p.delta) filter (where p.n <= 7), 0),
                                          'before', coalesce(sum(p.delta) filter (where p.n > 7), 0))
                  from punched p),
    'rewards', (select jsonb_build_object('now', count(*) filter (where r.n <= 7),
                                          'before', count(*) filter (where r.n > 7)) from redeemed r),
    'new_cards', (select jsonb_build_object('now', count(*) filter (where j.n <= 7),
                                            'before', count(*) filter (where j.n > 7)) from joined j),
    'days', (select jsonb_agg(jsonb_build_object('day', d.starts,
                      'visits', (select count(*) from seen s where s.n = d.n)) order by d.n desc)
               from days d where d.n <= 7))
$$;

-- As in 20261223100000_event_life.sql, with the perk.
create or replace function private.organiser_event_item(p_event public.events)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_event.id,
    'title', p_event.title,
    'description', p_event.description,
    'cafe_id', p_event.cafe_id,
    'starts_at', p_event.starts_at,
    'ends_at', p_event.ends_at,
    'capacity', p_event.capacity,
    'going', public.going_count(p_event),
    'places_left', public.places_left(p_event),
    'audience', p_event.audience,
    'perk', public.perk(p_event),
    'repeat', p_event.repeats,
    'series_id', p_event.series_id,
    'state', private.event_state(p_event),
    'pending', (select count(*) from public.event_rsvps r
                 where r.event_id = p_event.id and r.status = 'pending' and p_event.starts_at > now()),
    'waitlist', (select count(*) from public.event_rsvps r
                  where r.event_id = p_event.id and r.status = 'waitlist'),
    'attended', (select count(*) from public.event_attendance a where a.event_id = p_event.id),
    -- Time and café can no longer change.
    'locked', now() >= p_event.starts_at - interval '3 hours',
    'note', coalesce(latest.note, ''),
    'answer_by', latest.answer_by,
    -- Why the café said no the last time it was asked, about the event or a change to it.
    'decline_reason', case when latest.status = 'declined' then latest.reason end,
    -- A new time or café the café has not answered yet.
    'change', case when latest.kind = 'change' and latest.status = 'open' and latest.answer_by > now()
      then jsonb_build_object('cafe_id', latest.cafe_id, 'starts_at', latest.starts_at,
                              'ends_at', latest.ends_at, 'answer_by', latest.answer_by) end,
    'cancel_reason', p_event.cancel_reason)
    from (select 1) one
    left join lateral (
      select q.* from public.event_requests q where q.event_id = p_event.id order by q.id desc limit 1
    ) latest on true
$$;
