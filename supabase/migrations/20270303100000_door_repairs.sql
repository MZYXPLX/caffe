-- What was beside the door and told too much (docs/contracts/door.md, tests 298, 316 and 317). Found by a review of the whole
-- of piece 5b. Each part changes a few words of a function and leaves the rest of it as it is.
do $$
declare
  r record;
  v_name text;
  v_body text;
begin
  for r in
    select * from (values
      -- 1. Who shows their name is named among those who go. A name that came after the door opened, by "Let in" or "Walk in",
      -- said that this person is there now. The count still goes up, without a name.
      (1, 'public.event_shown_going', $q$     and u.show_name
$q$, $q$     and u.show_name
     and r.updated_at < private.event_opens_at(e)
$q$),
      -- 2. A host who was removed keeps the payments made to them, and one who is not verified any more has them too. Whether
      -- the payer is in is for those the door is open to, and for the team, who asks without a person.
      (2, 'private.host_payment_item', $q$    'checked_in', p.user_id is not null and not$q$,
        $q$    'checked_in', p.user_id is not null and (p_viewer is null or (private.is_host(p_viewer, p.event_id) and private.is_verified(p_viewer))) and not$q$),
      (3, 'public.event_payments', $q$      'walk_ins', case when v_host and exists$q$,
        $q$      'walk_ins', case when v_host and private.is_verified(v_user) and exists$q$),
      -- 3. A host who kept the id of somebody blocked could ask whether that person has a place. Of somebody blocked, either
      -- way, only a request that waits can be answered, and nothing else is said.
      (4, 'public.answer_join_request', $q$  -- Already answered this way, and perhaps moved up or paid since.
$q$, $q$  if v_was is distinct from 'pending' and private.blocked_between((select auth.uid()), p_user_id) then
    perform private.refuse_event('CF018', 'no_request', 'this person is not asking to join');
  end if;
  -- Already answered this way, and perhaps moved up or paid since.
$q$),
      -- 4. Who runs the event gets none of its double punch, also when they became a host after their scan.
      (5, 'private.double_punch', $q$     and public.perk(e) = 'double_punch'$q$,
        $q$     and not private.is_host(p_user, e.id) and public.perk(e) = 'double_punch'$q$),
      -- 5. One id for two readings. It asks for an answer again only with the same ticket, or with one that is gone by then.
      -- Another guest's ticket is a reading of its own, and the id stays with the first.
      (6, 'public.scan_ticket', $q$  if found and v_event.status in ('confirmed', 'done')$q$,
        $q$  if found and (t.user_id is null or t.user_id = a.user_id) and v_event.status in ('confirmed', 'done')$q$),
      (7, 'public.scan_ticket', $q$  values (p_event_id, t.user_id, 'scan', v_host, p_try, clock_timestamp());
$q$, $q$  values (p_event_id, t.user_id, 'scan', v_host,
          case when not exists (select 1 from public.event_attendance x where x.event_id = p_event_id and x.try_id = p_try) then p_try end,
          clock_timestamp());
$q$),
      -- 6. A ban, or a verification taken back, at the moment of the scan: whoever was recorded while this waited for the event
      -- is in and keeps the place, as somebody who was in before.
      (8, 'private.give_up_places', $q$  loop
$q$, $q$  loop
    continue when exists (select 1 from public.event_attendance a where a.event_id = r.id and a.user_id = p_user);
$q$),
      -- 7. The sample's events of a month (supabase/README.md). A guest counts from 6 in the morning after the event, so those
      -- of a month's last evening belong to the next one: a month goes from the evening before it to the last but one of its
      -- own. Until now the month before looked full when it had only such an evening, and a new one was empty on its first day.
      (9, 'private.sample_month_events', $q$  v_today date := (now() at time zone c_tz)::date;
$q$, $q$  -- The morning that came last: who was at an event before it counts.
  v_morning date := (now() at time zone c_tz - interval '6 hours')::date;
$q$),
      (10, 'private.sample_month_events', $q$    v_first := v_month::date;
    -- Days in the month that are over.
    v_days := least((v_month + interval '1 month')::date, v_today) - v_first;
$q$, $q$    v_first := v_month::date - 1;
    -- Evenings that count in this month by now.
    v_days := least((v_month + interval '1 month')::date - 1, v_morning) - v_first;
$q$),
      (11, 'private.sample_month_events', $q$            where e.community_id = m.id and a.created_at >= v_month at time zone c_tz
              and a.created_at < (v_month + interval '1 month') at time zone c_tz)
$q$, $q$            cross join lateral (select private.guest_counts_from(greatest(e.ends_at, a.created_at), e.audience = 'women') as counts) x
            where e.community_id = m.id and x.counts >= v_month at time zone c_tz
              and x.counts < (v_month + interval '1 month') at time zone c_tz)
$q$),
      (12, 'private.sample_month_events', $q$      v_key := r.n || '/' || v_first;
      v_event.id := private.sample_uuid('event/' || r.id || '/' || v_first);
$q$, $q$      v_key := r.n || '/' || v_month::date;
      v_event.id := private.sample_uuid('event/' || r.id || '/' || v_month::date);
$q$),
      (13, 'private.sample_month_events', $q$greatest(k.first_at, k.created_at, v_month at time zone c_tz)
         and private.sample_at(t.day, t.start + 120) < least(now(), (v_month + interval '1 month') at time zone c_tz)
$q$, $q$greatest(k.first_at, k.created_at, v_first::timestamp at time zone c_tz)
         and private.sample_at(t.day, t.start + 120) < now()
$q$)
    ) v(n, f, was, becomes) order by v.n
  loop
    -- The parts of one function go in together.
    if r.f is distinct from v_name then
      if v_name is not null then
        execute v_body;
      end if;
      v_name := r.f;
      v_body := pg_get_functiondef(r.f::regproc);
    end if;
    if array_length(string_to_array(v_body, r.was), 1) is distinct from 2 then
      raise exception '% does not have part % exactly once', r.f, r.n;
    end if;
    v_body := replace(v_body, r.was, r.becomes);
  end loop;
  execute v_body;
end $$;
