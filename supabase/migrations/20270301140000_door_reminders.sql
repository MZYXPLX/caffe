-- The hosts' two reminders (piece 5b, docs/contracts/pushes.md): "You can scan tickets now" at the start, and "2 guests
-- weren't scanned" at the end when somebody with a place was not recorded. Once each, to every verified host, without a name.

create function private.tell_hosts_scan()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(h.user_id, 'organiser', 'You can scan tickets now', e.title || '.',
    jsonb_build_object('screen', 'scanTickets', 'communityId', e.community_id, 'eventId', e.id), 'scan_now:' || e.id)
    from public.events e
    join public.community_roles h on h.community_id = e.community_id
   where e.status = 'confirmed' and e.starts_at <= now() and e.starts_at > now() - interval '15 minutes' and e.ends_at > now()
     and private.event_access(h.user_id, e) = 'full' and private.is_verified(h.user_id)
     and not exists (select 1 from public.notifications n where n.user_id = h.user_id and n.source_key = 'scan_now:' || e.id)
$$;

-- How many with a place were not recorded.
create function private.not_recorded(p_event public.events)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return (select count(*)::integer from private.door_guests(p_event) g where g.at is null);
end;
$$;

create function private.tell_hosts_missed()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(h.user_id, 'organiser',
    case m.n when 1 then '1 guest wasn''t scanned' else m.n || ' guests weren''t scanned' end,
    e.title || '. You can mark who came until ' || private.when_text(private.marks_until(e)) || '.',
    jsonb_build_object('screen', 'markGuests', 'communityId', e.community_id, 'eventId', e.id), 'not_scanned:' || e.id)
    from public.events e
    cross join lateral (select private.not_recorded(e) as n) m
    join public.community_roles h on h.community_id = e.community_id
   where e.status = 'confirmed' and e.ends_at <= now() and e.ends_at > now() - interval '1 hour' and m.n > 0
     and private.event_access(h.user_id, e) = 'full' and private.is_verified(h.user_id)
     and not exists (select 1 from public.notifications n where n.user_id = h.user_id and n.source_key = 'not_scanned:' || e.id)
$$;

-- Looked at again when a push goes out.
create or replace function private.event_notice_stands(p_user uuid, p_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_what constant text := split_part(p_key, ':', 1);
  v_id uuid;
begin
  if v_what is null or v_what not in ('event_soon', 'cafe_answer', 'lapsed', 'scan_now', 'not_scanned') then
    return true;
  end if;
  v_id := split_part(p_key, ':', 2)::uuid;
  if v_what = 'event_soon' then
    return exists (
      select 1 from public.events e join public.event_rsvps r on r.event_id = e.id and r.user_id = p_user and r.status = 'going'
       where e.id = v_id and e.status = 'confirmed' and private.event_access(p_user, e) = 'full');
  elsif v_what in ('scan_now', 'not_scanned') then
    return exists (
      select 1 from public.events e join public.community_roles r on r.community_id = e.community_id and r.user_id = p_user
       where e.id = v_id and e.status = 'confirmed' and private.is_verified(p_user) and private.event_access(p_user, e) = 'full'
         and case v_what when 'scan_now' then e.ends_at > now()
                         else private.marks_until(e) > now() and private.not_recorded(e) > 0 end);
  end if;
  -- The key of an answer has the event, or the run.
  return exists (
    select 1 from public.events e join public.community_roles r on r.community_id = e.community_id and r.user_id = p_user
     where (e.id = v_id or e.series_id = v_id) and e.status <> 'cancelled' and private.event_access(p_user, e) = 'full');
end;
$$;

-- Every minute: what the clock does at the door. One part that fails does not stop the others.
create function private.door_minute()
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  delete from private.event_tickets t where t.expires_at <= clock_timestamp();
  begin
    perform private.tell_hosts_scan();
  exception when others then
    raise warning 'the reminder to scan: % %', sqlstate, sqlerrm;
  end;
  begin
    perform private.tell_hosts_missed();
  exception when others then
    raise warning 'the reminder to mark by hand: % %', sqlstate, sqlerrm;
  end;
end;
$$;

revoke all on function private.tell_hosts_scan(), private.not_recorded(public.events), private.tell_hosts_missed(), private.door_minute()
  from public, anon, authenticated;

select cron.schedule('event-door', '* * * * *', 'select private.door_minute()');
