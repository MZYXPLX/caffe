-- A payment somebody reports goes into the queue of reports about people (20261225220000). The team reads that
-- payment, both sides' answers and the history of that event, and only once it was reported.

create function public.report_payment(p_payment_id uuid, p_problem text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  p private.payments;
  v_event public.events;
  v_mine boolean;
  v_about uuid;
begin
  perform 1 from public.events e where e.id = (select x.event_id from private.payments x where x.id = p_payment_id) for update;
  select x.* into p from private.payments x where x.id = p_payment_id for update;
  v_mine := p.user_id is not distinct from v_user;
  if p.id is null or not (v_mine or private.is_host(v_user, p.event_id)
       or exists (select 1 from private.event_terms t where t.id = p.terms_id and t.set_by = v_user)) then
    perform private.refuse_event('P0002', 'not_found', 'no such payment');
  end if;
  if p_problem is null or p_problem <> all (case when v_mine
       then array['paid_not_received', 'no_refund', 'wrong_details', 'other'] else array['false_proof', 'other'] end) then
    perform private.refuse_event('22023', 'problem', 'choose what is wrong');
  end if;
  select e.* into v_event from public.events e where e.id = p.event_id;
  if v_mine then
    -- Whoever answered last, or else whoever the money was to go to.
    v_about := coalesce((select a.answered_by from private.payment_answers a where a.payment_id = p.id order by a.id desc limit 1),
                        (select t.set_by from private.event_terms t where t.id = p.terms_id));
  else
    v_about := p.user_id;
  end if;
  if p_problem = 'no_refund' and p.refund in ('owed', 'marked') then
    p.refund := 'reported';
    perform private.save_payment(p);
  end if;
  return private.write_people_report('payment', p.id::text, nullif(v_about, v_user), 'Something else', p_note,
    jsonb_build_object('name', case when v_about is not null then private.customer_name(v_about) end,
      'problem', p_problem, 'from', case when v_mine then 'person' else 'organiser' end,
      'event', v_event.title, 'rs', p.rs, 'state', p.state, 'refund', p.refund));
end;
$$;

-- ---------------------------------------------------------------------------
-- The team
-- ---------------------------------------------------------------------------

create function public.team_payment(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p private.payments;
begin
  perform private.require_team();
  select x.* into p from private.payments x where x.id = p_payment_id
     and exists (select 1 from private.people_reports r where r.kind = 'payment' and r.thing = x.id::text);
  if p.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such reported payment');
  end if;
  return (
    select jsonb_build_object(
      'payment', private.host_payment_item(p, null) || jsonb_build_object(
        'person', case when p.user_id is not null then jsonb_build_object('id', p.user_id,
          'name', private.customer_name(p.user_id), 'stopped', private.paid_stopped(p.user_id)) end,
        'answers', (select coalesce(jsonb_agg(jsonb_build_object('received', a.received, 'reason', a.reason, 'note', a.note,
                      'by_id', a.answered_by, 'by', private.host_name(p.event_id, a.answered_by), 'at', a.answered_at) order by a.id), '[]'::jsonb)
                      from private.payment_answers a where a.payment_id = p.id)),
      'event', jsonb_build_object('id', e.id, 'title', e.title, 'community', m.name, 'community_id', m.id,
        'starts_at', e.starts_at, 'status', private.event_state(e)),
      'terms', (select jsonb_build_object('rs', t.rs, 'refund_rule', t.refund_rule, 'refund_text', t.refund_text,
                  'method', t.method, 'bank', t.bank, 'name', t.account_name, 'number', t.account_number,
                  'set_by_id', t.set_by, 'set_by', private.customer_name(t.set_by), 'set_at', t.set_at)
                  from private.event_terms t where t.id = p.terms_id),
      'changes', (select count(*) from private.event_terms t where t.event_id = e.id),
      'details_read', (select jsonb_build_object('times', count(*), 'last', max(d.read_at))
                         from private.payment_detail_reads d where d.payment_id = p.id),
      'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'note', r.note,
                    'problem', r.snapshot ->> 'problem', 'from', r.snapshot ->> 'from', 'at', r.created_at)
                    order by r.created_at desc, r.id), '[]'::jsonb)
                    from private.people_reports r where r.kind = 'payment' and r.thing = p.id::text),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id,
                    'name', case when o.user_id is not null then private.customer_name(o.user_id) end,
                    'rs', o.rs, 'state', o.state, 'place', o.place, 'ended', o.ended, 'refund', o.refund, 'held_at', o.held_at)
                    order by o.held_at desc, o.id), '[]'::jsonb)
                    from private.payments o where o.event_id = e.id and o.id <> p.id and o.proof_at is not null))
      from public.events e join public.communities m on m.id = e.community_id where e.id = p.event_id);
end;
$$;

-- People who can hold no paid place now: each "Not received" that counts, who said it, and how often that
-- host says it.
create function public.team_paid_stops()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object('person_id', s.id, 'name', private.customer_name(s.id), 'since', s.since,
             'answers', s.answers) order by s.since desc, s.id)
      from (
        select w.id, max(a.answered_at) as since,
               jsonb_agg(jsonb_build_object('payment_id', p.id, 'event', e.title, 'community', m.name,
                 'by_id', a.answered_by, 'by', case when a.answered_by is not null then private.customer_name(a.answered_by) end,
                 'reason', a.reason, 'note', a.note, 'at', a.answered_at,
                 'host_not_received', n.no, 'host_answered', n.answered) order by a.answered_at desc, a.id) as answers
          from (select distinct x.user_id as id from private.payment_answers y join private.payments x on x.id = y.payment_id
                 where not y.received and x.user_id is not null) w
          cross join lateral private.refusals_of(w.id) a
          join private.payments p on p.id = a.payment_id
          join public.events e on e.id = p.event_id
          join public.communities m on m.id = e.community_id
          cross join lateral (select count(*) as answered, count(*) filter (where not z.received) as no
                                from private.payment_answers z where z.answered_by = a.answered_by) n
         where private.paid_stopped(w.id)
         group by w.id
      ) s
  ), '[]'::jsonb);
end;
$$;

create function public.team_lift_paid_stop(p_person_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
begin
  perform private.require_team();
  v_note := private.change_note(p_note);
  perform 1 from public.users u where u.id = p_person_id for no key update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  if not private.paid_stopped(p_person_id) then
    perform private.refuse_event('55000', 'no_change', 'this person is not stopped');
  end if;
  insert into private.paid_stop_lifts (user_id, note, lifted_by) values (p_person_id, v_note, (select auth.uid()));
end;
$$;

revoke all on function
  public.report_payment(uuid, text, text), public.team_payment(uuid), public.team_paid_stops(),
  public.team_lift_paid_stop(uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.report_payment(uuid, text, text), public.team_payment(uuid), public.team_paid_stops(),
  public.team_lift_paid_stop(uuid, text)
  to authenticated, service_role;
