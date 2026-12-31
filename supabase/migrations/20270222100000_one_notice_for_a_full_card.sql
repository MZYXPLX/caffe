-- A scan that fills a card told its customer the same thing twice ("Your card is full. A free drink is ready." and
-- "Your reward is ready"), and three times when it filled two cards. Now it is one notice that says all of it. Punches
-- from a friend that fill a card the same: one notice, that names the friend. It takes the place of a push about punches
-- and of one about a reward, so it goes out while either switch is on.
-- docs/contracts/pushes.md has the words.

create or replace function private.tell_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_visit public.visits;
  v_cafe text;
  v_punches integer;
  v_left integer;
  v_rewards uuid[];
  v_item text;
  v_count integer;
begin
  select v.* into v_visit from public.visits v where v.id = new.visit_id;
  if not found or v_visit.drinks = 0 then
    return null;
  end if;
  select c.name, coalesce(k.slots, b.card_slots) - k.punches
    into v_cafe, v_left
    from public.cafes c
    join public.brands b on b.id = c.brand_id
    left join public.cards k on k.brand_id = b.id and k.user_id = v_visit.user_id
   where c.id = v_visit.cafe_id;
  select sum(p.delta)::integer into v_punches
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason in ('visit', 'event_perk');
  if v_punches is null or v_left is null then
    return null;
  end if;
  select array_agg(r.id order by r.id), private.reward_item(min(r.reward_text)), count(*)::integer
    into v_rewards, v_item, v_count
    from public.rewards r where r.visit_id = v_visit.id;

  if v_count = 0 then
    perform private.tell(v_visit.user_id, 'punches',
      private.punches_text(v_punches) || ' at ' || v_cafe,
      v_left || ' more for your reward.',
      jsonb_build_object('screen', 'card', 'cafeId', v_visit.cafe_id),
      'visit:' || v_visit.id, v_visit.created_at);
  elsif v_count = 1 then
    perform private.tell(v_visit.user_id, 'reward_ready',
      'Your reward is ready at ' || v_cafe,
      private.punches_text(v_punches) || ' filled your card. ' || v_item || '. Get it at the counter.',
      jsonb_build_object('screen', 'reward', 'cafeId', v_visit.cafe_id, 'rewardId', v_rewards[1]),
      'reward:' || v_rewards[1], v_visit.created_at);
  else
    -- No reward is named: the page opens the one that is still there.
    perform private.tell(v_visit.user_id, 'reward_ready',
      'Your ' || v_count || ' rewards are ready at ' || v_cafe,
      private.punches_text(v_punches) || ' filled your card ' || private.times_text(v_count) || '. '
        || v_item || ' each. Get them at the counter.',
      jsonb_build_object('screen', 'reward', 'cafeId', v_visit.cafe_id),
      'reward:' || v_rewards[1], v_visit.created_at);
  end if;
  return null;
end;
$$;

create function private.times_text(p_times integer) returns text
language sql immutable set search_path = '' as $$
  select case p_times when 2 then 'twice' else p_times || ' times' end
$$;
revoke all on function private.times_text(integer) from public;

create or replace function private.receive_share(p_share private.punch_shares) returns void
language plpgsql set search_path = '' as $$
declare
  c_reward_life constant interval := interval '90 days';
  v_brand public.brands;
  v_punches integer;
  v_slots integer;
  v_reward_id uuid;
  v_count integer := 0;
  v_item text;
begin
  select b.* into v_brand from public.brands b where b.id = p_share.brand_id;
  insert into public.cards (user_id, brand_id) values (p_share.to_user, v_brand.id)
  on conflict (user_id, brand_id) do nothing;
  select c.punches, coalesce(c.slots, v_brand.card_slots) into v_punches, v_slots
    from public.cards c
   where c.user_id = p_share.to_user and c.brand_id = v_brand.id
     for update;

  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, share_id)
  values (p_share.to_user, v_brand.id, p_share.cafe_id, p_share.punches, 'share_in', p_share.id);
  v_punches := v_punches + p_share.punches;

  while v_punches >= v_slots loop
    insert into public.rewards (user_id, brand_id, cafe_id, reward_text, expires_at)
    values (p_share.to_user, v_brand.id, p_share.cafe_id, v_brand.reward_text, now() + c_reward_life)
    returning id into v_reward_id;
    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, reward_id, share_id)
    values (p_share.to_user, v_brand.id, p_share.cafe_id, -v_slots, 'card_full', v_reward_id, p_share.id);
    v_count := v_count + 1;
    v_punches := v_punches - v_slots;
    v_slots := v_brand.card_slots;
  end loop;

  update public.cards c
     set punches = v_punches, slots = case when v_punches > 0 then v_slots end, updated_at = now()
   where c.user_id = p_share.to_user and c.brand_id = v_brand.id;

  -- The title names the friend, in the list and in the push, also when their punches filled the card.
  v_item := private.reward_item(v_brand.reward_text);
  perform private.tell(p_share.to_user,
    case v_count when 0 then 'punches' else 'reward_ready' end,
    private.share_title(p_share),
    case
      when v_count = 0 then v_slots - v_punches || ' more for your reward.'
      when v_count > 1 then 'That fills your card ' || private.times_text(v_count) || '. ' || v_item || ' each. Get them at the counter.'
      when v_item ~ '^1 [aeiouAEIOU]' then 'Your card is full. An ' || substr(v_item, 3) || ' is ready. Get it at the counter.'
      when v_item ~ '^1 ' then 'Your card is full. A ' || substr(v_item, 3) || ' is ready. Get it at the counter.'
      else 'Your card is full. Your reward is ready. Get it at the counter.'
    end,
    jsonb_build_object('screen', case v_count when 0 then 'card' else 'reward' end, 'cafeId', p_share.cafe_id)
      || case v_count when 1 then jsonb_build_object('rewardId', v_reward_id) else '{}'::jsonb end,
    'share:' || p_share.id);
end;
$$;

-- The notice of a reward that is gone goes with it. One from a friend's punches is kept under the share.
create or replace function private.rewards_went(p_user_id uuid, p_rewards uuid[]) returns text
language plpgsql set search_path = '' as $$
begin
  delete from public.notifications n
   where n.user_id = p_user_id
     and (n.source_key in (select k || r from unnest(p_rewards) r, unnest(array['reward:', 'reward_ending:']) k)
          or n.kind = 'reward_ready' and n.source_key in (
            select 'share:' || l.share_id from public.punch_ledger l
             where l.user_id = p_user_id and l.reward_id = any (p_rewards) and l.reason = 'card_full' and l.share_id is not null));
  return case cardinality(p_rewards) when 0 then '' when 1 then ' Your reward went with it.' else ' Your rewards went with it.' end;
end;
$$;

create or replace function private.drop_reward_pushes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One a run holds is on its way. The rewards of one order are in one push: with one of them gone it is not true.
  update private.push_outbox o set status = 'dropped', error = 'taken back'
   where o.id in (select w.id from private.push_outbox w join public.notifications n on n.id = w.notification_id
                   where w.user_id = new.user_id and w.status = 'waiting'
                     and n.source_key in (
                       select k || new.id from unnest(array['reward:', 'reward_ending:']) k
                       union all select 'reward:' || r.id from public.rewards r where r.visit_id = new.visit_id
                       union all select 'share:' || l.share_id from public.punch_ledger l
                        where l.user_id = new.user_id and l.reward_id = new.id and l.reason = 'card_full' and l.share_id is not null)
                     for update of w skip locked);
  return null;
end;
$$;

-- As before, but for the last word on the switches: see above.
create or replace function private.push_refusal(p_user_id uuid, p_kind text, p_about uuid) returns text
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select case
    when not exists (select 1 from private.push_phone(p_user_id)) then 'no phone'
    when not private.is_person(p_user_id) then 'no account'
    when private.is_banned(p_user_id) then 'banned'
    when not (private.switch_on(p_user_id, (select k.switch from private.notice_kinds k where k.kind = p_kind))
              or p_kind = 'reward_ready' and private.switch_on(p_user_id, 'punches'))
      then 'switched off'
    when p_about is not null and not private.is_person(p_about) then 'the other has no account'
    when p_about is not null and private.kept_apart(p_user_id, p_about) then 'hidden or blocked'
  end
);
end;
$$;
