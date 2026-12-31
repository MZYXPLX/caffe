-- The guest's ticket (piece 5b, docs/contracts/door.md): a random code that works for two minutes and a little, says nothing
-- by itself, and of which the server keeps only the hash.
--
-- New refusals (docs/contracts/door.md has them all):
--   CF250  no_ticket                      no place at this event
--   CF251  not_yet / over / cancelled     the door is closed
--   CF255  too_often                      too many live codes of one person

-- ---------------------------------------------------------------------------
-- 1. Who has a place, and who was there
-- ---------------------------------------------------------------------------
create function private.marks_until(p_event public.events)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_event.ends_at + interval '24 hours'
$$;

-- Everybody the hosts expect or have recorded: a place, walk-ins too, and who was recorded without one before this piece or
-- deleted their account since. Without who ran the community then. A place of somebody who may not come any more is none.
create function private.door_guests(p_event public.events)
returns table (user_id uuid, how text, at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
    select g.user_id, g.how, g.at
      from (select coalesce(r.user_id, a.user_id) as user_id, a.how, a.created_at as at
              from (select x.user_id from public.event_rsvps x where x.event_id = p_event.id and x.status = 'going') r
              full join (select x.user_id, x.how, x.created_at from public.event_attendance x where x.event_id = p_event.id) a
                on a.user_id = r.user_id) g
     where not exists (select 1 from public.community_roles h
                        where h.community_id = p_event.community_id and h.user_id = g.user_id and h.created_at <= p_event.ends_at)
       and (g.at is not null or private.may_attend(g.user_id, p_event));
end;
$$;

create function private.door_count(p_event public.events)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (select jsonb_build_object('here', count(g.at), 'guests', count(*)) from private.door_guests(p_event) g);
end;
$$;

-- A proof that waits counts as a place from 1 hour before the start. private.settle_paid_event makes it one, every minute.
create function private.place_is_due(p_event public.events, p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return p_event.starts_at - interval '1 hour' <= now() and exists (
    select 1 from private.payments p
     where p.event_id = p_event.id and p.user_id = p_user and p.place = 'held' and p.state = 'sent');
end;
$$;

-- Whether a ticket can be opened: a place, at an event that is not over, and not in yet.
create function private.has_ticket(p_event public.events, p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status public.rsvp_status;
begin
  if p_event.status <> 'confirmed' or p_event.ends_at <= now() then
    return false;
  end if;
  select r.status into v_status from public.event_rsvps r where r.event_id = p_event.id and r.user_id = p_user;
  return coalesce(v_status = 'going' or (v_status = 'held' and private.place_is_due(p_event, p_user)), false)
     and not exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user)
     and private.may_attend(p_user, p_event) and not private.is_host(p_user, p_event.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The codes
-- ---------------------------------------------------------------------------
create table private.event_tickets (
  code_hash bytea primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Two minutes, and twenty seconds in which it still works while the phone fetches the next one.
  expires_at timestamptz not null default clock_timestamp() + interval '140 seconds'
);
create index event_tickets_user_idx on private.event_tickets (user_id, expires_at);
create index event_tickets_event_idx on private.event_tickets (event_id);
create index event_tickets_expires_idx on private.event_tickets (expires_at);
alter table private.event_tickets enable row level security;
revoke all on table private.event_tickets from public, anon, authenticated, service_role;
comment on table private.event_tickets is 'Live ticket codes, as hashes. Nothing else can be done with one. In no export and no archive.';

create function public.open_ticket(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_most constant integer := 12;
  v_user constant uuid := private.require_signed_in();
  v_event public.events;
  v_access text;
  v_at timestamptz;
  v_code text;
begin
  -- One call of a person at a time, so that the limit holds.
  perform 1 from public.users u where u.id = v_user for no key update;
  select e.* into v_event from public.events e where e.id = p_event_id;
  v_access := private.event_access(v_user, v_event);
  if v_event.id is null or v_access = 'none' then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  -- Before anything that the time decides: somebody who is not verified does not know it.
  perform private.require_may_attend(v_user, v_event);
  if private.is_host(v_user, p_event_id) then
    perform private.refuse_event('CF250', 'no_ticket', 'you have no place at this event');
  elsif v_event.status = 'cancelled' then
    perform private.refuse_event('CF251', 'cancelled', 'this event is cancelled');
  end if;

  select a.created_at into v_at from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user;
  if v_at is not null then
    return jsonb_build_object('state', 'in', 'at', v_at, 'event', private.event_item(v_event, v_user, 'full'), 'now', clock_timestamp());
  end if;

  if private.place_is_due(v_event, v_user) then
    perform private.settle_paid_event(p_event_id);
  end if;
  if not exists (select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user and r.status = 'going') then
    perform private.refuse_event('CF250', 'no_ticket', 'you have no place at this event');
  elsif v_event.status <> 'confirmed' or clock_timestamp() > v_event.ends_at then
    perform private.refuse_event('CF251', 'over', 'this event is over');
  end if;

  delete from private.event_tickets t where t.user_id = v_user and t.expires_at <= clock_timestamp();
  if (select count(*) from private.event_tickets t where t.user_id = v_user) >= c_most then
    perform private.refuse_event('CF255', 'too_often', 'wait a moment, then open your ticket again');
  end if;
  -- Capital letters and digits only: such a code is smaller to draw and quicker to read.
  v_code := 'CT1.' || upper(encode(extensions.gen_random_bytes(16), 'hex'));
  insert into private.event_tickets (code_hash, event_id, user_id) values (private.secret_digest(v_code), p_event_id, v_user);
  return jsonb_build_object('state', 'ready', 'code', v_code, 'fresh_for', 120, 'name', private.customer_name(v_user),
    'event', private.event_item(v_event, v_user, 'full'), 'opens_at', private.event_opens_at(v_event), 'now', clock_timestamp());
end;
$$;

-- Asked every 3 seconds while a ticket is on the screen: one row, by its key.
create function public.ticket_state(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
  v_at timestamptz;
begin
  select a.created_at into v_at from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user;
  return jsonb_build_object('in', v_at is not null, 'at', v_at);
end;
$$;

revoke all on function private.marks_until(public.events), private.door_guests(public.events), private.door_count(public.events),
  private.place_is_due(public.events, uuid), private.has_ticket(public.events, uuid), public.open_ticket(uuid), public.ticket_state(uuid)
  from public, anon, authenticated;
grant execute on function public.open_ticket(uuid), public.ticket_state(uuid) to authenticated;
