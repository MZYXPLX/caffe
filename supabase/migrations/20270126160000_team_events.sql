-- The team reads the events and can cancel one, or all that are left of a run (docs/LAUNCH-FLOWS.md, flow 15.7), for
-- example when a café without a card objects. docs/contracts/events-access.md, "Events, for the team".

-- Who did it and why. The hosts read the reason; everybody else reads "Cancelled by Commotion" and nothing more.
create table private.team_cancellations (
  event_id uuid primary key references public.events (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 300),
  cancelled_by uuid references public.users (id) on delete set null,
  cancelled_at timestamptz not null default now()
);
create index team_cancellations_cancelled_by_idx on private.team_cancellations (cancelled_by);
alter table private.team_cancellations enable row level security;
revoke all on table private.team_cancellations from public, anon, authenticated;

-- What the event itself says, which its guests are told in their notice. team_hide_community has the same words.
insert into private.team_cancellations (event_id, reason, cancelled_by, cancelled_at)
select e.id, e.cancel_reason, e.cancelled_by, e.cancelled_at
  from public.events e
 where e.status = 'cancelled' and e.cancelled_at is not null and e.cancel_reason = 'The Commotion team cancelled this event.';

-- ---------------------------------------------------------------------------
-- Who cancelled it, for the event's page
-- ---------------------------------------------------------------------------
create or replace function private.event_cancelled(p_event public.events)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_event.status = 'cancelled' and p_event.cancelled_at is not null then
    (select jsonb_build_object(
      'by', case when t.event_id is not null then 'Commotion' else
              (select r.display_name from public.community_roles r
                where r.community_id = p_event.community_id and r.user_id = p_event.cancelled_by) end,
      'at', p_event.cancelled_at,
      'reason', case when t.event_id is null then p_event.cancel_reason
                     when private.is_host((select auth.uid()), p_event.id) then t.reason end)
       from (select 1) one left join private.team_cancellations t on t.event_id = p_event.id) end
$$;

-- For the hosts' own list.
create function private.cancel_reason_for_hosts(p_event public.events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select t.reason from private.team_cancellations t where t.event_id = p_event.id), p_event.cancel_reason)
$$;

do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      (1, 'private.organiser_event_item', 'then p_event.cancel_reason end', 'then private.cancel_reason_for_hosts(p_event) end'),
      (2, 'public.team_hide_community', '  select coalesce(array_agg(g.id), ''{}'') into v_ids from gone g;',
        '  select coalesce(array_agg(g.id), ''{}'') into v_ids from gone g;' || E'\n'
          || '  insert into private.team_cancellations (event_id, reason, cancelled_by)' || E'\n'
          || '  select i.id, ''The Commotion team cancelled this event.'', v_user from unnest(v_ids) i(id)' || E'\n'
          || '  on conflict (event_id) do nothing;')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- The list and one event
-- ---------------------------------------------------------------------------
create function private.team_event_item(p_event public.events)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_event.id,
    'title', p_event.title,
    'state', private.event_state(p_event),
    'community', jsonb_build_object('id', m.id, 'name', m.name),
    'cafe', jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area, 'city', c.city, 'has_card', c.has_card),
    'starts_at', p_event.starts_at,
    'ends_at', p_event.ends_at,
    'going', public.going_count(p_event),
    'capacity', p_event.capacity,
    'price', (select t.rs from private.event_terms t where t.event_id = p_event.id and t.current),
    -- One of a run: how many of it can still be cancelled, this one with them. Null for an event on its own.
    'run_left', case when p_event.series_id is not null then (
      select count(*) from public.events o where o.series_id = p_event.series_id and private.event_state(o) in ('confirmed', 'requested')) end,
    'hosts', (select coalesce(jsonb_agg(jsonb_build_object('id', r.user_id, 'name', r.display_name, 'role', r.role)
                       order by r.created_at, r.user_id), '[]'::jsonb)
                from public.community_roles r where r.community_id = p_event.community_id),
    'by_team', exists (select 1 from private.team_cancellations t where t.event_id = p_event.id))
    from public.communities m join public.cafes c on c.id = p_event.cafe_id
   where m.id = p_event.community_id
$$;

-- The ones that are not over, the soonest first; then those that are, the last one first. 50 at a time.
create function public.team_events(p_query text default '', p_without_card boolean default false, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_page constant integer := 50;
  v_words constant text := private.plain_words(p_query);
begin
  perform private.require_team();
  return (
    with chosen as materialized (
      select e.id, e.starts_at, e.ends_at <= now() as over
        from public.events e
        join public.communities m on m.id = e.community_id
        join public.cafes c on c.id = e.cafe_id
             -- A request the hosts took back was never an event.
       where (not e.withdrawn or exists (select 1 from private.team_cancellations t where t.event_id = e.id))
         and (p_without_card is not true or not c.has_card)
         and (v_words = '' or position(v_words in private.plain_words(e.title || ' ' || m.name || ' ' || c.name)) > 0)
    ), page as (
      select x.*, row_number() over (order by x.over, case when not x.over then x.starts_at end, x.starts_at desc, x.id) as place
        from chosen x
       order by place limit c_page offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from chosen),
      'events', coalesce((select jsonb_agg(private.team_event_item(e) order by p.place)
                            from page p join public.events e on e.id = p.id), '[]'::jsonb)));
end;
$$;

create function public.team_event(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  perform private.require_team();
  select e.* into v_event from public.events e where e.id = p_event_id;
  if v_event.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  return private.team_event_item(v_event) || (
    select jsonb_build_object(
      'description', v_event.description,
      'audience', v_event.audience,
      'approval', v_event.approval,
      'walk_ins', v_event.walk_ins,
      'address', c.address,
      -- Whom a cancelled event is told, beside who is going.
      'waitlist', count(r.user_id) filter (where r.status = 'waitlist'),
      'asking', count(r.user_id) filter (where r.status = 'pending'),
      'paying', count(r.user_id) filter (where r.status = 'held'),
      'run', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'starts_at', o.starts_at, 'state', private.event_state(o),
                       'going', public.going_count(o)) order by o.starts_at, o.id), '[]'::jsonb)
                from public.events o where o.series_id = v_event.series_id),
      'cancelled', (select jsonb_build_object('at', coalesce(t.cancelled_at, v_event.cancelled_at), 'by_team', t.event_id is not null,
                             'by_id', v_event.cancelled_by,
                             'by', case when v_event.cancelled_by is not null then private.customer_name(v_event.cancelled_by) end,
                             'reason', private.cancel_reason_for_hosts(v_event))
                      from (select 1) one left join private.team_cancellations t on t.event_id = v_event.id
                     where v_event.status = 'cancelled'))
      from public.cafes c left join public.event_rsvps r on r.event_id = v_event.id
     where c.id = v_event.cafe_id
     group by c.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancelling
-- ---------------------------------------------------------------------------
-- As cancel_event for the guests, the waitlist, the café's open request and the payments, which their triggers do. With
-- p_whole_run every event of the run that is not over goes, also one before this one.
create function public.team_cancel_event(p_event_id uuid, p_reason text, p_whole_run boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := (select auth.uid());
  v_reason constant text := btrim(coalesce(p_reason, ''), E' \t\r\n');
  v_run constant boolean := coalesce(p_whole_run, false);
  v_event public.events;
  v_ids uuid[];
begin
  perform private.require_team();
  if char_length(v_reason) not between 1 and 300 then
    perform private.refuse_event('22023', 'reason', 'say why, in 1 to 300 characters');
  end if;
  v_event := private.lock_event_run(p_event_id, v_run);

  with gone as (
    update public.events e
       set status = 'cancelled', withdrawn = (e.status = 'requested'), cancelled_at = clock_timestamp(),
           cancelled_by = v_user, cancel_reason = 'The Commotion team cancelled this event.'
     where (e.id = p_event_id or (v_run and e.series_id = v_event.series_id))
       and private.event_state(e) in ('confirmed', 'requested')
    returning e.id, e.starts_at
  )
  select array_agg(g.id order by g.starts_at, g.id) into v_ids from gone g;
  if v_ids is null then
    if v_event.status = 'cancelled' then
      perform private.refuse_event('55000', 'no_change', 'this event is cancelled already');
    end if;
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer be cancelled');
  end if;
  update public.event_requests q set status = 'withdrawn' where q.event_id = any (v_ids) and q.status = 'open';
  insert into private.team_cancellations (event_id, reason, cancelled_by) select i.id, v_reason, v_user from unnest(v_ids) i(id);

  -- The hosts, once for a run. The reason can name the café.
  perform private.tell(r.user_id, 'community',
    private.shown_title(e, a.access) || ' is cancelled' || case when cardinality(v_ids) > 1 then ', with ' || cardinality(v_ids) - 1 || ' more' else '' end,
    'The Commotion team cancelled ' || case when cardinality(v_ids) > 1 then 'these events' else 'this event' end
      || case a.access when 'full' then ': ' || v_reason else '. Verify to read why.' end,
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id), 'team_cancelled:' || e.id,
    p_push_body => 'The Commotion team cancelled ' || case when cardinality(v_ids) > 1 then 'these events' else 'this event' end || '. Open the app to read why.')
    from public.events e
    join public.community_roles r on r.community_id = e.community_id
    cross join lateral (select private.audience_access(r.user_id, e) as access) a
   where e.id = v_ids[1];

  return jsonb_build_object('cancelled', to_jsonb(v_ids));
end;
$$;

revoke all on function
  private.cancel_reason_for_hosts(public.events), private.team_event_item(public.events)
  from public, anon, authenticated;
revoke all on function
  public.team_events(text, boolean, integer), public.team_event(uuid), public.team_cancel_event(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function
  public.team_events(text, boolean, integer), public.team_event(uuid), public.team_cancel_event(uuid, text, boolean)
  to authenticated, service_role;
