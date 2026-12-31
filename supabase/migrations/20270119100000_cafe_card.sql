-- A café with or without a punch card (docs/LAUNCH-FLOWS.md, "Two kinds of café"). Every café in the city is on
-- the map; only some have a card. Until now status 'live' said both.
--
--   status = 'live'   people can see the café: map, lists, search, its page, reviews and ranks, a hangout's place.
--   has_card          it has a punch card: punches, rewards, the counter, staff and owners, challenges, events.
--
-- What needs a card asks for both. supabase/README.md, "A café with or without a punch card", has the rules.

-- ---------------------------------------------------------------------------
-- 1. The switch
-- ---------------------------------------------------------------------------
alter table public.cafes
  alter column brand_id drop not null,
  add column has_card boolean not null default false,
  add column card_since timestamptz;

comment on column public.cafes.status is 'live: people can see it. Whether it has a punch card is has_card.';
comment on column public.cafes.has_card is 'It has a punch card, and with it staff, a counter phone, challenges and events.';
comment on column public.cafes.card_since is 'Since when it has its card. "New" on the map is the first 30 days from here.';

-- Every café there is today was added with a card. The ones left out were never opened and nothing happened there.
update public.cafes c
   set has_card = true, card_since = coalesce(c.live_at, c.created_at)
 where c.status = 'live'
    or exists (select 1 from public.cafe_staff s where s.cafe_id = c.id)
    or exists (select 1 from public.visits v where v.cafe_id = c.id)
    or exists (select 1 from public.counter_devices d where d.cafe_id = c.id)
    or exists (select 1 from public.events e where e.cafe_id = c.id);

alter table public.cafes
  add constraint cafes_card_needs_brand check (not has_card or (brand_id is not null and card_since is not null));

-- As before, and the day the café got its card. One that opens for the first time with a card is new from that
-- day, not from the day the team typed it in. A date given in the same statement is kept.
create or replace function private.cafes_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'live' then
      new.live_at := coalesce(new.live_at, new.created_at);
    end if;
    if new.has_card then
      new.card_since := coalesce(new.card_since, new.live_at, new.created_at);
    end if;
    return new;
  end if;
  if new.status = 'live' then
    new.live_at := coalesce(new.live_at, now());
  end if;
  if new.has_card and (new.card_since is null
     or (new.card_since is not distinct from old.card_since
         and (not old.has_card or (old.live_at is null and new.live_at is not null)))) then
    new.card_since := now();
  end if;
  if (new.building, new.paint) is distinct from (old.building, old.paint) then
    new.look_changed_at := now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Nobody works at a café without a card, and no phone is its counter. Whoever was there when a card was taken
--    away stays on the list, and can do nothing: see 3.
-- ---------------------------------------------------------------------------
create function private.needs_card()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A café that does not exist is for the foreign key to refuse.
  if exists (select 1 from public.cafes c where c.id = new.cafe_id and not c.has_card) then
    perform private.refuse_event('55000', 'no_card', 'this café has no punch card');
  end if;
  return new;
end;
$$;
revoke all on function private.needs_card() from public, anon, authenticated;

create trigger cafe_staff_needs_card before insert on public.cafe_staff
  for each row execute function private.needs_card();
-- Somebody put back on the list by the team. An account that comes back (private.restore_account) is not refused.
create trigger cafe_staff_back_needs_card before update on public.cafe_staff
  for each row when (new.cafe_id is distinct from old.cafe_id
                     or (old.removed_at is not null and new.removed_at is null and new.user_id is not distinct from old.user_id))
  execute function private.needs_card();
create trigger counter_devices_needs_card before insert on public.counter_devices
  for each row execute function private.needs_card();

-- ---------------------------------------------------------------------------
-- 3. The functions that change by a few words. Each is otherwise as it was; a text that is not there exactly once
--    stops the migration.
-- ---------------------------------------------------------------------------
do $$
declare
  c_live constant text := 'c.status = ''live''';
  c_with_card constant text := 'c.status = ''live'' and c.has_card';
  c_brand constant text := 'join public.brands b on b.id = c.brand_id';
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      -- Events, only at a café with a card for now.
      (1, 'private.check_event_time', c_live, c_with_card),
      -- The neighbourhood tells which café an event is at when only one there could hold it.
      (2, 'private.area_tells', 'o.status = ''live''', 'o.status = ''live'' and o.has_card'),
      -- Challenges, seasons and the boards.
      (3, 'private.challenge_cafes_left', c_live, c_with_card),
      (4, 'public.create_challenge', c_live, c_with_card),
      (5, 'private.open_month', c_live, c_with_card),
      (6, 'private.close_seasons', c_live, c_with_card),
      (7, 'public.season_board', c_live, c_with_card),
      (8, 'public.community_board', c_live, c_with_card),
      -- Owners.
      (9, 'public.owner_cafes', c_live, c_with_card),
      (10, 'public.is_owner_at', 'from public.cafe_staff s',
        'from public.cafe_staff s join public.cafes c on c.id = s.cafe_id and c.has_card'),
      (11, 'private.cafe_owner_staff_id', 'from public.cafe_staff s',
        'from public.cafe_staff s join public.cafes c on c.id = s.cafe_id and c.has_card'),
      -- The counter. Without a card the phone is not a counter (CF001) and no shift runs (CF003), so nothing is
      -- scanned, redeemed or undone there. The app knows both answers.
      (12, 'private.counter_device_for', 'join public.counter_devices d on d.id = k.counter_device_id',
        'join public.counter_devices d on d.id = k.counter_device_id join public.cafes c on c.id = d.cafe_id and c.has_card'),
      (13, 'private.live_shift', 'join public.cafe_staff s on s.id = sh.cafe_staff_id',
        'join public.cafe_staff s on s.id = sh.cafe_staff_id join public.cafes c on c.id = sh.cafe_id and c.has_card'),
      -- Role links: none is made for a café without a card, and one made before counts as withdrawn.
      (14, 'private.new_role_link', 'if p_staff_id is not null and not exists (',
        'if not exists (select 1 from public.cafes c where c.id = p_cafe_id and c.has_card) then'
          || ' perform private.refuse_event(''55000'', ''no_card'', ''this café has no punch card''); end if;'
          || E'\n    if p_staff_id is not null and not exists ('),
      (15, 'private.open_role_link', 'elsif l.withdrawn_at is not null then',
        'elsif l.withdrawn_at is not null'
          || E'\n     or (l.cafe_id is not null and not exists (select 1 from public.cafes c where c.id = l.cafe_id and c.has_card)) then'),
      -- Whether a text names the place: a café without a brand has a name too. With no row it named nothing, and
      -- the title of an event or a hangout would have told everybody where it is.
      (16, 'private.names_place', c_brand, 'left ' || c_brand),
      (17, 'private.check_title_and_place', c_brand, 'left ' || c_brand),
      -- The sample world: its cafés have a card.
      (18, 'private.sample_cafes', 'area, hours, status, created_at)', 'area, hours, status, has_card, created_at)'),
      (19, 'private.sample_cafes', 'r.id::text), ''live'',', 'r.id::text), ''live'', true,'),
      (20, 'private.sample_adopt_cafes', c_live, c_with_card),
      (21, 'private.sample_extra_visit', c_live, c_with_card),
      (22, 'private.sample_community_board', c_live, c_with_card),
      (23, 'private.sample_dress_cafes', c_brand, 'left ' || c_brand),
      (24, 'private.sample_dress_cafes', 'live_at = d.live_at,',
        'live_at = d.live_at, card_since = case when c.has_card then d.live_at else c.card_since end,'),
      (25, 'private.sample_dress_cafes', '(c.building, c.paint, c.live_at, c.short_name)',
        '(c.building, c.paint, c.live_at, case when c.has_card then c.card_since end, c.short_name)'),
      (26, 'private.sample_dress_cafes', '(d.building, d.paint, d.live_at, coalesce(',
        '(d.building, d.paint, d.live_at, case when c.has_card then d.live_at end, coalesce(')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;
