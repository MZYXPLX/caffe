-- A punch card already started keeps its number of slots when the café changes them (CLAUDE.md,
-- Rewards). Until now every function read brands.card_slots at each scan, so a change moved the
-- cards people had started. See "Rules they apply" in supabase/README.md.
--
--   cards.slots         the running card's own number, set by its first punch; null while empty
--   private.punch_card  the one place that puts drinks on a card
--
-- Functions replaced here, each otherwise as it was: private.card_state, private.record_visit_core,
-- public.staff_undo_visit, public.explore_cafes, private.sample_visit and
-- private.sample_adoption_removed. Scan, record, redeem and add by phone answer through card_state.

alter table public.cards add column slots smallint check (slots between 6 and 12);

comment on column public.cards.slots is
  'Slots of the running card: the brand''s number when it got its first punch, kept until it is full. Null while the card is empty.';

-- The number a started card had is not recorded anywhere, so it takes the brand's of today.
update public.cards c
   set slots = b.card_slots
  from public.brands b
 where b.id = c.brand_id and c.punches > 0;

-- ---------------------------------------------------------------------------
-- Drinks on a card
-- ---------------------------------------------------------------------------

-- One punch per drink. Each full card becomes a reward and the rest carry on to a new card, so one
-- big order can fill several. The running card fills at its own number of slots; every card started
-- after it takes the brand's number of now. Returns the rewards made, [{id, expires_at}].
-- p_reward_key: only for the sample world, whose rewards have the same ids on every load.
create function private.punch_card(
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

  while v_punches >= v_slots loop
    v_reward_id := case when p_reward_key is null then gen_random_uuid()
      else private.sample_uuid(p_reward_key || '/' || (jsonb_array_length(v_rewards) + 1)) end;
    insert into public.rewards (id, user_id, brand_id, cafe_id, visit_id, reward_text, created_at, expires_at)
    values (v_reward_id, p_user_id, p_brand.id, p_cafe_id, p_visit_id, p_brand.reward_text, p_at,
            p_at + c_reward_life);
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, created_at)
    values (p_user_id, p_brand.id, p_cafe_id, -v_slots, 'card_full', p_visit_id, v_reward_id, p_staff_id, p_at);
    v_rewards := v_rewards || jsonb_build_array(
      jsonb_build_object('id', v_reward_id, 'expires_at', p_at + c_reward_life));
    v_punches := v_punches - v_slots;
    v_slots := p_brand.card_slots;
  end loop;

  update public.cards c
     set punches = v_punches, slots = case when v_punches > 0 then v_slots end, updated_at = p_at
   where c.user_id = p_user_id and c.brand_id = p_brand.id;
  return v_rewards;
end;
$$;

revoke all on function private.punch_card(uuid, public.brands, uuid, uuid, uuid, integer, timestamptz, text)
  from public, anon, authenticated;

-- A customer's card at a brand, as the staff screen shows it. slots is the running card's own
-- number, or the brand's while the card is empty. Ready rewards are counted live, so an expired one
-- never shows.
create or replace function private.card_state(p_user_id uuid, p_brand_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'brand_id', b.id,
    'brand_name', b.name,
    'slots', coalesce(k.slots, b.card_slots),
    'reward_text', b.reward_text,
    'punches', coalesce(k.punches, 0),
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
  left join public.cards k on k.user_id = p_user_id and k.brand_id = b.id
  where b.id = p_brand_id
$$;

-- ---------------------------------------------------------------------------
-- The visit and its undo
-- ---------------------------------------------------------------------------

-- As in 20261222230000_challenges.sql, with the punches in private.punch_card.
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

  -- Punches: one per drink on the brand's card. No drinks, no card.
  if p_drinks > 0 then
    v_rewards := private.punch_card(p_user_id, p_brand, p_cafe.id, v_visit_id, p_staff_id, p_drinks, now());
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
    'punches_added', p_drinks,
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
             'xp', v_xp_event,
             'no_xp_reason', v_no_xp_reason))
      from public.events e
      join public.communities m on m.id = e.community_id
     where e.id = p_event_id
  );
end;
$$;

-- As in 20261222230000_challenges.sql; the card also gets back the slots it had before the visit.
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
    'punches_removed', v_visit.drinks,
    'rewards_voided', v_rewards,
    'xp_removed', v_xp_removed,
    'card', private.card_state(v_visit.user_id, v_brand_id)
  ) || coalesce(v_event, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- The map, the lists and the café page (cafe_page and search_cafes read this)
-- ---------------------------------------------------------------------------

-- As in 20261222200000_explore.sql, with the slots of the caller's own card.
create or replace function public.explore_cafes(p_city text default 'Lahore', p_area text default null)
returns table (
  id uuid,
  name text,
  short_name text,
  brand_id uuid,
  brand_name text,
  area text,
  city text,
  lat double precision,
  lon double precision,
  building public.cafe_building,
  paint public.cafe_paint,
  -- As in cafes.hours: Lahore time, a close at or before the open is after midnight.
  hours jsonb,
  -- Of the caller's card once it has a punch; otherwise of a new card.
  slots smallint,
  -- On the caller's card for the brand; null when they hold none.
  punches integer,
  -- The caller has a reward they can use here (any café of the brand, D48).
  reward_ready boolean,
  check_ins_last_hour integer,
  -- Its place in its area by check-ins this month, 1 first; null with none this month.
  popular_place integer,
  cafes_in_area integer,
  -- In the top 3 of an area with 10 or more partner cafés.
  is_popular boolean,
  -- Whole days since it became a partner café.
  days_since_joined integer,
  -- In its first 30 days.
  is_new boolean,
  -- C3 fills these four. A café without a rank shows "New".
  rating numeric,
  reviews integer,
  rank_in_area integer,
  rank_in_city integer,
  -- Confirmed events not over yet that start within 7 days, today included, soonest first:
  -- id, starts_at, ends_at, day (0 today), going, capacity, community {id, name, kind, mark}.
  events jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with moment as (
    select m.today, m.today at time zone 'Asia/Karachi' as day_starts,
           date_trunc('month', m.today) at time zone 'Asia/Karachi' as month_starts
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
  ), counted as (
    select c.*, n.last_hour, n.this_month,
           count(*) over (partition by c.area)::integer as in_area,
           row_number() over (partition by c.area order by n.this_month desc, c.id)::integer as place
      from public.cafes c
      cross join moment m
      cross join lateral (
        select count(*) filter (where v.created_at > now() - interval '1 hour')::integer as last_hour,
               count(*) filter (where v.created_at >= m.month_starts)::integer as this_month
          from public.visits v
         where v.cafe_id = c.id
           and v.created_at >= least(m.month_starts, now() - interval '1 hour')
           and v.undone_at is null
      ) n
     where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
  )
  select c.id, c.name, coalesce(c.short_name, c.name), b.id, b.name, c.area, c.city,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry),
         c.building, c.paint, c.hours, coalesce(k.slots, b.card_slots),
         k.punches,
         exists (
           select 1 from public.rewards r
            where r.user_id = (select auth.uid()) and r.brand_id = b.id
              and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
         ),
         c.last_hour,
         case when c.this_month > 0 then c.place end,
         c.in_area,
         c.this_month > 0 and c.place <= 3 and c.in_area >= 10,
         greatest(floor(extract(epoch from now() - c.live_at) / 86400), 0)::integer,
         c.live_at > now() - interval '30 days',
         null::numeric, 0, null::integer, null::integer,
         coalesce(e.events, '[]'::jsonb)
    from counted c
    cross join moment m
    join public.brands b on b.id = c.brand_id
    left join public.cards k on k.brand_id = b.id and k.user_id = (select auth.uid())
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', ev.id,
               'starts_at', ev.starts_at,
               'ends_at', ev.ends_at,
               -- One that began last night and is still on belongs to today.
               'day', greatest((ev.starts_at at time zone 'Asia/Karachi')::date - m.today::date, 0),
               'going', public.going_count(ev),
               'capacity', ev.capacity,
               'community', jsonb_build_object(
                 'id', co.id, 'name', co.name, 'kind', co.kind, 'mark', co.mark)
             ) order by ev.starts_at, ev.id) as events
        from public.events ev
        join public.communities co on co.id = ev.community_id
       where (select auth.uid()) is not null
         and ev.cafe_id = c.id
         and ev.status = 'confirmed'
         and ev.ends_at > now()
         and ev.starts_at < m.day_starts + interval '7 days'
    ) e on true
   order by c.name, c.id
$$;

-- ---------------------------------------------------------------------------
-- The sample world
-- ---------------------------------------------------------------------------

-- As in 20261222270000_sample_reviews_season_challenges.sql, with the punches in private.punch_card.
create or replace function private.sample_visit(
  p_visit_id uuid,
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_drinks integer,
  p_at timestamptz,
  p_event_id uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_day_start timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
  v_checkins integer;
  v_counted integer;
  v_first boolean;
  v_xp integer := 0;
  v_xp_event integer := 0;
  v_attends boolean := p_event_id is not null and not exists (
    select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p_user_id);
  v_season uuid;
  v_challenges jsonb;
  v_reached timestamptz := p_at;
begin
  -- Today's earlier check-ins with drinks here, the drinks that already counted, and whether this is the
  -- customer's first live visit to the café.
  select count(*) filter (where v.drinks > 0 and v.created_at >= v_day_start
                            and v.created_at < v_day_start + interval '1 day'),
         count(*) = 0
    into v_checkins, v_first
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id and v.undone_at is null;
  select coalesce(sum(x.delta), 0) / 10 into v_counted
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit' and v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  insert into public.visits (id, user_id, cafe_id, staff_id, drinks, method, code_window, event_id, created_at)
  values (p_visit_id, p_user_id, p_cafe.id, p_staff_id, p_drinks, 'pass', private.code_window(p_at),
          case when v_attends then p_event_id end, p_at);

  -- Punches and full cards. No drinks, no card.
  if p_drinks > 0 then
    perform private.punch_card(p_user_id, p_brand, p_cafe.id, p_visit_id, p_staff_id, p_drinks, p_at,
                               'reward/' || p_visit_id);
  end if;

  -- XP: 10 per drink, for 3 drinks and 2 check-ins per café per day; 40 for a first visit.
  if v_checkins < 2 then
    v_xp := 10 * greatest(0, least(p_drinks, 3 - v_counted));
  end if;

  -- Attendance: 30 for an event, at most 2 events a day, none for the community's organisers.
  if v_attends then
    insert into public.event_attendance (event_id, user_id, visit_id, created_at)
    values (p_event_id, p_user_id, p_visit_id, p_at);
    if not exists (
      select 1 from public.events e join public.community_roles o on o.community_id = e.community_id
       where e.id = p_event_id and o.user_id = p_user_id
    ) and (
      select count(*) from public.xp_ledger x join public.visits v on v.id = x.visit_id
       where x.user_id = p_user_id and x.source = 'event' and v.undone_at is null
         and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
    ) < 2 then
      v_xp_event := 30;
    end if;
  end if;

  if v_xp > 0 or v_first or v_xp_event > 0 then
    v_season := private.season_for(p_cafe.city, p_at);
    if v_xp > 0 then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, v_xp, 'visit', p_visit_id::text, p_cafe.id, p_visit_id, p_at);
    end if;
    if v_first then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, 40, 'first_visit', p_visit_id::text, p_cafe.id, p_visit_id, p_at);
      v_xp := v_xp + 40;
    end if;
    if v_xp_event > 0 then
      -- The last part counts undone awards; sample visits are never undone.
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, v_xp_event, 'event', concat_ws(':', p_event_id, p_user_id, 0),
              p_cafe.id, p_visit_id, p_at);
      v_xp := v_xp + v_xp_event;
    end if;
  end if;

  -- Challenges this visit moves, and the XP of any it completes. That XP dates from the visit that
  -- made the last step, which can be a later one.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, p_at);
  if v_challenges <> '[]'::jsonb then
    v_season := coalesce(v_season, private.season_for(p_cafe.city, p_at));
    v_xp := v_xp + (select sum((c.c ->> 'xp')::integer)::integer from jsonb_array_elements(v_challenges) c(c));
    select greatest(p_at, max(x.created_at)) into v_reached
      from public.xp_ledger x
     where x.user_id = p_user_id and x.season_id = v_season and x.source = 'challenge';
  end if;

  if v_xp > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp, v_reached)
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = greatest(public.season_totals.reached_at, excluded.reached_at);
  end if;

  if p_drinks > 10 then
    insert into public.flags (id, kind, cafe_id, user_id, staff_id, visit_id, detail, created_at)
    values (private.sample_uuid('flag/' || p_visit_id), 'large_order', p_cafe.id, p_user_id, p_staff_id,
            p_visit_id, jsonb_build_object('drinks', p_drinks), p_at);
  end if;
end;
$$;

-- As in 20261222270000_sample_reviews_season_challenges.sql. The card keeps its slots while the
-- person's own punches are still on it.
create or replace function private.sample_adoption_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brands uuid[];
  v_seasons uuid[];
  v_season record;
begin
  -- The whole account is going, and everything goes with it.
  if not exists (select 1 from public.users u where u.id = old.user_id) then
    return null;
  end if;

  select array_agg(distinct p.brand_id) into v_brands
    from public.punch_ledger p where p.visit_id = any (old.visits);
  select array_agg(distinct x.season_id) into v_seasons
    from public.xp_ledger x where x.visit_id = any (old.visits);

  delete from public.punch_ledger p where p.visit_id = any (old.visits);
  perform private.sample_forget_challenges(old.user_id,
    array(select h.id from public.challenges h where h.season_id = any (v_seasons)));
  delete from public.xp_ledger x where x.visit_id = any (old.visits);
  delete from public.event_attendance a where a.visit_id = any (old.visits);
  delete from public.rewards w where w.visit_id = any (old.visits);
  delete from public.visits v where v.id = any (old.visits);
  delete from public.event_rsvps r where r.user_id = old.user_id and r.event_id = any (old.events);
  delete from public.community_members m where m.user_id = old.user_id and m.community_id = any (old.communities);

  for v_season in
    select s.city, greatest(s.starts_at, least(now(), s.ends_at - interval '1 second')) as at
      from public.seasons s where s.id = any (v_seasons) order by s.starts_at, s.city
  loop
    perform private.update_challenges(old.user_id, v_season.city, v_season.at);
  end loop;
  perform private.sample_forget_challenges(old.user_id, array(
    select h.id from public.challenges h
     where h.season_id = any (v_seasons)
       and not exists (select 1 from public.visits v
                        where v.user_id = old.user_id and v.undone_at is null and v.created_at > h.created_at)));

  delete from public.cards c
   where c.user_id = old.user_id and c.brand_id = any (v_brands)
     and not exists (select 1 from public.punch_ledger p where p.user_id = c.user_id and p.brand_id = c.brand_id);
  update public.cards c
     set punches = greatest(0, l.punches), updated_at = l.last_at,
         slots = case when l.punches > 0 then coalesce(c.slots, (
           select b.card_slots from public.brands b where b.id = c.brand_id)) end
    from (select p.brand_id, sum(p.delta)::integer as punches, max(p.created_at) as last_at
            from public.punch_ledger p where p.user_id = old.user_id group by p.brand_id) l
   where c.user_id = old.user_id and c.brand_id = any (v_brands) and l.brand_id = c.brand_id;

  delete from public.season_totals t
   where t.user_id = old.user_id and t.season_id = any (v_seasons)
     and not exists (select 1 from public.xp_ledger x where x.user_id = t.user_id and x.season_id = t.season_id);
  update public.season_totals t set xp = greatest(0, l.xp), reached_at = coalesce(l.last_at, t.reached_at)
    from (select x.season_id, sum(x.delta)::integer as xp, max(x.created_at) filter (where x.delta > 0) as last_at
            from public.xp_ledger x where x.user_id = old.user_id group by x.season_id) l
   where t.user_id = old.user_id and t.season_id = any (v_seasons) and l.season_id = t.season_id;

  perform private.sample_reclose(v_seasons);
  return null;
end;
$$;
