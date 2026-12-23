-- The host's side: who paid, "Received" and "Not received", and refunds. Commotion writes down what they say.

-- The payment somebody is about to answer or mark, with its event locked and its time settled. Not there for
-- anybody but the organisers of the event and whoever set the account it was paid to.
create function private.host_payment(p_payment_id uuid)
returns private.payments
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  p private.payments;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in first');
  end if;
  select x.* into p from private.payments x where x.id = p_payment_id;
  if p.id is null or not (private.is_host(v_user, p.event_id)
       or exists (select 1 from private.event_terms t where t.id = p.terms_id and t.set_by = v_user))
     or p.user_id = v_user then
    perform private.refuse_event('P0002', 'not_found', 'no such payment');
  end if;
  perform 1 from public.events e where e.id = p.event_id for update;
  perform private.settle_paid_event(p.event_id);
  select x.* into p from private.payments x where x.id = p_payment_id for update;
  return p;
end;
$$;

-- An organiser as the community shows them.
create function private.host_name(p_event_id uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select r.display_name from public.events e
                     join public.community_roles r on r.community_id = e.community_id and r.user_id = p_user
                    where e.id = p_event_id), private.first_name(p_user))
$$;

create function private.host_payment_item(p private.payments, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'person', case when p.user_id is not null then jsonb_build_object('id', p.user_id,
      'name', private.first_name(p.user_id), 'picture', private.profile_picture(p_viewer, p.user_id)) end,
    'state', p.state, 'place', p.place, 'rs', p.rs, 'refund_rule', p.refund_rule, 'refund_text', p.refund_text,
    'hold', p.hold, 'held_at', p.held_at, 'until', p.until, 'changed', p.changed,
    'proof', p.proof, 'proof_at', p.proof_at, 'old_proof', p.old_proof,
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('received', a.received, 'reason', a.reason, 'note', a.note,
                         'by', private.host_name(p.event_id, a.answered_by), 'at', a.answered_at) order by a.id), '[]'::jsonb)
                  from private.payment_answers a where a.payment_id = p.id),
    'ended', p.ended, 'ended_at', p.ended_at, 'refund', private.refund_of(p),
    'checked_in', p.user_id is not null and exists (
      select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id))
$$;

-- A payment with a proof never leaves this list. Somebody who left the community, but was paid, reads the
-- payments made to them and nothing else.
create function public.event_payments(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_event public.events;
  v_host boolean;
  t private.event_terms;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  v_host := private.is_host(v_user, p_event_id);
  if v_event.id is null or not (v_host or exists (
       select 1 from private.payments p join private.event_terms x on x.id = p.terms_id
        where p.event_id = p_event_id and x.set_by = v_user and p.proof_at is not null)) then
    if v_event.id is null or private.event_access(v_user, v_event) = 'none' then
      perform private.refuse_event('P0002', 'not_found', 'no such event');
    end if;
    perform private.refuse_event('42501', 'not_organiser', 'only this event''s organisers can read this');
  end if;
  t := private.terms_now(p_event_id);
  return (
    with mine as (
      select p as pay, (p).* from private.payments p
       where p.event_id = p_event_id and p.user_id is distinct from v_user
         and (p.proof_at is not null or (v_host and p.place = 'held'))
         and (v_host or exists (select 1 from private.event_terms x where x.id = p.terms_id and x.set_by = v_user))
    )
    select jsonb_build_object(
      'event', jsonb_build_object('id', v_event.id,
        'title', private.shown_title(v_event, private.event_access(v_user, v_event)),
        'starts_at', v_event.starts_at, 'status', private.event_state(v_event)),
      'terms', case when v_host and t.id is not null then jsonb_build_object('rs', t.rs, 'refund_rule', t.refund_rule,
        'refund_text', t.refund_text, 'method', t.method, 'bank', t.bank, 'name', t.account_name, 'number', t.account_number,
        'set_by', private.host_name(p_event_id, t.set_by), 'set_at', t.set_at, 'taking', private.paid_taking(p_event_id)) end,
      'counts', jsonb_build_object(
        'holding', count(*) filter (where m.state in ('holding', 'again')),
        'waiting', count(*) filter (where m.state = 'sent'),
        'received', count(*) filter (where m.state = 'received'),
        'refunds_owed', count(*) filter (where m.refund in ('owed', 'reported'))),
      'payments', coalesce(jsonb_agg(private.host_payment_item(m.pay, v_user)
        order by m.state = 'sent' desc, coalesce(m.proof_at, m.held_at) desc, m.id), '[]'::jsonb),
      -- Who is there or walked in and sent no proof: they pay at the door.
      'walk_ins', case when v_host and exists (select 1 from private.event_terms x where x.event_id = p_event_id) then (
        select coalesce(jsonb_agg(jsonb_build_object('name', private.first_name(w.user_id),
                 'picture', private.profile_picture(v_user, w.user_id), 'at', w.at, 'checked_in', w.checked_in)
                 order by w.at, w.user_id), '[]'::jsonb)
          from (select a.user_id, a.created_at as at, true as checked_in
                  from public.event_attendance a where a.event_id = p_event_id
                union all
                select r.user_id, r.walk_in_at, false
                  from public.event_rsvps r where r.event_id = p_event_id and r.walk_in_at is not null
                   and not exists (select 1 from public.event_attendance a where a.event_id = r.event_id and a.user_id = r.user_id)) w
         where not private.is_host(w.user_id, p_event_id)
           and not exists (select 1 from private.payments p
                            where p.event_id = p_event_id and p.user_id = w.user_id and p.proof_at is not null)) else '[]'::jsonb end)
      from mine m);
end;
$$;

-- The events of the caller where something waits for them. Over or cancelled ones too.
create function public.payments_to_answer()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('event_id', e.id, 'community_id', e.community_id,
             'title', private.shown_title(e, private.event_access(v_user, e)),
             'starts_at', e.starts_at, 'status', private.event_state(e), 'waiting', n.waiting, 'refunds_owed', n.owed)
             order by e.starts_at, e.id)
      from (
        select p.event_id, count(*) filter (where p.state = 'sent') as waiting,
               count(*) filter (where p.refund in ('owed', 'reported')) as owed
          from private.payments p join private.event_terms t on t.id = p.terms_id
         where (p.state = 'sent' or p.refund in ('owed', 'reported')) and p.user_id is distinct from v_user
           and (t.set_by = v_user or private.is_host(v_user, p.event_id))
         group by p.event_id
      ) n join public.events e on e.id = n.event_id
  ), '[]'::jsonb);
end;
$$;

create function public.answer_payment(p_payment_id uuid, p_received boolean, p_reason text default null, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_note text := btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n');
  p private.payments := private.host_payment(p_payment_id);
  v_event public.events;
  v_title text;
  v_first boolean;
  v_in boolean;
begin
  select e.* into v_event from public.events e where e.id = p.event_id;
  v_title := private.payment_title(v_event);
  if p_received is null or (not p_received and (p_reason is null
       or p_reason not in ('nothing_arrived', 'wrong_amount', 'cannot_read', 'other_account', 'other'))) then
    perform private.refuse_event('22023', 'reason', 'say why it was not received');
  end if;
  perform private.check_event_text(v_note, 200, 'note');
  if not p_received and p_reason = 'other' and v_note = '' then
    perform private.refuse_event('22023', 'note', 'say why in a few words');
  end if;
  if p.state in ('holding', 'lapsed', 'released') then
    perform private.refuse_event('CF196', 'no_proof', 'there is no proof to answer');
  elsif p.state = 'received' and not p_received then
    perform private.refuse_event('CF196', 'received', 'you said that this payment arrived');
  elsif p.state = 'received' or (p.state in ('again', 'not_received') and not p_received) then
    perform private.refuse_event('CF196', 'same', 'that is the answer already');
  end if;

  v_first := not exists (select 1 from private.payment_answers a where a.payment_id = p.id and not a.received);
  v_in := p.user_id is not null and exists (
    select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id);
  insert into private.payment_answers (payment_id, received, reason, note, answered_by)
  values (p.id, p_received, case when not p_received then p_reason end, case when p_received then '' else v_note end, v_user);

  if p_received then
    p.state := 'received';
    p.until := null;
    p.next_proof := null;
    if p.place = 'held' then
      p.place := 'going';
      perform private.save_payment(p);
      update public.event_rsvps r set status = 'going', updated_at = clock_timestamp()
       where r.event_id = p.event_id and r.user_id = p.user_id;
    elsif p.place = 'gone' and p.refund is null then
      if v_event.status = 'cancelled' then
        p.refund := 'owed';
        p.refund_why := 'event_cancelled';
      elsif p.ended in ('cancelled', 'removed') then
        p.refund := private.refund_by_rule(p, v_event, p.ended_at);
        p.refund_why := case when p.refund = 'owed' and p.changed then 'event_changed' else 'rule' end;
      elsif p.ended = 'not_received' and clock_timestamp() < v_event.starts_at and private.may_attend(p.user_id, v_event)
            and public.places_left(v_event) > 0 and not exists (
              select 1 from public.event_rsvps r where r.event_id = p.event_id and r.user_id = p.user_id
                 and r.status in ('going', 'held', 'declined')) then
        -- It arrived late, and there is room.
        p.place := 'going';
        p.ended := null;
        p.ended_at := null;
        perform private.save_payment(p);
        insert into public.event_rsvps (event_id, user_id, status, updated_at)
        values (p.event_id, p.user_id, 'going', clock_timestamp())
        on conflict (event_id, user_id)
          do update set status = excluded.status, updated_at = excluded.updated_at, queued_at = null, walk_in_at = null;
      elsif p.ended = 'not_received' then
        p.refund := 'owed';
        p.refund_why := 'no_place';
      end if;
      perform private.save_payment(p);
    else
      perform private.save_payment(p);
    end if;
    perform private.tell_payer(p, 'pay_answer',
      case when p.place = 'going' and v_event.starts_at > clock_timestamp() then 'You are going to ' || v_title
           else 'The host answered about ' || v_title end,
      'The host says your payment arrived.' || case p.refund when 'owed' then ' They owe you a refund.' else '' end);
  elsif p.place in ('held', 'going') and v_first and not v_in and private.is_paid(v_event)
        and v_event.status = 'confirmed' and clock_timestamp() < v_event.starts_at then
    p.state := 'again';
    p.place := 'held';
    p.until := private.long_until(v_event, interval '12 hours');
    p.extended := false;
    perform private.save_payment(p);
    update public.event_rsvps r set status = 'held', updated_at = clock_timestamp()
     where r.event_id = p.event_id and r.user_id = p.user_id;
    perform private.tell_payer(p, 'pay_answer', 'The host did not find your payment for ' || v_title,
      private.refusal_text(p_reason, v_note) || ' Send another picture by ' || private.when_text(p.until)
      || ', or the place goes back.');
  else
    -- Before the start the place goes. After it, on an event that became free, or once they were scanned in,
    -- the answer is only written down.
    if p.place in ('held', 'going') and not v_in and private.is_paid(v_event)
       and v_event.status = 'confirmed' and clock_timestamp() < v_event.starts_at then
      p.state := 'not_received';
      p := private.closed_payment(p, v_event, 'not_received');
    else
      p.state := 'not_received';
      if p.refund in ('owed', 'not_owed') then
        -- By the host's word there is nothing to give back. The person can report it.
        p.refund := null;
        p.refund_why := null;
      end if;
    end if;
    perform private.save_payment(p);
    if p.ended = 'not_received' then
      update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
       where r.event_id = p.event_id and r.user_id = p.user_id;
      perform private.move_up_waitlist(p.event_id);
    end if;
    perform private.tell_payer(p, 'pay_answer',
      case p.ended when 'not_received' then 'Your place at ' || v_title || ' went back'
                   else 'The host answered about ' || v_title end,
      'The host says your payment did not arrive. ' || private.refusal_text(p_reason, v_note)
      || ' If you paid, tell us from the payment page.');
  end if;
  return private.host_payment_item(p, v_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Refunds
-- ---------------------------------------------------------------------------

-- Also one the host gives of their own accord, to somebody whose payment arrived.
create function public.mark_refunded(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p private.payments := private.host_payment(p_payment_id);
begin
  if p.proof_at is null or p.refund in ('marked', 'confirmed') or (p.refund is null and p.state <> 'received') then
    perform private.refuse_event('CF197', 'no_refund', 'there is no refund to mark');
  end if;
  p.refund := 'marked';
  p.refund_marked_at := clock_timestamp();
  perform private.save_payment(p);
  perform private.tell_payer(p, 'pay_refund', 'The host says they refunded you',
    'Look in your account, then say if it arrived.');
  return private.host_payment_item(p, (select auth.uid()));
end;
$$;

create function public.confirm_refund(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  p private.payments;
begin
  perform 1 from public.events e
    where e.id = (select x.event_id from private.payments x where x.id = p_payment_id and x.user_id = v_user) for update;
  select x.* into p from private.payments x where x.id = p_payment_id and x.user_id = v_user for update;
  if p.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such payment');
  end if;
  if p.refund is null or p.refund not in ('owed', 'marked', 'reported') then
    perform private.refuse_event('CF197', 'no_refund', 'there is no refund to confirm');
  end if;
  p.refund := 'confirmed';
  perform private.save_payment(p);
  return private.payment_item(p);
end;
$$;

revoke all on function
  private.host_payment(uuid), private.host_name(uuid, uuid), private.host_payment_item(private.payments, uuid)
  from public, anon, authenticated;
revoke all on function
  public.event_payments(uuid), public.payments_to_answer(), public.answer_payment(uuid, boolean, text, text),
  public.mark_refunded(uuid), public.confirm_refund(uuid)
  from public, anon, authenticated;
grant execute on function
  public.event_payments(uuid), public.payments_to_answer(), public.answer_payment(uuid, boolean, text, text),
  public.mark_refunded(uuid), public.confirm_refund(uuid)
  to authenticated, service_role;
