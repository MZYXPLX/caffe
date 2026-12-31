-- "Ask for a punch card here", and a café that gets its card (docs/LAUNCH-FLOWS.md, flows 5, 22 and 24).
-- supabase/README.md, "Asking for a punch card, and giving one", has the rules.
--
-- For the app:   ask_for_card, my_card_asks
-- For the team:  team_card_asks, team_cafes, team_give_card
-- For a café:    owner_cafe also answers asked_for_card
-- For piece 3a:  private.add_cafe_visit
--
-- Errors, the reason in DETAIL:
--   42501  not signed in, or not the team
--   P0002  not_found  no such café that people can see, or no such café or brand for the team
--   55000  has_card   the café has a punch card already
--   22023  cafes      no café, or more than 100 in one go
--   22023  brand      neither a brand there is nor a whole new one, or both
--   23514  a new brand outside the limits of public.brands

-- ---------------------------------------------------------------------------
-- 1. Who asked where, and how many. The rows go with the account; the totals have no names and stay.
-- ---------------------------------------------------------------------------
create table private.card_asks (
  user_id uuid not null references public.users (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  asked_at timestamptz not null default now(),
  -- When they were told that the café has its card. Set once: a card taken away and given again tells nobody twice.
  told_at timestamptz,
  primary key (user_id, cafe_id)
);
create index card_asks_cafe_idx on private.card_asks (cafe_id);

create table private.card_ask_months (
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  -- The first day of the month in Lahore.
  month date not null check (extract(day from month) = 1),
  asks integer not null check (asks > 0),
  primary key (cafe_id, month)
);

alter table private.card_asks enable row level security;
alter table private.card_ask_months enable row level security;
revoke all on table private.card_asks, private.card_ask_months from public, anon, authenticated;

-- Everybody who ever asked for a card at this café.
create function private.card_asked(p_cafe_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(k.asks), 0)::integer from private.card_ask_months k where k.cafe_id = p_cafe_id
$$;

-- ---------------------------------------------------------------------------
-- 2. Asking. Both answer with every café this person has asked for.
-- ---------------------------------------------------------------------------
create function public.my_card_asks()
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  return coalesce((select array_agg(a.cafe_id order by a.asked_at, a.cafe_id)
                     from private.card_asks a where a.user_id = v_user), '{}');
end;
$$;

-- A second tap changes nothing and answers the same, also once the café has its card.
create function public.ask_for_card(p_cafe_id uuid)
returns uuid[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
  v_has_card boolean;
begin
  if not exists (select 1 from private.card_asks a where a.user_id = v_user and a.cafe_id = p_cafe_id) then
    -- Whoever gives this café its card at this moment waits, and then tells this person too; or was first, and
    -- then there is nothing to ask for.
    select c.has_card into v_has_card
      from public.cafes c
     where c.id = p_cafe_id and c.status = 'live'
       for share;
    if not found then
      perform private.refuse_event('P0002', 'not_found', 'no such café');
    end if;
    if v_has_card then
      perform private.refuse_event('55000', 'has_card', 'this café has a punch card already');
    end if;
    insert into private.card_asks (user_id, cafe_id) values (v_user, p_cafe_id) on conflict do nothing;
    if found then
      insert into private.card_ask_months as k (cafe_id, month, asks)
      values (p_cafe_id, date_trunc('month', now() at time zone 'Asia/Karachi')::date, 1)
      on conflict (cafe_id, month) do update set asks = k.asks + 1;
    end if;
  end if;
  return public.my_card_asks();
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. "Juniper now has a punch card", to everybody who asked and was not told yet. On the table itself, so that it
--    goes out whichever way the card is given: the team's function, the admin, or SQL by hand. A café nobody can
--    see yet tells them on the day it goes live.
-- ---------------------------------------------------------------------------
insert into private.notice_kinds (kind, switch, channel, urgent, lasts)
values ('card_here', 'rewards', 'cards', false, '12 hours');

create function private.tell_card_asks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward constant text := (select b.reward_text from public.brands b where b.id = new.brand_id);
  r record;
begin
  -- The lock waits for an account that is being deleted; its row here is then gone, and nobody is told.
  for r in
    select a.user_id
      from private.card_asks a
      join public.users u on u.id = a.user_id
     where a.cafe_id = new.id and a.told_at is null
     order by a.user_id
       for key share of u
  loop
    perform private.tell(r.user_id, 'card_here', new.name || ' now has a punch card', v_reward,
      jsonb_build_object('screen', 'cafe', 'cafeId', new.id), 'card_here:' || new.id);
  end loop;
  update private.card_asks a set told_at = now() where a.cafe_id = new.id and a.told_at is null;
  return null;
end;
$$;

create trigger cafes_tell_card_asks after update on public.cafes
  for each row when (new.has_card and new.status = 'live' and not (old.has_card and old.status = 'live'))
  execute function private.tell_card_asks();

-- ---------------------------------------------------------------------------
-- 4. The team
-- ---------------------------------------------------------------------------

-- How many people asked, the most asked first. For the cafés given, or for every café somebody asked for.
--   total   how many cafés there are in all, for the pages
--   people  how many different people would be told if all of them got a card now
--   cafes   [{id, name, area, city, status, has_card, asked, waiting, months [{month "2027-01", asked}]}]
-- asked is everybody who ever asked, waiting who would be told. Never who.
create function public.team_card_asks(p_cafe_ids uuid[] default null, p_offset integer default 0, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (
    with chosen as materialized (
      select c.id, c.name, c.area, c.city, c.status, c.has_card, private.card_asked(c.id) as asked
        from public.cafes c
       where case when p_cafe_ids is null
               then exists (select 1 from private.card_ask_months k where k.cafe_id = c.id)
               else c.id = any (p_cafe_ids) end
    ), page as (
      select x.* from chosen x
       order by x.asked desc, x.name, x.id
       limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from chosen),
      'people', (select count(distinct a.user_id) from private.card_asks a join chosen x on x.id = a.cafe_id
                  where a.told_at is null),
      'cafes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'area', p.area, 'city', p.city, 'status', p.status, 'has_card', p.has_card,
          'asked', p.asked,
          'waiting', (select count(*) from private.card_asks a where a.cafe_id = p.id and a.told_at is null),
          'months', coalesce((
            select jsonb_agg(jsonb_build_object('month', to_char(k.month, 'YYYY-MM'), 'asked', k.asks) order by k.month desc)
              from private.card_ask_months k where k.cafe_id = p.id), '[]'::jsonb))
          order by p.asked desc, p.name, p.id)
          from page p), '[]'::jsonb)));
end;
$$;

-- The list of cafés, by name, in pages: {total, cafes [{id, name, brand, area, city, status, has_card, staff,
-- has_owner, asked}]}. The search matches the name as the app's search does; p_card true or false is the filter.
create function public.team_cafes(
  p_search text default null, p_card boolean default null, p_offset integer default 0, p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_words constant text[] := private.search_words(coalesce(p_search, ''));
begin
  perform private.require_team();
  return (
    with found as materialized (
      select c.id, c.name, c.brand_id, c.area, c.city, c.status, c.has_card
        from public.cafes c
       where (p_card is null or c.has_card = p_card)
         and (cardinality(v_words) = 0 or private.name_matches(c.name, v_words)
              or private.name_matches(c.short_name, v_words))
    ), page as (
      select f.* from found f
       order by f.name, f.id
       limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from found),
      'cafes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'brand', b.name, 'area', p.area, 'city', p.city, 'status', p.status,
          'has_card', p.has_card, 'staff', s.staff, 'has_owner', s.has_owner, 'asked', private.card_asked(p.id))
          order by p.name, p.id)
          from page p
          left join public.brands b on b.id = p.brand_id
         cross join lateral (
           select count(*) as staff, coalesce(bool_or(x.role = 'owner'), false) as has_owner
             from public.cafe_staff x where x.cafe_id = p.id and x.removed_at is null) s), '[]'::jsonb)));
end;
$$;

-- Gives one or several cafés their card, all or none: with a brand there is, or with a new one made here. The date
-- and telling who asked are the table's own (private.cafes_stamp, private.tell_card_asks).
-- Answers {brand_id, cafes, told}: how many cafés, and how many different people were told.
create function public.team_give_card(
  p_cafe_ids uuid[], p_brand_id uuid default null,
  p_brand_name text default null, p_card_slots integer default null, p_reward_text text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids constant uuid[] := array(select distinct x.id from unnest(p_cafe_ids) x(id) where x.id is not null);
  v_new constant integer := num_nonnulls(p_brand_name, p_card_slots, p_reward_text);
  v_brand uuid := p_brand_id;
  v_there integer;
begin
  perform private.require_team();
  if cardinality(v_ids) not between 1 and 100 then
    perform private.refuse_event('22023', 'cafes', 'choose 1 to 100 cafés');
  end if;
  if v_new <> (case when p_brand_id is null then 3 else 0 end) then
    perform private.refuse_event('22023', 'brand', 'choose a brand, or give the name, slots and reward of a new one');
  end if;

  perform 1 from public.cafes c where c.id = any (v_ids) order by c.id for no key update;
  get diagnostics v_there = row_count;
  if v_there <> cardinality(v_ids) or (p_brand_id is not null and not exists (
       select 1 from public.brands b where b.id = p_brand_id)) then
    perform private.refuse_event('P0002', 'not_found', 'no such café or brand');
  end if;
  if exists (select 1 from public.cafes c where c.id = any (v_ids) and c.has_card) then
    perform private.refuse_event('55000', 'has_card', 'one of these cafés has a punch card already');
  end if;

  if v_brand is null then
    insert into public.brands (name, card_slots, reward_text)
    values (btrim(p_brand_name), p_card_slots, btrim(p_reward_text))
    returning id into v_brand;
  end if;
  update public.cafes c set brand_id = v_brand, has_card = true where c.id = any (v_ids);

  return jsonb_build_object('brand_id', v_brand, 'cafes', v_there,
    'told', (select count(distinct a.user_id) from private.card_asks a where a.cafe_id = any (v_ids) and a.told_at = now()));
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. A café's visits per month, as numbers without names. Piece 3a calls private.add_cafe_visit in the transaction
--    of each check-in at a café without a card. The numbers stay when the café joins, and when the check-ins behind
--    them are deleted. The count people see is another one and starts at cafes.card_since.
-- ---------------------------------------------------------------------------
create table private.cafe_visit_months (
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  visits integer not null check (visits > 0),
  primary key (cafe_id, month)
);
alter table private.cafe_visit_months enable row level security;
revoke all on table private.cafe_visit_months from public, anon, authenticated;

create function private.add_cafe_visit(p_cafe_id uuid, p_at timestamptz default now())
returns void
language sql
volatile
set search_path = ''
as $$
  insert into private.cafe_visit_months as k (cafe_id, month, visits)
  values (p_cafe_id, date_trunc('month', p_at at time zone 'Asia/Karachi')::date, 1)
  on conflict (cafe_id, month) do update set visits = k.visits + 1
$$;

-- ---------------------------------------------------------------------------
-- 6. Two functions with one more field each, otherwise as they were. A text that is not there exactly once stops
--    the migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.mark, x.adds from (values
      -- The café sees the number, never who.
      ('public.owner_cafe', '''look'', jsonb_build_object(',
        '''asked_for_card'', private.card_asked(c.id),' || E'\n      '),
      -- "Export my data" (7.3).
      ('public.my_data', '''communities'', (select',
        '''card_requests'', (select coalesce(jsonb_agg(jsonb_build_object(''cafe'', k.name, ''at'', a.asked_at)'
          || ' order by a.asked_at, k.name), ''[]'')'
          || E'\n                         from private.card_asks a join public.cafes k on k.id = a.cafe_id where a.user_id = v_user),'
          || E'\n      ')
    ) x(f, mark, adds)
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.mark), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.mark;
    end if;
    execute replace(v_body, r.mark, r.adds || r.mark);
  end loop;
end $$;

revoke all on function
  private.card_asked(uuid), private.tell_card_asks(), private.add_cafe_visit(uuid, timestamptz),
  public.my_card_asks(), public.ask_for_card(uuid), public.team_card_asks(uuid[], integer, integer),
  public.team_cafes(text, boolean, integer, integer), public.team_give_card(uuid[], uuid, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.my_card_asks(), public.ask_for_card(uuid) to authenticated;
grant execute on function public.team_card_asks(uuid[], integer, integer), public.team_cafes(text, boolean, integer, integer),
  public.team_give_card(uuid[], uuid, text, integer, text) to authenticated, service_role;
