-- The counter after the door (piece 5b, D148). Whoever comes to an event is let in by its hosts, so nothing at the
-- counter chooses an event, checks anybody in or gives XP for it any more. What is left is the double punch a café with
-- a card gives at an event, and the server finds it by itself:
--   the café gives it at an event that is on, the guest's ticket was scanned there (marked by hand gives none),
--   and fewer than 3 of the guest's drinks at that event were doubled so far.
-- 5 drinks at once are 8 punches, 2 and then 2 are 4 and 3. visits.event_id is the event whose double punch the order
-- used, and punch_ledger holds its second punches as 'event_perk', so an undone order gives its drinks back by itself.
-- supabase/README.md, tests 305 and 306.

-- How many drinks of a person at an event still count double. The caller holds the customer's lock when it writes.
create function private.doubled_left(p_event_id uuid, p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, 3 - coalesce(sum(p.delta), 0))::integer
    from public.visits v
    join public.punch_ledger p on p.visit_id = v.id and p.reason = 'event_perk'
   where v.event_id = p_event_id and v.user_id = p_user and v.undone_at is null
$$;

-- The event that gives a person's next drinks at a café a second punch, and for how many drinks: one row or none.
-- With two events on at one café it is the one that ends first, then the other.
create function private.double_punch(p_user uuid, p_cafe_id uuid)
returns table (event_id uuid, drinks_left integer)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, l.drinks
    from public.event_attendance a
    join public.events e on e.id = a.event_id and e.cafe_id = p_cafe_id
    join public.cafes c on c.id = e.cafe_id and c.has_card
    cross join lateral (select private.doubled_left(e.id, p_user) as drinks) l
   where a.user_id = p_user and a.how = 'scan'
     and e.status = 'confirmed' and now() >= private.event_opens_at(e) and now() < e.ends_at
     and public.perk(e) = 'double_punch' and l.drinks > 0
   order by e.ends_at, e.id
   limit 1
$$;

drop function private.punch_card(uuid, public.brands, uuid, uuid, uuid, integer, timestamptz, text);
create or replace function private.punch_card(
  p_user_id uuid,
  p_brand public.brands,
  p_cafe_id uuid,
  p_visit_id uuid,
  p_staff_id uuid,
  p_drinks integer,
  p_at timestamptz,
  p_reward_key text default null,
  p_extra integer default 0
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

  -- The second punch of the drinks an event's double punch counts, on a row of its own.
  if p_extra > 0 then
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id, created_at)
    values (p_user_id, p_brand.id, p_cafe_id, p_extra, 'event_perk', p_visit_id, p_staff_id, p_at);
    v_punches := v_punches + p_extra;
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

drop function private.record_visit_core(public.cafes, public.brands, uuid, uuid, text, uuid, bigint, integer, uuid);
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
  c_flag_above constant integer := 10;
  v_visit_id uuid;
  v_event_id uuid;
  v_left integer;
  v_doubled integer := 0;
  v_rewards jsonb := '[]'::jsonb;
  v_day_start timestamptz;
  v_prior_checkins integer;
  v_counted_drinks integer;
  v_xp_drinks integer := 0;
  v_xp_first integer := 0;
  v_xp_challenges integer := 0;
  v_challenges jsonb;
  v_xp_total integer;
  v_season uuid;
  v_result jsonb;
begin
  -- The double punch, found here and by nobody at the counter: the event this café gives it at, where a host has
  -- scanned this person's ticket, with the first drinks that still count. The caller holds the customer's lock.
  select d.event_id, d.drinks_left into v_event_id, v_left from private.double_punch(p_user_id, p_cafe.id) d;
  if v_event_id is not null then
    v_doubled := least(p_drinks, v_left);
  end if;

  -- The visit, with the event when some of its drinks count double.
  insert into public.visits (user_id, cafe_id, staff_id, device_id, drinks, method, code_window, event_id)
  values (p_user_id, p_cafe.id, p_staff_id, p_device_id, p_drinks, p_method, p_code_window, v_event_id)
  returning id into v_visit_id;

  -- Punches: one per drink on the brand's card, and one more for each doubled drink.
  v_rewards := private.punch_card(p_user_id, p_brand, p_cafe.id, v_visit_id, p_staff_id, p_drinks, now(), null, v_doubled);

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

  -- Challenges this visit moves, and the XP of any it completes.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, now());
  if v_challenges <> '[]'::jsonb then
    select sum((c ->> 'xp')::integer) into v_xp_challenges from jsonb_array_elements(v_challenges) c;
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
  end if;

  v_xp_total := v_xp_drinks * c_xp_per_drink + v_xp_first + v_xp_challenges;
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
    'punches_added', p_drinks + v_doubled,
    'rewards_created', v_rewards,
    'card', private.card_state(p_user_id, p_brand.id),
    'xp_added', v_xp_total,
    'xp', jsonb_build_object('drinks', v_xp_drinks * c_xp_per_drink, 'first_visit', v_xp_first)
  );
  -- Only an order that was doubled says so here: somebody added by their number was never scanned at a door.
  if v_event_id is not null then
    v_result := v_result || jsonb_build_object('event', (
      select jsonb_build_object('title', e.title, 'doubled', v_doubled, 'bonus_punches', v_doubled)
        from public.events e where e.id = v_event_id));
  end if;
  if v_challenges <> '[]'::jsonb then
    v_result := jsonb_set(v_result, '{xp,challenges}', to_jsonb(v_xp_challenges))
      || jsonb_build_object('challenges', v_challenges);
  end if;
  return v_result;
end;
$$;

drop function public.staff_record_visit(text, text, integer, uuid);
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

  v_result := jsonb_build_object('event', null)
    || private.record_visit_core(v_cafe, v_brand, v_shift.cafe_staff_id, v_pass.user_id,
                                 'pass', v_pass.device_id, v_pass.code_window, p_drinks);
  insert into private.visit_results (visit_id, result)
  values ((v_result ->> 'visit_id')::uuid, v_result);
  return v_result;
end;
$$;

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
    -- Here for an event with a double punch: scanned at the door by its host, with drinks left that count double.
    'event', (
      select jsonb_build_object('id', e.id, 'title', e.title, 'community_id', m.id, 'community_name', m.name,
                                'kind', m.kind, 'mark', m.mark, 'doubled_left', d.drinks_left)
        from private.double_punch(v_pass.user_id, v_cafe_id) d
        join public.events e on e.id = d.event_id
        join public.communities m on m.id = e.community_id
    )
  );
end;
$$;

create or replace function public.staff_undo_visit(p_shift_token text, p_visit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '10 minutes';
  v_shift private.staff_shifts;
  v_visit public.visits;
  v_brand_id uuid;
  v_latest uuid;
  v_source record;
  v_rewards jsonb;
  v_xp_removed integer;
  v_season uuid;
  v_xp integer;
  v_challenges jsonb;
  v_share private.punch_shares;
  v_backs jsonb;
  v_back integer;
  v_shared_back integer := 0;
  v_shared_kept integer := 0;
  v_shared jsonb := '{}'::jsonb;
  v_went text;
begin
  v_shift := private.live_shift(p_shift_token);

  select v.* into v_visit from public.visits v where v.id = p_visit_id;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  -- The same per-customer lock as visits and redeem, for the customer and for the friends who got
  -- punches of this visit; then read the visit again under it. The shares are locked first, so that no
  -- friend is added in between.
  perform private.lock_shares(p_visit_id);
  perform private.lock_punches(
    array(select s.to_user from private.punch_shares s where s.visit_id = p_visit_id) || v_visit.user_id);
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

  -- What the customer still has of its punches, without those they shared. When a reward they went into
  -- has been collected, the visit stands.
  select coalesce(sum(o.held), 0)::integer as held, coalesce(sum(o.collected), 0)::integer as collected
    into v_source
    from private.punch_sources(v_visit.user_id, v_brand_id) o where o.visit_id = v_visit.id;
  if v_source.collected > 0 then
    return jsonb_build_object('status', 'reward_used');
  end if;

  -- Punches: reverse each of its rows, also those of the shares, then take what is left of them off the
  -- card. That opens the cards they filled and voids their rewards.
  insert into public.punch_ledger
    (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, reverses, share_id)
  select p.user_id, p.brand_id, p.cafe_id, -p.delta, 'undo', p.visit_id, p.reward_id, v_shift.cafe_staff_id, p.id, p.share_id
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason in ('visit', 'event_perk', 'share_out')
   order by p.id;
  v_rewards := '[]'::jsonb;
  if v_visit.drinks > 0 then
    select coalesce(jsonb_agg(r.v -> 'id' order by r.v ->> 'id'), '[]'::jsonb) into v_rewards
      from jsonb_array_elements(private.take_from_card(
             v_visit.user_id, v_brand_id, v_source.held, 'undo', null, v_shift.cafe_staff_id)) r(v);
  end if;

  -- The punches it shared come back from the friends, but for those that went with a reward the friend
  -- has collected: that reward is theirs, and the team hears of it. How many come back is read for all
  -- the shares before any is taken. Taking one back moves the friend's other punches forward, and when
  -- they have collected a newer reward than the one that opens, into that reward: a second share to the
  -- same friend would then look collected, and stay.
  select jsonb_object_agg(s.id, (select coalesce(sum(o.held - o.collected), 0)
                                   from private.punch_sources(s.to_user, v_brand_id) o where o.share_id = s.id))
    into v_backs
    from private.punch_shares s where s.visit_id = v_visit.id and s.taken_back is null;
  for v_share in
    select s.* from private.punch_shares s
     where s.visit_id = v_visit.id and s.taken_back is null
     order by (select l.id from public.punch_ledger l where l.share_id = s.id and l.reason = 'share_out') desc
  loop
    v_back := (v_backs ->> v_share.id::text)::integer;
    if v_back > 0 then
      insert into public.punch_ledger
        (user_id, brand_id, cafe_id, delta, reason, staff_id, reverses, share_id)
      select p.user_id, p.brand_id, p.cafe_id, -v_back, 'undo', v_shift.cafe_staff_id, p.id, p.share_id
        from public.punch_ledger p
       where p.share_id = v_share.id and p.reason = 'share_in';
      v_went := private.rewards_went(v_share.to_user, array(select (r.v ->> 'id')::uuid from jsonb_array_elements(private.take_from_card(
        v_share.to_user, v_brand_id, v_back, 'undo', v_share.id, v_shift.cafe_staff_id)) r(v)));
      -- A card that only this share started goes with it.
      delete from public.cards c
       where c.user_id = v_share.to_user and c.brand_id = v_brand_id and c.punches = 0
         and v_back = v_share.punches
         and not exists (select 1 from public.punch_ledger p
                          where p.user_id = c.user_id and p.brand_id = c.brand_id
                            and p.share_id is distinct from v_share.id);
      perform private.tell(v_share.to_user, 'visit_undone',
        'A visit was undone at ' || c.name,
        private.punches_text(v_back) || ' from a friend went off your card, because the order was undone at the counter.' || v_went,
        jsonb_build_object('screen', 'card', 'cafeId', c.id), 'share_undone:' || v_share.id)
        from public.cafes c where c.id = v_visit.cafe_id;
    end if;
    update private.punch_shares s set taken_back = v_back, taken_back_at = now() where s.id = v_share.id;
    v_shared_back := v_shared_back + v_back;
    if v_share.to_user is not null and v_back < v_share.punches then
      v_shared_kept := v_shared_kept + v_share.punches - v_back;
      insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail)
      values ('share_kept', v_visit.cafe_id, v_share.to_user, v_shift.cafe_staff_id, v_visit.id,
              jsonb_build_object('punches', v_share.punches - v_back));
    end if;
    v_shared := jsonb_build_object('shared_back', v_shared_back, 'shared_kept', v_shared_kept);
  end loop;

  -- From here the visit no longer counts, nor do the drinks an event's double punch had counted. That somebody was at
  -- the event stays as the host set it.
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
  ) || v_shared;
end;
$$;

-- What the customer reads of an undo. Nobody is checked in without a drink any more, so an order has punches.
create or replace function private.undone_words(p_punches integer)
returns text
language sql
stable
set search_path = ''
as $$
  select private.punches_text(p_punches) || case
    when private.leaderboard_shown() then ' and the XP from that visit were taken off.'
    else ' from that visit ' || case p_punches when 1 then 'was' else 'were' end || ' taken off.' end
$$;

create or replace function private.tell_undone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_punches integer;
  v_went uuid[];
begin
  select coalesce(sum(p.delta), 0)::integer into v_punches
    from public.punch_ledger p
   where p.visit_id = new.id and p.reason in ('visit', 'event_perk');
  select coalesce(array_agg(p.reward_id), '{}') into v_went
    from public.punch_ledger p
   where p.user_id = new.user_id and p.reason = 'undo' and p.reward_id is not null
     and p.id > (select min(o.id) from public.punch_ledger o where o.visit_id = new.id and o.reason = 'undo');
  perform private.tell(new.user_id, 'visit_undone',
    'A visit was undone at ' || (select c.name from public.cafes c where c.id = new.cafe_id),
    private.undone_words(v_punches) || private.rewards_went(new.user_id, v_went),
    jsonb_build_object('screen', 'card', 'cafeId', new.cafe_id),
    'undone:' || new.id, new.undone_at);
  return null;
end;
$$;

revoke all on function private.doubled_left(uuid, uuid), private.double_punch(uuid, uuid),
  private.punch_card(uuid, public.brands, uuid, uuid, uuid, integer, timestamptz, text, integer),
  private.record_visit_core(public.cafes, public.brands, uuid, uuid, text, uuid, bigint, integer)
  from public, anon, authenticated;

comment on column public.visits.event_id is
  'The event whose double punch this order used. On rows from before piece 5b: the event the barista checked the person in at.';
