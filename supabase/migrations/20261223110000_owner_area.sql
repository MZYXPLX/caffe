-- C7: the café owner's area, "Manage café" (14.1, 14.2, 14.8, 14.9), and the perk of 14.3. Each
-- function answers the signed-in person about a café they own now, from their own account:
--   owner_cafes           the cafés they own; none means no "Manage café"
--   owner_cafe            the first screen: the week's numbers, reviews, look, punch card, staff
--   owner_look            icon and colour, and when it may change again
--   owner_save_look       saves a new look, once every 30 days
--   owner_event_perk      what the café gives people who come to an event
--   owner_set_event_perk  sets it
-- The reviews (14.4 to 14.7) are in 20261222210000_reviews_ranking.sql.
--
-- The look and the perk are all an owner changes here. The opening hours, photos, punch card and
-- staff are the Commotion team's (14.1), so they have no function.
--
-- Not here: event requests (count, accept, decline). The scan does not read the perk yet.
--
-- Errors by SQLSTATE:
--   42501  not signed in, or not this café's owner
--   P0002  no such event
--   22023  a value is missing or not on the list; 22P02 for a building or paint that does not exist
--   CF031  the owner changed the look less than 30 days ago
--   CF032  the look is the one the café has
--   CF033  the perk can no longer change: the event has started, or is not waiting or confirmed

-- When an owner last changed a café's look. The team's changes are not here.
create table private.owner_looks (
  cafe_id uuid primary key references public.cafes (id) on delete cascade,
  changed_at timestamptz not null default now(),
  changed_by uuid references public.users (id) on delete set null
);

-- What a café gives people who come to an event. No row: nothing. It belongs to the café that set
-- it, so an event that moves to another café starts again with nothing.
create table private.event_perks (
  event_id uuid primary key references public.events (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  -- The app's EventPerk. double_punch: each drink at the event gives 2 punches.
  perk text not null check (perk in ('none', 'double_punch')),
  set_by uuid references public.users (id) on delete set null,
  set_at timestamptz not null default now()
);

alter table private.owner_looks enable row level security;
alter table private.event_perks enable row level security;
revoke all on table private.owner_looks, private.event_perks from public, anon, authenticated;

create index rewards_redeemed_cafe_idx on public.rewards (redeemed_cafe_id, redeemed_at)
  where redeemed_at is not null;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- The caller's staff row as an owner of the café. Refuses everyone else.
create function private.cafe_owner_staff_id(p_cafe_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_staff uuid;
begin
  select s.id into v_staff
    from public.cafe_staff s
   where s.cafe_id = p_cafe_id and s.user_id = v_user and s.role = 'owner' and s.removed_at is null;
  if not found then
    raise exception 'only the café''s owner can do this' using errcode = '42501';
  end if;
  return v_staff;
end;
$$;

-- When an owner may next change the look; null when they may now. If the team changed it after
-- the owner did, the owner may change it at once: the café's own stamp is then the later one.
create function private.next_look_change(p_cafe_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select o.changed_at + interval '30 days'
    from private.owner_looks o
    join public.cafes c on c.id = o.cafe_id and c.look_changed_at = o.changed_at
   where o.cafe_id = p_cafe_id
     and o.changed_at + interval '30 days' > now()
$$;

-- The last 7 full days in Lahore against the 7 before:
--   {from, to, visits, punches, rewards, new_cards, days [{day, visits}]}
-- from, to and day are the starts of days; days has the oldest first. Each number is {now, before}.
-- Undone visits count nowhere. Rewards are those redeemed here. A new card belongs to the café
-- where the customer got their first punch, so a chain's cafés do not count it twice.
create function private.owner_week(p_cafe_id uuid)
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
    select s.user_id, s.created_at, s.n, l.id as ledger_id, l.brand_id, l.delta
      from seen s
      join public.punch_ledger l on l.visit_id = s.id and l.reason = 'visit'
  ), joined as (
    select p.n
      from punched p
     where not exists (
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

-- ---------------------------------------------------------------------------
-- Manage café (14.1, 14.2)
-- ---------------------------------------------------------------------------

-- The partner cafés the caller owns, for Profile and the switch next to the name.
create function public.owner_cafes()
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name
    from public.cafe_staff s
    join public.cafes c on c.id = s.cafe_id
   where s.user_id = (select auth.uid()) and s.role = 'owner' and s.removed_at is null
     and c.status = 'live'
   order by c.name, c.id
$$;

-- {cafe_id, staff_id, first_week, week, reviews {rating, count, rank, no_reply},
--  look {building, paint}, punch_card {slots, reward_text}, staff}
-- week is private.owner_week, or null in the first week: until a visit counts here there are no
-- numbers and no chart (14.2). staff has the names of the baristas. No customer is named.
create function public.owner_cafe(p_cafe_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff uuid := private.cafe_owner_staff_id(p_cafe_id);
  v_first_week boolean := not exists (
    select 1 from public.visits v where v.cafe_id = p_cafe_id and v.undone_at is null);
  -- The same count as the "No reply yet" filter this row opens.
  v_reviews jsonb := public.owner_reviews(p_cafe_id, 'all', 1, 0);
begin
  return (
    select jsonb_build_object(
      'cafe_id', c.id,
      'staff_id', v_staff,
      'first_week', v_first_week,
      'week', case when not v_first_week then private.owner_week(c.id) end,
      'reviews', jsonb_build_object(
        'rating', v_reviews -> 'rating', 'count', v_reviews -> 'count',
        'rank', v_reviews -> 'rank', 'no_reply', v_reviews #> '{counts,no_reply}'),
      'look', jsonb_build_object('building', c.building, 'paint', c.paint),
      'punch_card', jsonb_build_object('slots', b.card_slots, 'reward_text', b.reward_text),
      'staff', coalesce((
        select jsonb_agg(s.display_name order by s.created_at, s.display_name)
          from public.cafe_staff s
         where s.cafe_id = c.id and s.role = 'barista' and s.removed_at is null), '[]'::jsonb))
      from public.cafes c
      join public.brands b on b.id = c.brand_id
     where c.id = p_cafe_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Icon and colour (14.8, 14.9)
-- ---------------------------------------------------------------------------

-- {cafe_id, building, paint, next_change_at}. next_change_at is null when it may change now.
create function public.owner_look(p_cafe_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.cafe_owner_staff_id(p_cafe_id);
  return (
    select jsonb_build_object('cafe_id', c.id, 'building', c.building, 'paint', c.paint,
                              'next_change_at', private.next_look_change(c.id))
      from public.cafes c where c.id = p_cafe_id);
end;
$$;

-- Saves a new look and returns owner_look. Everyone reads it from cafes the next time they look.
create function public.owner_save_look(
  p_cafe_id uuid,
  p_building public.cafe_building,
  p_paint public.cafe_paint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cafe public.cafes;
  v_at timestamptz;
begin
  perform private.cafe_owner_staff_id(p_cafe_id);
  if p_building is null or p_paint is null then
    raise exception 'pick a building and a colour' using errcode = '22023';
  end if;
  -- One save at a time, so two owners cannot both use the same turn.
  select * into v_cafe from public.cafes c where c.id = p_cafe_id for update;
  if private.next_look_change(p_cafe_id) is not null then
    raise exception 'the look changes once every 30 days' using errcode = 'CF031';
  end if;
  if (v_cafe.building, v_cafe.paint) = (p_building, p_paint) then
    raise exception 'the café looks like this already' using errcode = 'CF032';
  end if;

  update public.cafes c set building = p_building, paint = p_paint
   where c.id = p_cafe_id
  returning c.look_changed_at into v_at;
  insert into private.owner_looks (cafe_id, changed_at, changed_by)
  values (p_cafe_id, v_at, (select auth.uid()))
  on conflict (cafe_id) do update
    set changed_at = excluded.changed_at, changed_by = excluded.changed_by;
  return public.owner_look(p_cafe_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- What the café gives people who come to an event (14.3)
-- ---------------------------------------------------------------------------

-- none or double_punch.
create function public.owner_event_perk(p_event_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cafe uuid;
begin
  perform private.require_signed_in();
  select e.cafe_id into v_cafe from public.events e where e.id = p_event_id;
  if not found then
    raise exception 'no such event' using errcode = 'P0002';
  end if;
  perform private.cafe_owner_staff_id(v_cafe);
  return coalesce((select p.perk from private.event_perks p
                    where p.event_id = p_event_id and p.cafe_id = v_cafe), 'none');
end;
$$;

-- Sets the perk until the event starts, and returns it.
create function public.owner_set_event_perk(p_event_id uuid, p_perk text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  perform private.require_signed_in();
  select * into v_event from public.events e where e.id = p_event_id for share;
  if not found then
    raise exception 'no such event' using errcode = 'P0002';
  end if;
  perform private.cafe_owner_staff_id(v_event.cafe_id);
  if p_perk is null or p_perk not in ('none', 'double_punch') then
    raise exception 'no such perk' using errcode = '22023';
  end if;
  if v_event.status not in ('requested', 'confirmed') or v_event.starts_at <= now() then
    raise exception 'the perk can no longer change' using errcode = 'CF033';
  end if;

  insert into private.event_perks (event_id, cafe_id, perk, set_by)
  values (p_event_id, v_event.cafe_id, p_perk, (select auth.uid()))
  on conflict (event_id) do update
    set cafe_id = excluded.cafe_id, perk = excluded.perk, set_by = excluded.set_by,
        set_at = excluded.set_at;
  return p_perk;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what. Nothing in private is callable by a client.
-- ---------------------------------------------------------------------------
revoke all on function private.cafe_owner_staff_id(uuid), private.next_look_change(uuid),
  private.owner_week(uuid)
  from public, anon, authenticated;

revoke all on function public.owner_cafes(), public.owner_cafe(uuid), public.owner_look(uuid),
  public.owner_save_look(uuid, public.cafe_building, public.cafe_paint),
  public.owner_event_perk(uuid), public.owner_set_event_perk(uuid, text)
  from public, anon;

grant execute on function public.owner_cafes(), public.owner_cafe(uuid), public.owner_look(uuid),
  public.owner_save_look(uuid, public.cafe_building, public.cafe_paint),
  public.owner_event_perk(uuid), public.owner_set_event_perk(uuid, text)
  to authenticated, service_role;
