-- One-time cards, for bills paid at the table (the owner's direction of 23 Dec 2026, section 8).
-- The team prints cards for a café. A barista on a shift switches one on with a number of drinks, and
-- the customer scans it with their own phone. For the screens: docs/contracts/one-time-cards.md.
--
--   private.card_batches     cards made and printed together; the team can withdraw a batch
--   private.one_time_cards   one row per printed card, with who switched it on, when, and its use
--   private.card_tries       refused tries of a person, to limit guessing
--
-- One card, one day, one use. The first time a card is switched on fixes its day. On that day it can
-- be switched off and on again until it is used. After that it is dead for good, so a photo of a card
-- that has been on a table is worth nothing.
--
-- The code is 16 random bytes, hex encoded, in the link https://thecommotion.app/c/<code>. Only its
-- SHA-256 digest is stored, and a card is found by digest, as a counter phone's secret is.
--
-- Nothing here is readable by a client: everything goes through the functions of the next three files.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table private.card_batches (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  made_at timestamptz not null default now(),
  made_by uuid references public.users (id) on delete set null,
  withdrawn_at timestamptz,
  withdrawn_by uuid references public.users (id) on delete set null
);
create index card_batches_cafe_idx on private.card_batches (cafe_id, made_at desc);
alter table private.card_batches enable row level security;
revoke all on table private.card_batches from public, anon, authenticated;

create table private.one_time_cards (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references private.card_batches (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  -- Printed on the card, so staff and the team can say which one they mean.
  number integer not null check (number > 0),
  code_hash bytea not null unique check (octet_length(code_hash) = 32),
  -- The last time it was switched on: the drinks, by whose shift, and when. works_until is set the
  -- first time and never moves.
  drinks smallint check (drinks between 1 and 20),
  staff_id uuid references public.cafe_staff (id),
  switched_on_at timestamptz,
  works_until timestamptz,
  switched_off_at timestamptz,
  switched_off_staff_id uuid references public.cafe_staff (id),
  -- used_by goes null when the account does. used_at stays, so the card stays used.
  used_at timestamptz,
  used_by uuid references public.users (id) on delete set null,
  visit_id uuid unique references public.visits (id) on delete set null,
  constraint one_time_cards_cafe_number_key unique (cafe_id, number),
  constraint one_time_cards_on_together check (
    num_nulls(drinks, staff_id, switched_on_at, works_until) in (0, 4)
  ),
  constraint one_time_cards_off_together check (
    (switched_off_at is null) = (switched_off_staff_id is null)
    and (switched_off_at is null or switched_on_at is not null)
  ),
  constraint one_time_cards_used_while_on check (
    used_at is null or (switched_on_at is not null and switched_off_at is null)
  )
);
create index one_time_cards_batch_idx on private.one_time_cards (batch_id);
create index one_time_cards_on_idx on private.one_time_cards (cafe_id, works_until)
  where used_at is null and works_until is not null;
create index one_time_cards_used_idx on private.one_time_cards (cafe_id, used_at desc) where used_at is not null;
create index one_time_cards_used_by_idx on private.one_time_cards (used_by, staff_id, used_at)
  where used_by is not null;
alter table private.one_time_cards enable row level security;
revoke all on table private.one_time_cards from public, anon, authenticated;

create table private.card_tries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index card_tries_user_idx on private.card_tries (user_id, tried_at desc);
alter table private.card_tries enable row level security;
revoke all on table private.card_tries from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- A visit by card, and the flag for one person using many cards of one barista
-- ---------------------------------------------------------------------------

-- visits_method_fields already asks for no code window and no device of any method but 'pass'.
alter table public.visits
  drop constraint visits_method_check,
  add constraint visits_method_check check (method in ('pass', 'phone', 'card'));
comment on column public.visits.method is
  'pass: the customer''s check-in pass was scanned. phone: staff added them by number at the counter. card: the customer scanned a one-time card, and staff_id is who switched it on.';

-- Added to whatever kinds there are, so a kind another migration brought stays.
do $$
declare
  v_rule text;
begin
  select pg_get_expr(c.conbin, c.conrelid) into strict v_rule
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.flags'::regclass and c.conname = 'flags_kind_check';
  execute format('alter table public.flags drop constraint flags_kind_check,
                    add constraint flags_kind_check check ((%s) or kind = ''card_customer'')', v_rule);
end;
$$;
create unique index flags_card_customer_open_idx on public.flags (staff_id, user_id)
  where kind = 'card_customer' and status = 'open';

-- ---------------------------------------------------------------------------
-- Helpers. No client can call them.
-- ---------------------------------------------------------------------------

-- The code in what a camera read: the link, or the code alone. null when it is neither.
create function private.one_time_card_code(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower((regexp_match(btrim(coalesce(p_text, '')),
    '^(?:https?://(?:www\.)?thecommotion\.app/c/)?([0-9a-f]{32})/?(?:[?#].*)?$', 'i'))[1])
$$;

-- When a café's day ends: at midnight in Lahore or when it closes, whichever is later. After midnight
-- it is still the day before while a café that opened then is open. Hours are read as in
-- private.inside_cafe_hours: by the day the café opens, and a close at or before the open is after
-- midnight. Without hours it is midnight.
create function private.cafe_day_end(p_hours jsonb, p_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  with l as (
    select p_at at time zone 'Asia/Karachi' as at, (p_at at time zone 'Asia/Karachi')::date as today
  ), spans as (
    select d.day, t.closes + case when t.closes <= t.opens then interval '1 day' else interval '0' end as closes
      from l
      cross join lateral (values (l.today), (l.today - 1)) d(day)
      cross join lateral (
        select p_hours -> (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
                 [extract(isodow from d.day)::integer] as spans) w
      cross join lateral jsonb_array_elements(
        case jsonb_typeof(w.spans) when 'array' then w.spans else '[]'::jsonb end) h(span)
      cross join lateral (select d.day + (h.span ->> 0)::time as opens,
                                 d.day + (h.span ->> 1)::time as closes) t
  )
  select coalesce(
           (select max(s.closes) from spans s where s.day = l.today - 1 and s.closes > l.at),
           greatest((l.today + 1)::timestamp, (select max(s.closes) from spans s where s.day = l.today))
         ) at time zone 'Asia/Karachi'
    from l
$$;

-- new, on, off, used, over or withdrawn. A card switched on by someone who has left the staff since is
-- off: another barista can switch it on.
create function private.one_time_card_state(p_card private.one_time_cards)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_card.used_at is not null then 'used'
    when (select b.withdrawn_at from private.card_batches b where b.id = p_card.batch_id) is not null then 'withdrawn'
    when p_card.switched_on_at is null then 'new'
    when p_card.works_until <= now() then 'over'
    when p_card.switched_off_at is not null
      or (select s.removed_at from public.cafe_staff s where s.id = p_card.staff_id) is not null then 'off'
    else 'on'
  end
$$;

-- A card as the counter phone shows it.
create function private.one_time_card_item(p_card private.one_time_cards)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_card.id,
    'number', p_card.number,
    'state', private.one_time_card_state(p_card),
    'drinks', p_card.drinks,
    'switched_on_at', p_card.switched_on_at,
    'switched_on_by', (select s.display_name from public.cafe_staff s where s.id = p_card.staff_id),
    'works_until', p_card.works_until,
    'used_at', p_card.used_at,
    'customer', case when p_card.used_by is not null then private.customer_name(p_card.used_by) end,
    'visit_id', p_card.visit_id,
    'undone', exists (select 1 from public.visits v where v.id = p_card.visit_id and v.undone_at is not null)
  )
$$;

revoke all on function private.one_time_card_code(text), private.cafe_day_end(jsonb, timestamptz),
  private.one_time_card_state(private.one_time_cards), private.one_time_card_item(private.one_time_cards)
  from public, anon, authenticated;
