-- What the team sees of the door (piece 5b, D148): how many came to an event, how many of them a host marked by hand
-- and which host, so that misuse shows. And the flags: nobody at a counter checks people in any more, so the flag for a
-- barista who did it at the last minute goes. docs/contracts/events-access.md, tests 313 and 314.

create or replace function private.team_event_item(p_event public.events)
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
    -- Who the hosts said was there, and how many of them without a ticket in front of the camera, by which host. The
    -- name is that of the host, also when they are none any more; null when the account is gone.
    'came', private.guests_came(p_event),
    'by_hand', (select count(*) from public.event_attendance a where a.event_id = p_event.id and a.how = 'hand'),
    'marked_by', (select coalesce(jsonb_agg(jsonb_build_object('id', h.set_by, 'name', h.name, 'people', h.people)
                            order by h.people desc, h.name, h.set_by), '[]'::jsonb)
                    from (select a.set_by, count(*) as people,
                                 coalesce(max(r.display_name), case when a.set_by is not null then private.customer_name(a.set_by) end) as name
                            from public.event_attendance a
                            left join public.community_roles r on r.community_id = p_event.community_id and r.user_id = a.set_by
                           where a.event_id = p_event.id and a.how = 'hand'
                           group by a.set_by) h),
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

-- One open flag of a barista who checked people in at the end of an event has nobody to ask any more.
update public.flags f
   set status = 'dismissed', resolved_at = now(), note = 'No longer used: hosts let their guests in now, not baristas.'
 where f.kind = 'late_scans' and f.status = 'open';

create or replace function private.find_flags(p_at timestamptz default now())
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_today constant timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
begin
  -- The last 7 full days. After an answer only visits since then count, so the same days are not
  -- flagged twice. The empty account that holds a deleted person's visits is nobody.
  insert into public.flags (kind, cafe_id, user_id, staff_id, detail)
  select 'same_customer', v.cafe_id, v.user_id, v.staff_id,
         jsonb_build_object('days', count(distinct private.lahore_date(v.created_at)), 'visits', count(*),
                            'drinks', sum(v.drinks))
    from public.visits v
   where v.created_at >= v_today - interval '7 days' and v.created_at < v_today
     and v.undone_at is null
     and not exists (select 1 from public.flags f
                      where f.kind = 'same_customer' and f.staff_id = v.staff_id and f.user_id = v.user_id
                        and (f.status = 'open' or f.resolved_at > v.created_at))
     and not exists (select 1 from auth.users a where a.id = v.user_id and a.raw_app_meta_data ? 'stands_in')
   group by v.cafe_id, v.user_id, v.staff_id
  having count(distinct private.lahore_date(v.created_at)) >= 5
  on conflict do nothing;

  -- Everybody recorded at an event, scanned or marked by hand. Events that ended in the last 2 days: a night without a
  -- run loses none, and hosts can mark people until a day after the end.
  insert into public.flags (kind, cafe_id, event_id, detail)
  select 'organiser_staff', e.cafe_id, e.id, jsonb_build_object('people', t.colleagues, 'of', t.everyone)
    from public.events e
    cross join lateral (
      select count(*) as everyone, count(*) filter (where exists (
               select 1
                 from public.community_roles r
                 join public.cafe_staff o on o.user_id = r.user_id and o.removed_at is null
                 join public.cafe_staff s on s.cafe_id = o.cafe_id and s.removed_at is null
                where r.community_id = e.community_id and s.user_id = a.user_id and s.user_id <> r.user_id
             )) as colleagues
        from public.event_attendance a
       where a.event_id = e.id
    ) t
   where e.ends_at > p_at - interval '2 days' and e.ends_at <= p_at and t.colleagues >= 3
  on conflict do nothing;
end;
$$;
