-- The perk at the counter (17.1). An owner on shift at the counter phone accepts a community's
-- event and sets what the café gives people who come, in one call and one transaction. A barista's
-- shift is still refused, and so are a shift that has ended and a café that was not asked.
--
-- p_perk is optional and comes last, so an app that does not send it is answered as before.

drop function public.counter_answer_event(text, uuid, boolean, text);

create function public.counter_answer_event(
  p_shift_token text, p_event_id uuid, p_accept boolean, p_reason text default '', p_perk text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts := private.live_owner_shift(p_shift_token);
  v_from timestamptz := clock_timestamp();
  v_answer jsonb;
begin
  if p_perk is not null and p_perk not in ('none', 'double_punch') then
    perform private.refuse_event('22023', 'perk', 'no such perk');
  end if;
  v_answer := private.answer_event_request(p_event_id, v_shift.cafe_id, v_shift.cafe_staff_id, p_accept, p_reason);

  -- Only the answer that counted sets the perk, on every event it accepted: a repeating event is
  -- answered once for the run. The run is still locked by the answer.
  if p_accept and p_perk is not null and v_answer -> 'already' = 'null'::jsonb then
    insert into private.event_perks (event_id, cafe_id, perk, set_by)
    select e.id, v_shift.cafe_id, p_perk, s.user_id
      from public.events e
      join public.cafe_staff s on s.id = v_shift.cafe_staff_id
     where e.cafe_id = v_shift.cafe_id
       and exists (
         select 1 from public.event_requests q
          where q.event_id = e.id and q.cafe_id = v_shift.cafe_id and q.status = 'accepted'
            and q.answered_by = v_shift.cafe_staff_id and q.answered_at >= v_from
            and (e.id = p_event_id or e.series_id = (
              select o.series_id from public.events o where o.id = p_event_id))
       )
    on conflict (event_id) do update
      set cafe_id = excluded.cafe_id, perk = excluded.perk, set_by = excluded.set_by,
          set_at = excluded.set_at;
  end if;
  return v_answer;
end;
$$;

-- The counter phone is not signed in: its shift is what the function checks.
revoke all on function public.counter_answer_event(text, uuid, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.counter_answer_event(text, uuid, boolean, text, text)
  to anon, authenticated, service_role;
