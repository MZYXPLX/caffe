-- "Start a hangout" (docs/LAUNCH-FLOWS.md, flows 9 to 13), first part: the two kinds, and who may see what.
-- docs/contracts/hangouts.md has every answer.
--
--   planned   the form: a day, a time, a place. ends_at is null.
--   now       started at the café where its starter is checked in, on at once, for two hours. ends_at says until when.
--
-- private.hangout_place stays the one function that gives a place. New in it: a friend of the starter, while the hangout is
-- on now, verified or not. private.hangout_shown_area says what everybody else reads for the neighbourhood.
--
-- Replaced, and each still in plpgsql where a list asks it for every row (20270116100000_load_fixes.sql):
--   private.hangout_status, hangout_access, hangout_place, hangout_waiting, was_at_hangout and hangout_tie
--   (20270102100000_hangout_tables.sql), private.page_hangouts (20270124110000_page_numbers.sql)
--
-- New refusals, the word in DETAIL:
--   CF187  hangout_on  their hangout is on: HINT has its id
--   CF188  not_here    the check-in is over, or was never theirs

alter table private.hangouts
  -- When one that is on now ends, or ended. Null: a planned one.
  add column ends_at timestamptz,
  -- Made on the phone for each sheet that opens, so that the same call again gives the same hangout. Not its id: a call
  -- with the id of somebody else's would say that there is one.
  add column start_key uuid,
  -- When the time was last set: nobody is told "in 2 hours" who has just read the time.
  add column time_set_at timestamptz not null default now(),
  add constraint hangouts_now check (ends_at is null
    or (cancelled_at is null and ends_at >= starts_at and ends_at <= starts_at + interval '2 hours'));
update private.hangouts set time_set_at = created_at;
-- One that is on now is not cancelled, it ends: the team's reason stands beside its end.
alter table private.hangouts drop constraint hangouts_ended;
alter table private.hangouts add constraint hangouts_ended
  check (cancelled_at is not null or ends_at is not null or ended_reason is null);
create unique index hangouts_start_key on private.hangouts (starter_id, start_key);
create index hangouts_ends_idx on private.hangouts (ends_at) where ends_at is not null;

create function private.hangout_time_set()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.time_set_at := now();
  return new;
end;
$$;
create trigger hangouts_time_set
  before update of starts_at on private.hangouts
  for each row when (old.starts_at is distinct from new.starts_at) execute function private.hangout_time_set();

-- ---------------------------------------------------------------------------
-- How it stands
-- ---------------------------------------------------------------------------

-- Started now, and not over yet.
create function private.hangout_is_now(h private.hangouts)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  return coalesce(h.ends_at > now(), false);
end;
$$;

-- A planned one is on for a day, because its place and chat stay at hand; one that is on now until it ends. Its chat
-- closes 24 hours after the start all the same (private.hangout_closes_at).
create or replace function private.hangout_status(h private.hangouts)
returns text
language plpgsql
stable
cost 1000
set search_path = ''
as $$
begin
  return case when h.cancelled_at is not null then 'cancelled'
              when h.starts_at > now() then 'coming'
              when coalesce(h.ends_at, private.hangout_closes_at(h)) > now() then 'on'
              else 'over' end;
end;
$$;

-- Whether people can still ask, be let in and come: before the start of a planned one, and while one is on now.
create function private.hangout_joinable(h private.hangouts)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  return private.hangout_is_now(h) or private.hangout_status(h) = 'coming';
end;
$$;

-- ---------------------------------------------------------------------------
-- Who sees it
-- ---------------------------------------------------------------------------

-- starter, going, open, friend, locked or none. New is "friend": a friend of the starter who is not verified, while it is
-- on now. They get the place, until when, who started it and how many places are left, and nothing about who is going. They
-- cannot ask. For women-only ones there is no such answer.
-- A block with somebody going takes a planned one out of sight. Not one that is on now: it would be gone at the minute that
-- person comes to the café and back at the minute they leave, and the café is known. There whoever has the block can ask, and
-- waits without the starter seeing it (private.hangout_waiting).
create or replace function private.hangout_access(p_user uuid, h private.hangouts)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    select case
      when h.id is null or not private.is_person(p_user) or private.is_banned(p_user) then 'none'
      when h.starter_id = p_user then 'starter'
      when private.is_suspended(p_user) then 'none'
      when h.women_only and not private.is_verified_woman(p_user) then 'none'
      -- Hiding takes nobody out of a hangout they are both in; a block does.
      when private.hangout_state_of(p_user, h.id) = 'accepted' and private.is_verified(p_user)
        then case when private.blocked_between(p_user, h.starter_id) then 'none' else 'going' end
      when private.kept_apart(p_user, h.starter_id) then 'none'
      when h.ends_at is null and exists (select 1 from private.hangout_people g
                    where g.hangout_id = h.id and g.state = 'accepted' and private.blocked_between(p_user, g.user_id)) then 'none'
      when private.is_verified(p_user) then 'open'
      when private.hangout_is_now(h) and private.are_friends(p_user, h.starter_id) then 'friend'
      else 'locked'
    end
  );
end;
$$;

-- The one way out for the place: null for everybody but the starter, who is going, and a friend of the starter while it is
-- on now. Whoever may see the starter at the café (friends_at_cafes) and whoever is told (private.tell_friends_of_hangout)
-- is decided here too.
create or replace function private.hangout_place(p_user uuid, h private.hangouts)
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
           when 'friend' then private.hangout_is_now(h)
           when 'open' then private.hangout_is_now(h) and private.are_friends(p_user, h.starter_id)
           else false
         end
$$;

-- What somebody who does not get the place reads for the neighbourhood, planned or on now. At least three cafés on the map
-- have to be what it can mean: the neighbourhood when it has three, else its group ("Gulberg"), else nothing, and the city
-- stands alone. Counted at the moment of asking.
-- A group's name is only ever said of its small neighbourhoods, so it is those that have to have three together: beside
-- one with ten cafés and one with a single café, "Gulberg" would mean the single one.
create function private.hangout_shown_area(p_area text, p_city text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_enough constant integer := 3;
  v_group text;
begin
  if p_area is null then
    return null;
  elsif (select count(*) from public.cafes c where c.status = 'live' and c.city = p_city and c.area = p_area) >= c_enough then
    return p_area;
  end if;
  v_group := private.area_group(p_area, p_city);
  return case when (
    select coalesce(sum(t.cafes), 0)
      from (select c.area, count(*) as cafes from public.cafes c where c.status = 'live' and c.city = p_city group by c.area) t
     where t.cafes < c_enough and private.area_group(t.area, p_city) = v_group) >= c_enough then v_group end;
end;
$$;

-- Who waits for an answer and may still come, in the order they asked. Whoever hid the starter, is not verified any more, or
-- has a block with somebody going to one that is on now, waits without the starter seeing it.
create or replace function private.hangout_waiting(h private.hangouts)
returns setof private.hangout_people
language sql
stable
security definer
set search_path = ''
as $$
  select p.*
    from private.hangout_people p
   where p.hangout_id = h.id and p.state = 'asked' and private.hangout_joinable(h)
     and private.hangout_access(p.user_id, h) = 'open'
     and not exists (select 1 from private.hangout_people g
                      where g.hangout_id = h.id and g.state = 'accepted' and private.blocked_between(p.user_id, g.user_id))
   order by p.asked_at, p.id
$$;

-- As in 20270102100000_hangout_tables.sql, but while one is on now only its starter's page opens to whoever sees it: that
-- somebody else is at the café now is for the people in it.
create or replace function private.hangout_tie(p_viewer uuid, p_person uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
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
                 or (a.joinable and a.access = 'starter' and a.person_state = 'asked' and a.person_access = 'open')
                 or (a.joinable and a.access = 'open' and a.person_starts and a.viewer_state = 'asked') as together,
               a.joinable and a.access = 'open' and (a.person_starts or (a.person_in and a.planned)) as seen
          from (
            select private.hangout_joinable(h) as joinable, h.ends_at is null as planned,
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
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The numbers on a person's page (docs/contracts/people.md, "The numbers")
-- ---------------------------------------------------------------------------

-- Whether somebody was going when it began. One that is on now had begun when they were accepted.
create or replace function private.was_at_hangout(p private.hangout_people, h private.hangouts)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case when h.ends_at is not null then p.state in ('accepted', 'left', 'removed')
              else coalesce(p.accepted_at <= h.starts_at
                and (p.state = 'accepted' or (p.state in ('left', 'removed') and p.ended_at > h.starts_at)), false) end
$$;

-- As in 20270124110000_page_numbers.sql. One that is on now has no cancelled_at when the team ends it, only the reason.
create or replace function private.page_hangouts(p_viewer uuid, p_person uuid)
returns table (hangout_id uuid, hosted boolean)
language sql
stable
set search_path = ''
as $$
  select h.id, h.starter_id is not distinct from p_person
    from private.hangouts_with(p_person) w(id)
    join private.hangouts h on h.id = w.id
   where private.lahore_date(h.starts_at) < (select private.counted_before(p_viewer, p_person))
     and (h.cancelled_at is null or h.cancelled_at > h.starts_at) and h.ended_reason is null
     and (h.starter_id = p_person
          or exists (select 1 from private.hangout_people p
                      where p.hangout_id = h.id and p.user_id = p_person and private.was_at_hangout(p, h)))
     and exists (select 1 from private.hangout_people g where g.hangout_id = h.id and private.was_at_hangout(g, h))
     and (not h.women_only or p_viewer = p_person or private.is_verified_woman(p_viewer))
$$;

revoke all on function
  private.hangout_time_set(), private.hangout_is_now(private.hangouts), private.hangout_joinable(private.hangouts),
  private.hangout_shown_area(text, text)
  from public, anon, authenticated;
