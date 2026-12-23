-- Shared punches (owner's direction of 23 Dec 2026, section 6): the record of every share, the ledger
-- rows it writes, and the arithmetic. Nothing here is for a client; 20261231120000_share_punches.sql has
-- the app's functions and 20261231130000_undo_shared.sql the barista's undo.
--
-- A share moves punches that were paid for from one card to another, so the two cards together always
-- hold what the café gave. The ledger stays append-only:
--
--   share_out  minus n on the payer's card, with the visit the punches came from
--   share_in   plus n on the friend's card. No visit: they made none
--   card_open  plus the slots of a full card, on the payer's card, when the punches on the running
--              card are not enough. It reverses that card's card_full row, and the reward is voided
--   card_full, undo   as before; share_id says which share they belong to, if any
--
-- Which punches are where. Punches have no names, so they are taken to go into cards in the order they
-- came: the oldest ones are in the oldest card that still counts. From that follows how many of a
-- visit's or a share's punches went with a reward that was collected, and those never move again.

-- One row for each friend of each time the payer shares. A person who leaves is set to null and the
-- rest stays. The punches of a share are of one visit.
create table private.punch_shares (
  id uuid primary key default gen_random_uuid(),
  -- From the app, one for each time the payer confirms: a second try shares nothing again.
  request_id uuid not null,
  visit_id uuid references public.visits (id) on delete set null,
  brand_id uuid not null references public.brands (id),
  cafe_id uuid not null references public.cafes (id),
  from_user uuid references public.users (id) on delete set null,
  to_user uuid references public.users (id) on delete set null,
  punches smallint not null check (punches between 1 and 20),
  created_at timestamptz not null default now(),
  -- When a barista undid the visit: how many of them came back from the friend.
  taken_back smallint check (taken_back between 0 and punches),
  taken_back_at timestamptz,
  constraint punch_shares_not_self check (from_user <> to_user),
  constraint punch_shares_once_each unique (request_id, to_user),
  constraint punch_shares_taken_back_together check ((taken_back is null) = (taken_back_at is null))
);
create index punch_shares_visit_idx on private.punch_shares (visit_id);
create index punch_shares_from_idx on private.punch_shares (from_user, created_at desc);
create index punch_shares_to_idx on private.punch_shares (to_user, created_at desc);
alter table private.punch_shares enable row level security;
revoke all on table private.punch_shares from public, anon, authenticated;

alter table public.punch_ledger
  add column share_id uuid references private.punch_shares (id),
  drop constraint punch_ledger_reason_check,
  add constraint punch_ledger_reason_check
    check (reason in ('visit', 'event_perk', 'card_full', 'undo', 'share_out', 'share_in', 'card_open')),
  drop constraint punch_ledger_undo_reverses,
  add constraint punch_ledger_undo_reverses check ((reason in ('undo', 'card_open')) = (reverses is not null)),
  add constraint punch_ledger_share_out_takes
    check (reason <> 'share_out' or (delta < 0 and visit_id is not null and share_id is not null)),
  add constraint punch_ledger_share_in_adds
    check (reason <> 'share_in' or (delta > 0 and visit_id is null and share_id is not null)),
  add constraint punch_ledger_card_open_adds
    check (reason <> 'card_open' or (delta > 0 and reward_id is not null));
create index punch_ledger_share_idx on public.punch_ledger (share_id) where share_id is not null;

comment on column public.rewards.visit_id is
  'The visit that filled the card. Null when a friend''s punches did; the card_full row in punch_ledger has the share.';
comment on column public.rewards.voided_at is
  'Set when the visit that filled the card is undone, or when its punches are shared or taken back.';

-- ---------------------------------------------------------------------------
-- Locks
-- ---------------------------------------------------------------------------

-- The lock of visits, redeem, undo and deleting an account, for several people. Always in the same
-- order, that of the lock's own number, so that two shares between the same people wait for each other
-- and never both wait.
create function private.lock_punches(p_people uuid[])
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_key integer;
begin
  for v_key in select distinct hashtext(p.id::text) from unnest(p_people) p(id) where p.id is not null order by 1 loop
    perform pg_advisory_xact_lock(hashtext('caffe.visit'), v_key);
  end loop;
end;
$$;

-- Before the lock above, for everything that touches the shares of a visit: sharing it and undoing it.
-- Whoever holds it can read who is in those shares, and then lock them.
create function private.lock_shares(p_visit_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('commotion.share'), hashtext(p_visit_id::text))
$$;

-- ---------------------------------------------------------------------------
-- Which punches are where
-- ---------------------------------------------------------------------------

-- The punches somebody still has at a brand, by where they came from: a visit, with its event perk and
-- without what was shared, or a share. held is how many, collected how many of those went with a reward
-- that was collected or ran out.
create function private.punch_sources(p_user_id uuid, p_brand_id uuid)
returns table (visit_id uuid, share_id uuid, held integer, collected integer)
language sql
stable
set search_path = ''
as $$
  with moves as (
    -- An undo row counts as the row it reverses.
    select coalesce(r.id, l.id) as id, coalesce(r.reason, l.reason) as reason, l.delta, l.visit_id, l.share_id
      from public.punch_ledger l
      left join public.punch_ledger r on r.id = l.reverses
     where l.user_id = p_user_id and l.brand_id = p_brand_id
  ), sources as (
    select m.visit_id, case when m.reason = 'share_in' then m.share_id end as share_id,
           min(m.id) as first_id, sum(m.delta)::integer as held
      from moves m
     where m.reason in ('visit', 'event_perk', 'share_out', 'share_in')
     group by 1, 2
    having sum(m.delta) > 0
  ), placed as (
    select s.*, sum(s.held) over (order by s.first_id) as upto from sources s
  ), full_cards as (
    select -l.delta as slots, r.redeemed_at is not null or r.expires_at <= now() as gone,
           sum(-l.delta) over (order by l.id) as upto
      from public.punch_ledger l
      join public.rewards r on r.id = l.reward_id
     where l.user_id = p_user_id and l.brand_id = p_brand_id and l.reason = 'card_full' and r.voided_at is null
  )
  select p.visit_id, p.share_id, p.held, coalesce((
           select sum(greatest(0, least(p.upto, f.upto) - greatest(p.upto - p.held, f.upto - f.slots)))
             from full_cards f where f.gone), 0)::integer
    from placed p
$$;

-- How many punches of a visit its payer can still share, whatever the time is.
create function private.punches_to_share(p_visit public.visits, p_brand_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when p_visit.undone_at is not null then 0 else greatest(0, least(
           p_visit.drinks - (select coalesce(sum(s.punches), 0) from private.punch_shares s where s.visit_id = p_visit.id),
           (select coalesce(sum(o.held - o.collected), 0)
              from private.punch_sources(p_visit.user_id, p_brand_id) o where o.visit_id = p_visit.id)))::integer end
$$;

-- ---------------------------------------------------------------------------
-- Taking punches off a card and putting them on one
-- ---------------------------------------------------------------------------

-- What the card is after so many punches leave it, and which full cards open for it: the newest one
-- first, and none while the running card has enough. slots is null on an empty card.
create function private.plan_take(
  p_user_id uuid, p_brand_id uuid, p_take integer, out punches integer, out slots integer, out opens bigint[]
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_full record;
begin
  select c.punches, c.slots into punches, slots
    from public.cards c where c.user_id = p_user_id and c.brand_id = p_brand_id;
  punches := coalesce(punches, 0);
  opens := '{}';
  for v_full in
    select l.id, -l.delta as slots
      from public.punch_ledger l
      join public.rewards r on r.id = l.reward_id
     where l.user_id = p_user_id and l.brand_id = p_brand_id and l.reason = 'card_full'
       and r.voided_at is null and r.redeemed_at is null and r.expires_at > now()
     order by l.id desc
  loop
    exit when punches >= p_take;
    punches := punches + v_full.slots;
    slots := v_full.slots;
    opens := opens || v_full.id;
  end loop;
  if punches < p_take then
    -- Whoever calls this asked punch_sources first.
    raise exception 'the card has fewer punches than are taken from it' using errcode = 'XX000';
  end if;
  punches := punches - p_take;
  if punches = 0 then
    slots := null;
  end if;
end;
$$;

-- Does it, except for the row of the punches themselves, which the caller writes. p_reason is how the
-- rows of the cards it opens are called: undo or card_open. The caller holds the person's lock. Returns
-- the rewards that went, [{id, reward_text}].
create function private.take_from_card(
  p_user_id uuid, p_brand_id uuid, p_take integer, p_reason text, p_share_id uuid, p_staff_id uuid
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_plan record;
  v_rewards jsonb;
begin
  perform 1 from public.cards c where c.user_id = p_user_id and c.brand_id = p_brand_id for update;
  select * into v_plan from private.plan_take(p_user_id, p_brand_id, p_take);

  insert into public.punch_ledger
    (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, reverses, share_id)
  select l.user_id, l.brand_id, l.cafe_id, -l.delta, p_reason, l.visit_id, l.reward_id, p_staff_id, l.id, p_share_id
    from public.punch_ledger l where l.id = any (v_plan.opens) order by l.id;
  with voided as (
    update public.rewards r set voided_at = now()
      from public.punch_ledger l
     where l.id = any (v_plan.opens) and r.id = l.reward_id
    returning r.id, r.reward_text
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'reward_text', v.reward_text) order by v.id), '[]'::jsonb)
    into v_rewards from voided v;

  update public.cards c
     set punches = v_plan.punches, slots = v_plan.slots, updated_at = now()
   where c.user_id = p_user_id and c.brand_id = p_brand_id;
  return v_rewards;
end;
$$;

-- What the friend reads in the list of 7.8. The two are friends, so it names the payer, unless they gave no
-- name, left, or one of the two hid or blocked the other.
create function private.share_title(p_share private.punch_shares)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((
           select private.first_name(u.id) from public.users u
            where u.id = p_share.from_user and u.display_name is not null
              and not private.kept_apart(p_share.from_user, p_share.to_user)), 'A friend')
         || ' shared ' || private.punches_text(p_share.punches) || ' with you'
$$;

-- A notice stays for 30 days, and the name in it must not outlast the account (D114) or a block (D117).
-- The payer's id goes when they leave and comes back when the account is restored; a block tells here too.
create function private.rename_share_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'punch_shares' then
    update public.notifications n set title = private.share_title(new)
     where n.user_id = new.to_user and n.source_key = 'share:' || new.id;
  else
    update public.notifications n set title = private.share_title(s)
      from private.punch_shares s
     where s.from_user in (new.user_id, new.blocked_user_id) and s.to_user in (new.user_id, new.blocked_user_id)
       and n.user_id = s.to_user and n.source_key = 'share:' || s.id;
  end if;
  return null;
end;
$$;

create trigger punch_shares_rename_notice
  after update of from_user on private.punch_shares
  for each row when (old.from_user is distinct from new.from_user)
  execute function private.rename_share_notices();
create trigger person_blocks_rename_notices
  after insert on private.person_blocks
  for each row execute function private.rename_share_notices();

-- A friend's punches onto a card, as private.punch_card does it for drinks: a full card becomes a
-- reward and the rest go on a new one. The caller holds the person's lock.
create function private.receive_share(p_share private.punch_shares)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_reward_life constant interval := interval '90 days';
  v_brand public.brands;
  v_cafe text;
  v_punches integer;
  v_slots integer;
  v_reward_id uuid;
  v_rewards uuid[] := '{}';
  v_item text;
  v_line text;
begin
  select b.* into v_brand from public.brands b where b.id = p_share.brand_id;
  select c.name into v_cafe from public.cafes c where c.id = p_share.cafe_id;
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
    v_rewards := v_rewards || v_reward_id;
    v_punches := v_punches - v_slots;
    v_slots := v_brand.card_slots;
  end loop;

  update public.cards c
     set punches = v_punches, slots = case when v_punches > 0 then v_slots end, updated_at = now()
   where c.user_id = p_share.to_user and c.brand_id = v_brand.id;

  -- The end as private.tell_visit says it. The list names the friend; the push, which anybody can read on
  -- a locked screen, names nobody (docs/contracts/pushes.md).
  v_item := private.reward_item(v_brand.reward_text);
  v_line := case
    when cardinality(v_rewards) = 0 then v_slots - v_punches || ' more for your reward.'
    when v_item ~ '^1 [aeiouAEIOU]' then 'Your card is full. An ' || substr(v_item, 3) || ' is ready.'
    when v_item ~ '^1 ' then 'Your card is full. A ' || substr(v_item, 3) || ' is ready.'
    else 'Your card is full. Your reward is ready.'
  end;
  perform private.tell(p_share.to_user, 'punches', private.share_title(p_share), 'At ' || v_cafe || '. ' || v_line,
    jsonb_build_object('screen', case when cardinality(v_rewards) > 0 then 'reward' else 'card' end,
                       'cafeId', p_share.cafe_id),
    'share:' || p_share.id,
    p_push_title => private.punches_text(p_share.punches) || ' from a friend at ' || v_cafe,
    p_push_body => v_line);
  foreach v_reward_id in array v_rewards loop
    perform private.tell(p_share.to_user, 'reward_ready', 'Reward ready at ' || v_cafe,
      v_item || '. Redeem at the counter.',
      jsonb_build_object('screen', 'reward', 'cafeId', p_share.cafe_id), 'reward:' || v_reward_id);
  end loop;
end;
$$;

revoke all on function
  private.lock_punches(uuid[]), private.lock_shares(uuid), private.punch_sources(uuid, uuid),
  private.punches_to_share(public.visits, uuid), private.plan_take(uuid, uuid, integer),
  private.take_from_card(uuid, uuid, integer, text, uuid, uuid), private.receive_share(private.punch_shares),
  private.share_title(private.punch_shares), private.rename_share_notices()
  from public, anon, authenticated;
