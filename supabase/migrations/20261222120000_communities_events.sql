-- B1: communities, who runs them, their members, their events, and Going and Cancel with a
-- capacity.
--
-- Communities, roles and events are written by the Commotion team only (D101). A signed-in
-- person writes just their own membership, and one answer about showing their name. RSVPs are written only by rsvp_going and
-- rsvp_cancel below, each in one transaction. Nobody signed out reads any of this.
--
-- Errors from rsvp_going and rsvp_cancel, by SQLSTATE:
--   42501  not signed in
--   P0002  no such event
--   CF011  the event is not confirmed (requested, declined, lapsed, cancelled or done)
--   CF012  the event has started
--   CF013  the event is full
--   CF014  the caller has never said Going, so there is nothing to cancel
--
-- Not here yet: waitlist, approval, following, announcements, invites, repeats, perks,
-- proposals and attendance (D100).

-- ---------------------------------------------------------------------------
-- Showing your name: one answer per person, for every community and event (12.14). Three states:
--   not asked  show_name_asked false, show_name false   counts as hidden; the app asks
--   hidden     show_name_asked true,  show_name false
--   shown      show_name_asked true,  show_name true
-- Answering is an update of both columns on your own users row. Changing show_name alone, as the
-- profile screen does, counts as an answer. Saving the same show_name again does not, because
-- that screen sends it with every change. Once asked, a person stays asked.
-- ---------------------------------------------------------------------------
alter table public.users add column show_name_asked boolean not null default false;
update public.users set show_name_asked = true where show_name;
alter table public.users add constraint users_shown_was_asked check (show_name_asked or not show_name);

grant update (show_name_asked) on table public.users to authenticated;

create or replace function private.users_show_name_asked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.show_name_asked := new.show_name_asked or old.show_name_asked
    or new.show_name is distinct from old.show_name;
  return new;
end;
$$;

revoke all on function private.users_show_name_asked() from public, anon, authenticated;

create trigger users_show_name_asked
  before update on public.users
  for each row execute function private.users_show_name_asked();

-- ---------------------------------------------------------------------------
-- communities
-- ---------------------------------------------------------------------------
create table public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  -- The end of the community's share link, for example reading-room.
  slug text not null unique
    check (char_length(slug) between 3 and 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- What it is in its own words, for example Book circle.
  kind text not null check (char_length(btrim(kind)) between 1 and 40),
  -- What the Communities tab filters by.
  tag text not null check (tag in ('Books', 'Running', 'Games', 'Writing', 'Poetry')),
  area text not null check (char_length(btrim(area)) between 1 and 60),
  -- How often it meets, for example Every Thursday.
  often text not null check (char_length(btrim(often)) between 1 and 60),
  about text not null default '' check (char_length(about) <= 400),
  -- Storage object paths, not URLs.
  photos text[] not null default '{}'
    constraint communities_photos_max check (cardinality(photos) <= 6 and array_position(photos, null) is null),
  -- Storage object path of the community's mark. The app shows initials until there is one.
  mark text check (char_length(btrim(mark)) > 0),
  whatsapp text check (whatsapp ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,}$'),
  created_at timestamptz not null default now()
);

comment on table public.communities is 'Written by the Commotion team only.';

alter table public.communities enable row level security;

-- ---------------------------------------------------------------------------
-- community_roles: one to three organisers or co-hosts per community. display_name is the name
-- the community's page shows, since nobody can read another person's users row.
-- ---------------------------------------------------------------------------
create type public.community_role as enum ('organiser', 'co-host');

create table public.community_roles (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role public.community_role not null default 'organiser',
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create index community_roles_user_id_idx on public.community_roles (user_id);

alter table public.community_roles enable row level security;

-- At most three. Locks the community, so two rows added at once cannot both be the third.
create or replace function private.community_roles_max_three()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.communities c where c.id = new.community_id for update;
  if (select count(*) from public.community_roles r
       where r.community_id = new.community_id and r.user_id <> new.user_id) >= 3 then
    raise exception 'a community has at most three organisers and co-hosts' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.community_roles_max_three() from public, anon, authenticated;

create trigger community_roles_max_three
  before insert or update of community_id on public.community_roles
  for each row execute function private.community_roles_max_three();

-- ---------------------------------------------------------------------------
-- community_members: who joined. Other people see only the number, and the names that
-- community_shown_members gives.
-- ---------------------------------------------------------------------------
create table public.community_members (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create index community_members_user_id_idx on public.community_members (user_id);

alter table public.community_members enable row level security;

-- ---------------------------------------------------------------------------
-- events: always at a partner café. The statuses are the full set, so later flows need no new
-- type; for now the team adds events already confirmed.
-- ---------------------------------------------------------------------------
create type public.event_status as enum
  ('requested', 'confirmed', 'declined', 'lapsed', 'cancelled', 'done');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete restrict,
  cafe_id uuid not null references public.cafes (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 400),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity smallint not null check (capacity between 4 and 60),
  status public.event_status not null default 'requested',
  created_at timestamptz not null default now(),
  constraint events_ends_after_start check (ends_at > starts_at)
);

create index events_starts_at_idx on public.events (starts_at);
create index events_community_starts_idx on public.events (community_id, starts_at);
create index events_cafe_starts_idx on public.events (cafe_id, starts_at);

alter table public.events enable row level security;

-- ---------------------------------------------------------------------------
-- event_rsvps: one row per person per event. Cancelling keeps the row.
-- ---------------------------------------------------------------------------
create type public.rsvp_status as enum ('going', 'cancelled');

create table public.event_rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  status public.rsvp_status not null,
  created_at timestamptz not null default now(),
  -- When status last changed.
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_rsvps_user_id_idx on public.event_rsvps (user_id);
create index event_rsvps_going_idx on public.event_rsvps (event_id) where status = 'going';

comment on table public.event_rsvps is 'Written only by rsvp_going and rsvp_cancel.';

alter table public.event_rsvps enable row level security;

-- ---------------------------------------------------------------------------
-- Grants and row-level security
-- ---------------------------------------------------------------------------
revoke all on table public.communities, public.community_roles, public.community_members,
  public.events, public.event_rsvps from anon, authenticated;

grant all on table public.communities, public.community_roles, public.community_members,
  public.events, public.event_rsvps to service_role;

grant select on table public.communities, public.community_roles, public.community_members,
  public.events, public.event_rsvps to authenticated;

-- Allowed by grant but limited to admins by the policies.
grant insert, update, delete on table public.communities, public.community_roles, public.events
  to authenticated;

-- Your own membership: join and leave.
grant insert (community_id, user_id), delete
  on table public.community_members to authenticated;

create policy "communities: signed-in people read"
  on public.communities for select to authenticated
  using (true);
create policy "communities: admins manage"
  on public.communities for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "community_roles: signed-in people read"
  on public.community_roles for select to authenticated
  using (true);
create policy "community_roles: admins manage"
  on public.community_roles for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "community_members: read own"
  on public.community_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "community_members: admins read all"
  on public.community_members for select to authenticated
  using ((select public.is_admin()));
create policy "community_members: join"
  on public.community_members for insert to authenticated
  with check (user_id = (select auth.uid()));
-- An organiser or co-host leaves through the Commotion team.
create policy "community_members: leave"
  on public.community_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    and not exists (
      select 1 from public.community_roles r
       where r.community_id = community_members.community_id
         and r.user_id = community_members.user_id
    )
  );

-- Requests a café has not said yes to are not public.
create policy "events: signed-in people read confirmed and after"
  on public.events for select to authenticated
  using (status in ('confirmed', 'cancelled', 'done'));
create policy "events: admins manage"
  on public.events for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "event_rsvps: read own"
  on public.event_rsvps for select to authenticated
  using (user_id = (select auth.uid()));
create policy "event_rsvps: admins read all"
  on public.event_rsvps for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Counts. Computed fields: the API can select them beside a row's own columns, for example
-- events?select=*,going_count,places_left. security definer, because the rows they count are
-- hidden from the caller; they give a number and never who. The
-- arguments are unnamed so that the generated types list each count on its row.
-- ---------------------------------------------------------------------------
create or replace function public.member_count(public.communities)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.community_members m
   where m.community_id = ($1).id
$$;

create or replace function public.going_count(public.events)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.event_rsvps r
   where r.event_id = ($1).id and r.status = 'going'
$$;

create or replace function public.places_left(public.events)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(($1).capacity - public.going_count($1), 0)
$$;

revoke all on function public.member_count(public.communities) from public, anon;
revoke all on function public.going_count(public.events) from public, anon;
revoke all on function public.places_left(public.events) from public, anon;
grant execute on function public.member_count(public.communities) to authenticated, service_role;
grant execute on function public.going_count(public.events) to authenticated, service_role;
grant execute on function public.places_left(public.events) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Names. Only people who chose to show theirs, in the order they joined; everyone else is only
-- in the counts above. An unknown id, or an event people cannot read, gives no rows.
-- ---------------------------------------------------------------------------
create or replace function public.event_shown_going(p_event_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, private.customer_name(u.id)
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
    join public.users u on u.id = r.user_id
   where r.event_id = p_event_id
     and r.status = 'going'
     and e.status in ('confirmed', 'cancelled', 'done')
     and u.show_name
   order by r.updated_at, u.id
$$;

create or replace function public.community_shown_members(p_community_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, private.customer_name(u.id)
    from public.community_members m
    join public.users u on u.id = m.user_id
   where m.community_id = p_community_id
     and u.show_name
   order by m.created_at, u.id
$$;

revoke all on function public.event_shown_going(uuid) from public, anon;
revoke all on function public.community_shown_members(uuid) from public, anon;
grant execute on function public.event_shown_going(uuid) to authenticated, service_role;
grant execute on function public.community_shown_members(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Going and Cancel. Both lock the event row first, so people tapping at once are counted one
-- after another. The time is read after the lock, not at the start of the transaction.
-- Both return {"status": "going" | "cancelled", "going": n, "places_left": n}.
-- ---------------------------------------------------------------------------

-- Locks the event and refuses unless it is there and has not started. No client can call it.
create or replace function private.lock_event_before_start(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to answer an event' using errcode = '42501';
  end if;
  select * into v_event from public.events e where e.id = p_event_id for update;
  if not found then
    raise exception 'no such event' using errcode = 'P0002';
  end if;
  if clock_timestamp() >= v_event.starts_at then
    raise exception 'this event has started' using errcode = 'CF012';
  end if;
  return v_event;
end;
$$;

revoke all on function private.lock_event_before_start(uuid) from public, anon, authenticated;

create or replace function public.rsvp_going(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
begin
  v_event := private.lock_event_before_start(p_event_id);
  if v_event.status <> 'confirmed' then
    raise exception 'this event is not open' using errcode = 'CF011';
  end if;

  if not exists (
    select 1 from public.event_rsvps r
     where r.event_id = p_event_id and r.user_id = v_user and r.status = 'going'
  ) then
    if public.places_left(v_event) = 0 then
      raise exception 'this event is full' using errcode = 'CF013';
    end if;
    -- The time after the lock, so the order people joined is the order they got their places.
    insert into public.event_rsvps (event_id, user_id, status, updated_at)
    values (p_event_id, v_user, 'going', clock_timestamp())
    on conflict (event_id, user_id)
      do update set status = excluded.status, updated_at = excluded.updated_at;
  end if;

  return jsonb_build_object('status', 'going',
    'going', public.going_count(v_event), 'places_left', public.places_left(v_event));
end;
$$;

create or replace function public.rsvp_cancel(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
begin
  v_event := private.lock_event_before_start(p_event_id);

  update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
   where r.event_id = p_event_id and r.user_id = v_user and r.status = 'going';
  if not found and not exists (
    select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user
  ) then
    raise exception 'you are not going to this event' using errcode = 'CF014';
  end if;

  return jsonb_build_object('status', 'cancelled',
    'going', public.going_count(v_event), 'places_left', public.places_left(v_event));
end;
$$;

revoke all on function public.rsvp_going(uuid) from public, anon;
revoke all on function public.rsvp_cancel(uuid) from public, anon;
grant execute on function public.rsvp_going(uuid) to authenticated, service_role;
grant execute on function public.rsvp_cancel(uuid) to authenticated, service_role;
