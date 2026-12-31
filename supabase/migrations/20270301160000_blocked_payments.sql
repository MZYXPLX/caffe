-- A host and a guest who blocked each other, in the payments of an event (docs/contracts/door.md, "Payments of a blocked
-- guest"). At the door that guest is "Guest with a ticket". The list of payments had the name, and "Not received" gave another
-- answer once the guest was in: the two together said who it was, and that they were there.

do $$
declare
  r record;
  v_name text;
  v_body text;
begin
  for r in
    select * from (values
      -- 1. From 30 minutes before the start, when the first ticket can be scanned, "Not received" is only written down,
      -- about everybody. Until now that began at the start, or with the scan. Whether somebody is in is not asked any more:
      -- a rule for blocked guests alone would tell the other hosts of the event, who read the same payment.
      (1, 'public.answer_payment', $q$  v_first boolean;
  v_in boolean;
$q$, $q$  v_first boolean;
  -- Nobody can be in before the door opens. From then on the answer takes no place.
  v_early boolean;
$q$),
      (2, 'public.answer_payment', $q$  v_in := p.user_id is not null and exists (
    select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id);
$q$, $q$  v_early := private.is_paid(v_event) and v_event.status = 'confirmed' and clock_timestamp() < private.event_opens_at(v_event);
$q$),
      (3, 'public.answer_payment', $q$  elsif p.place in ('held', 'going') and v_first and not v_in and private.is_paid(v_event)
        and v_event.status = 'confirmed' and clock_timestamp() < v_event.starts_at then
$q$, $q$  elsif p.place in ('held', 'going') and v_first and v_early then
$q$),
      (4, 'public.answer_payment', $q$    -- Before the start the place goes. After it, on an event that became free, or once they were scanned in,
    -- the answer is only written down.
    if p.place in ('held', 'going') and not v_in and private.is_paid(v_event)
       and v_event.status = 'confirmed' and clock_timestamp() < v_event.starts_at then
$q$, $q$    -- Before the door opens the place goes. After that, or on an event that became free, the answer is only written down.
    if p.place in ('held', 'going') and v_early then
$q$),
      -- 2. Who paid has no name, no picture and no id there either. The team, who has no block with anybody, reads all of it.
      (5, 'private.host_payment_item', $q$    'person', case when p.user_id is not null then jsonb_build_object('id', p.user_id,
$q$, $q$    'person', case
      when private.blocked_between(p_viewer, p.user_id) then '{"id": null, "name": "Guest with a ticket", "picture": null}'::jsonb
      when p.user_id is not null then jsonb_build_object('id', p.user_id,
$q$),
      -- 3. Who asks to join has a name, because the hosts say yes or no to a person. How often they came to this community
      -- stands still from the block on: one more would tell that the guest without a name was them.
      (6, 'public.event_join_requests', $q$                          where a.user_id = r.user_id and o.community_id = v_event.community_id)
$q$, $q$                          where a.user_id = r.user_id and o.community_id = v_event.community_id
                            and not exists (select 1 from private.person_blocks k
                                             where k.created_at <= a.created_at
                                               and ((k.user_id = (select auth.uid()) and k.blocked_user_id = r.user_id)
                                                    or (k.user_id = r.user_id and k.blocked_user_id = (select auth.uid())))))
$q$)
    ) v(n, f, was, becomes) order by v.n
  loop
    -- The parts of one function go in together: none of them would do alone.
    if r.f is distinct from v_name then
      if v_name is not null then
        execute v_body;
      end if;
      v_name := r.f;
      v_body := pg_get_functiondef(r.f::regproc);
    end if;
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    v_body := replace(v_body, r.was, r.becomes);
  end loop;
  execute v_body;
end $$;
