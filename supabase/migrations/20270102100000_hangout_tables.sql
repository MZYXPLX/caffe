-- Hangouts (D98, D130; owner's direction of 23 Dec 2026, section 7), first part: the tables, and who may
-- see what. The contract is docs/contracts/hangouts.md.
--
-- The place is a secret. It has a table of its own, private.hangout_places, and one function gives it to a
-- client: private.hangout_place. What reads or changes a hangout never has the place in its hands, and an
-- error about a hangout's row cannot repeat it.
--
-- private.hangout_access is the one answer to who sees a hangout. It is worked out at every call from how
-- people stand now: verified, a woman, blocked, suspended. Nothing of that is stored here.
--
-- Refusals raise. DETAIL holds the word. New, by SQLSTATE:
--   CF180  one_open                  they have a hangout to come already; HINT has its id
--   CF181  full
--   CF182  declined                  declined or removed: they cannot ask again
--   CF183  cancelled, started, over  too late for this
--   CF184  women                     only a verified woman can make one women-only
--   CF185  going, who                fewer people than are going; who can ask is fixed
--   CF186  place_in_title            everybody reads the title

create table private.hangouts (
  id uuid primary key default gen_random_uuid(),
  -- Null once they deleted their account. The row stays, for the number on the other people's pages.
  starter_id uuid references public.users (id) on delete set null,
  title text not null check (char_length(title) between 1 and 60),
  starts_at timestamptz not null,
  -- How many can come, without the starter.
  people integer not null check (people between 2 and 8),
  women_only boolean not null default false,
  -- What everybody may know of the place, worked out when it was saved. No area: far from every
  -- neighbourhood that has a partner café.
  area text,
  city text not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  -- The team ended it. The starter reads the reason.
  ended_by uuid references public.users (id) on delete set null,
  ended_reason text check (char_length(ended_reason) between 1 and 300),
  constraint hangouts_ended check (cancelled_at is not null or ended_reason is null)
);
create index hangouts_starter_idx on private.hangouts (starter_id);
create index hangouts_starts_idx on private.hangouts (starts_at) where cancelled_at is null;

-- Where it is: a partner café, or words with a point on the map.
create table private.hangout_places (
  hangout_id uuid primary key references private.hangouts (id) on delete cascade,
  cafe_id uuid references public.cafes (id) on delete cascade,
  name text check (char_length(name) between 1 and 120),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  constraint hangout_places_one check (num_nonnulls(name, lat, lon) = case when cafe_id is null then 3 else 0 end)
);
create index hangout_places_cafe_idx on private.hangout_places (cafe_id) where cafe_id is not null;

-- One row for a person and a hangout, whatever happens between the two.
--   asked      waits for the starter
--   accepted   is going, or went
--   declined   by the starter
--   removed    by the starter, after they were accepted
--   withdrawn  took the request back
--   left       after they were accepted
--   lapsed     the request ended by itself: it began, was cancelled, or somebody blocked somebody
create table private.hangout_people (
  id uuid primary key default gen_random_uuid(),
  hangout_id uuid not null references private.hangouts (id) on delete cascade,
  -- Null once they deleted their account.
  user_id uuid references public.users (id) on delete set null,
  state text not null default 'asked'
    check (state in ('asked', 'accepted', 'declined', 'removed', 'withdrawn', 'left', 'lapsed')),
  asked_at timestamptz not null default clock_timestamp(),
  accepted_at timestamptz,
  ended_at timestamptz,
  constraint hangout_people_accepted check (state not in ('accepted', 'removed', 'left') or accepted_at is not null),
  constraint hangout_people_ended check ((state in ('asked', 'accepted')) = (ended_at is null))
);
create unique index hangout_people_once on private.hangout_people (hangout_id, user_id);
create index hangout_people_user_idx on private.hangout_people (user_id);

do $$
declare
  t text;
begin
  foreach t in array array['hangouts', 'hangout_places', 'hangout_people'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- How it stands
-- ---------------------------------------------------------------------------

-- The chat closes then, and the place is not given any more.
create function private.hangout_closes_at(h private.hangouts)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select h.starts_at + interval '24 hours'
$$;

create function private.hangout_status(h private.hangouts)
returns text
language sql
stable
set search_path = ''
as $$
  select case when h.cancelled_at is not null then 'cancelled'
              when h.starts_at > now() then 'coming'
              when private.hangout_closes_at(h) > now() then 'on'
              else 'over' end
$$;

create function private.hangout_going(p_hangout_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from private.hangout_people p where p.hangout_id = p_hangout_id and p.state = 'accepted'
$$;

create function private.hangout_state_of(p_user uuid, p_hangout_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select p.state from private.hangout_people p where p.hangout_id = p_hangout_id and p.user_id = p_user
$$;

-- The hangouts somebody started, or has a row in.
create function private.hangouts_with(p_person uuid)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select h.id from private.hangouts h where h.starter_id = p_person
  union
  select p.hangout_id from private.hangout_people p where p.user_id = p_person
$$;

-- Who sees this hangout, and how much of it: starter, going, open, locked or none. Whether it is over or
-- cancelled is another question.
create function private.hangout_access(p_user uuid, h private.hangouts)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when h.id is null or not private.is_person(p_user) or private.is_banned(p_user) then 'none'
    when h.starter_id = p_user then 'starter'
    when private.is_suspended(p_user) then 'none'
    when h.women_only and not private.is_verified_woman(p_user) then 'none'
    -- Hiding takes nobody out of a hangout they are both in; a block does.
    when private.hangout_state_of(p_user, h.id) = 'accepted' and private.is_verified(p_user)
      then case when private.blocked_between(p_user, h.starter_id) then 'none' else 'going' end
    when private.kept_apart(p_user, h.starter_id) then 'none'
    when exists (select 1 from private.hangout_people g
                  where g.hangout_id = h.id and g.state = 'accepted' and private.blocked_between(p_user, g.user_id)) then 'none'
    when not private.is_verified(p_user) then 'locked'
    else 'open'
  end
$$;

-- The one way out for the place, and the one that a client can be given: null for everybody else.
create function private.hangout_place(p_user uuid, h private.hangouts)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when c.id is not null
           then jsonb_build_object('kind', 'cafe', 'cafe', jsonb_build_object(
             'id', c.id, 'brand_id', c.brand_id, 'name', c.name, 'area', c.area, 'city', c.city, 'address', c.address,
             'lat', extensions.st_y(c.location::extensions.geometry), 'lon', extensions.st_x(c.location::extensions.geometry)))
           else jsonb_build_object('kind', 'elsewhere', 'name', p.name, 'lat', p.lat, 'lon', p.lon) end
    from private.hangout_places p
    left join public.cafes c on c.id = p.cafe_id
   where p.hangout_id = h.id
     and case private.hangout_access(p_user, h)
           when 'starter' then true
           when 'going' then private.hangout_status(h) in ('coming', 'on')
           else false
         end
$$;

-- Who waits for an answer and may still come, in the order they asked. Whoever hid the starter, or is not
-- verified any more, waits without the starter seeing it.
create function private.hangout_waiting(h private.hangouts)
returns setof private.hangout_people
language sql
stable
security definer
set search_path = ''
as $$
  select p.*
    from private.hangout_people p
   where p.hangout_id = h.id and p.state = 'asked' and private.hangout_status(h) = 'coming'
     and private.hangout_access(p.user_id, h) = 'open'
   order by p.asked_at, p.id
$$;

-- Whether somebody was going when it began.
create function private.was_at_hangout(p private.hangout_people, h private.hangouts)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p.accepted_at <= h.starts_at
     and (p.state = 'accepted' or (p.state in ('left', 'removed') and p.ended_at > h.starts_at)), false)
$$;

-- ---------------------------------------------------------------------------
-- What other jobs ask
-- ---------------------------------------------------------------------------

-- As in 20261231100000_friends.sql, with hangouts (docs/contracts/people.md, "For the hangouts job").
create or replace function private.hangout_tie(p_viewer uuid, p_person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.are_friends(p_viewer, p_person) then 'together'
    when bool_or(t.together) then 'together'
    when bool_or(t.seen) then 'seen'
    -- A name in the chat of one that is over, for as long as both can read it.
    when exists (select 1
                   from private.chats c
                   join private.chat_members x on x.chat_id = c.id and x.user_id = p_viewer and x.left_at is null
                   join private.chat_members y on y.chat_id = c.id and y.user_id = p_person and y.left_at is null
                  where c.kind = 'group') then 'seen'
  end
    from (
      select a.access in ('starter', 'going') and a.person_in
               or (a.status = 'coming' and a.access = 'starter' and a.person_state = 'asked' and a.person_access = 'open')
               or (a.status = 'coming' and a.access = 'open' and a.person_starts and a.viewer_state = 'asked') as together,
             a.status = 'coming' and a.access = 'open' and a.person_in as seen
        from (
          select private.hangout_status(h) as status,
                 private.hangout_access(p_viewer, h) as access,
                 private.hangout_state_of(p_viewer, h.id) as viewer_state,
                 h.starter_id = p_person as person_starts,
                 coalesce(h.starter_id = p_person, false) or coalesce(o.state = 'accepted', false) as person_in,
                 o.state as person_state,
                 case when o.state = 'asked' then private.hangout_access(p_person, h) end as person_access
            from private.hangouts_with(p_person) w(id)
            join private.hangouts h on h.id = w.id
            left join private.hangout_people o on o.hangout_id = h.id and o.user_id = p_person
           where private.hangout_status(h) in ('coming', 'on')
        ) a
    ) t
$$;

-- The third fact on the person page. A hangout that nobody was accepted to did not take place. Women-only
-- ones are counted only for the person and for verified women: a number is a way to see one too.
create or replace function private.hangouts_been_to(p_person uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from private.hangouts_with(p_person) w(id)
    join private.hangouts h on h.id = w.id
   where h.starts_at <= now() and h.cancelled_at is null
     and (h.starter_id = p_person
          or exists (select 1 from private.hangout_people p
                      where p.hangout_id = h.id and p.user_id = p_person and private.was_at_hangout(p, h)))
     and exists (select 1 from private.hangout_people g where g.hangout_id = h.id and private.was_at_hangout(g, h))
     and (not h.women_only or (select auth.uid()) = p_person or private.is_verified_woman((select auth.uid())))
$$;

revoke all on function
  private.hangout_closes_at(private.hangouts), private.hangout_status(private.hangouts), private.hangout_going(uuid),
  private.hangout_state_of(uuid, uuid), private.hangouts_with(uuid), private.hangout_access(uuid, private.hangouts),
  private.hangout_place(uuid, private.hangouts), private.hangout_waiting(private.hangouts),
  private.was_at_hangout(private.hangout_people, private.hangouts),
  private.hangout_tie(uuid, uuid), private.hangouts_been_to(uuid)
  from public, anon, authenticated;
