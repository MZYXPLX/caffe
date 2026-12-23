-- The barista's undo, with shared punches (owner's direction of 23 Dec 2026, section 6). It takes them
-- back from the friends, also when they filled a friend's card. A reward the friend has collected
-- already stays with the friend; the punches in it are flagged for the team as share_kept.
--
-- Replaced: public.staff_undo_visit, from 20261223150000_event_perk.sql. What is new:
--   * the locks of the friends, and one for the visit's shares, before the visit is read
--   * reward_used goes by the visit's own punches: a reward that friends' punches or a later visit
--     filled can hold them too, and a reward this visit filled may hold none of them any more
--   * the card is put right by taking off the punches that are left, so that punches which came or went
--     by a share in the meantime stay right
--   * shared_back and shared_kept in the answer, when punches of the visit were shared
-- Everything about XP, challenges and attendance is as it was: a share never touches them.

-- The kinds of flags of this change. Another change of the same days may add kinds too, so these are
-- added to whatever is allowed when this runs.
do $$
declare
  v_kinds text[];
begin
  select array_agg(distinct k.k order by k.k) into v_kinds from (
    select (regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g'))[1] as k
      from pg_catalog.pg_constraint c
     where c.conrelid = 'public.flags'::regclass and c.conname = 'flags_kind_check'
    union all
    select unnest(array['share_kept', 'share_ring', 'share_receiver'])) k;
  alter table public.flags drop constraint flags_kind_check;
  execute 'alter table public.flags add constraint flags_kind_check check (kind in ('
    || (select string_agg(quote_literal(k.k), ', ' order by k.k) from unnest(v_kinds) k(k)) || '))';
end;
$$;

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
  v_source record;
  v_rewards jsonb;
  v_xp_removed integer;
  v_season uuid;
  v_xp integer;
  v_event jsonb;
  v_challenges jsonb;
  v_share private.punch_shares;
  v_backs jsonb;
  v_back integer;
  v_shared_back integer := 0;
  v_shared_kept integer := 0;
  v_shared jsonb := '{}'::jsonb;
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
      perform private.take_from_card(
        v_share.to_user, v_brand_id, v_back, 'undo', v_share.id, v_shift.cafe_staff_id);
      -- A card that only this share started goes with it.
      delete from public.cards c
       where c.user_id = v_share.to_user and c.brand_id = v_brand_id and c.punches = 0
         and v_back = v_share.punches
         and not exists (select 1 from public.punch_ledger p
                          where p.user_id = c.user_id and p.brand_id = c.brand_id
                            and p.share_id is distinct from v_share.id);
      perform private.tell(v_share.to_user, 'visit_undone',
        'Shared punches taken back at ' || c.name,
        private.punches_text(v_back) || ' from a friend went off your card, because the order was undone at the counter.',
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
  ) || v_shared || coalesce(v_event, '{}'::jsonb);
end;
$$;
