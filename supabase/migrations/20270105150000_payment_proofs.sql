-- The pay screen, and the picture somebody sends as proof. The edge function payment-proof is the only one
-- that puts a file in the bucket: it asks start_payment_proof as the person, takes the hidden details out of
-- the picture, stores it and tells finish_payment_proof with the service role.

create function private.answers_of(p_payment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('received', a.received, 'reason', a.reason, 'note', a.note,
           'at', a.answered_at) order by a.id), '[]'::jsonb)
    from private.payment_answers a where a.payment_id = p_payment_id
$$;

-- Whether this person may be shown where to pay for it now. A host who may not collect any more is shown only
-- to somebody who sent a proof to them.
create function private.may_read_details(p_user uuid, p private.payments)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id = p_user and p.place in ('held', 'going') and private.is_verified(p_user)
     and exists (select 1 from public.events e where e.id = p.event_id and e.status = 'confirmed' and e.ends_at > now())
     and exists (select 1 from private.event_terms t where t.id = p.terms_id and t.account_number is not null
                    and (p.proof_at is not null or private.may_collect(t.set_by, p.event_id)))
$$;

-- A payment as its person reads it, without the details.
create function private.payment_item(p private.payments)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'event_id', p.event_id, 'state', p.state, 'place', p.place,
    'until', p.until, 'now', clock_timestamp(),
    'rs', p.rs, 'refund_rule', p.refund_rule, 'refund_text', p.refund_text,
    'taking', private.paid_taking(p.event_id), 'changed', p.changed,
    'proof', p.proof, 'proof_at', p.proof_at,
    'answers', private.answers_of(p.id), 'ended', p.ended, 'refund', private.refund_of(p))
$$;

-- Null without a payment, also for an event that does not exist. Not a stable function: it records who was
-- shown the host's account.
create function public.my_payment(p_event_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  p private.payments := private.last_payment(p_event_id, v_user);
  t private.event_terms;
begin
  if p.id is null then
    return null;
  end if;
  if private.may_read_details(v_user, p) then
    select x.* into t from private.event_terms x where x.id = p.terms_id;
    insert into private.payment_detail_reads (payment_id, terms_id, user_id) values (p.id, t.id, v_user);
  end if;
  return private.payment_item(p) || jsonb_build_object('details', case when t.id is not null then
    jsonb_build_object('method', t.method, 'bank', t.bank, 'name', t.account_name, 'number', t.account_number) end);
end;
$$;

-- Every payment that had a proof or is open, the newest first.
create function public.my_payments()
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
    select jsonb_agg(private.payment_item(p) || jsonb_build_object('event', jsonb_build_object('id', e.id,
             'title', private.shown_title(e, private.event_access(v_user, e)), 'day', private.lahore_date(e.starts_at),
             'status', private.event_state(e))) order by p.held_at desc, p.id)
      from private.payments p join public.events e on e.id = p.event_id
     where p.user_id = v_user and (p.proof_at is not null or p.place <> 'gone')
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- The proof
-- ---------------------------------------------------------------------------

create function public.start_payment_proof(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  p private.payments;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in first');
  end if;
  perform 1 from public.events e where e.id = p_event_id for update;
  p := private.open_payment(p_event_id, v_user);
  if p.id is null or p.place <> 'held' or p.state not in ('holding', 'again') or p.until <= clock_timestamp()
     or not private.is_verified(v_user) then
    perform private.refuse_event('CF195', 'no_hold', 'no place is held for you to pay for');
  end if;
  -- What began in time is not lost on a slow connection.
  if not p.extended then
    p.until := greatest(p.until, clock_timestamp() + interval '2 minutes');
    p.extended := true;
  end if;
  p.next_proof := v_user || '/' || p.id || '-' || left(gen_random_uuid()::text, 8) || '.jpg';
  perform private.save_payment(p);
  return jsonb_build_object('id', p.id, 'path', p.next_proof);
end;
$$;

create function public.finish_payment_proof(p_payment_id uuid, p_path text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  p private.payments;
  v_event public.events;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'only the server can do this' using errcode = '42501';
  end if;
  select e.* into v_event from public.events e
   where e.id = (select x.event_id from private.payments x where x.id = p_payment_id) for update;
  select x.* into p from private.payments x where x.id = p_payment_id for update;
  if p.id is null or p.place <> 'held' or p.state not in ('holding', 'again') or p.next_proof is distinct from p_path
     or p.until <= clock_timestamp() then
    perform private.refuse_event('CF195', 'no_hold', 'no place is held for you to pay for');
  end if;
  p.old_proof := p.proof;
  p.proof := p_path;
  p.next_proof := null;
  p.proof_at := clock_timestamp();
  p.state := 'sent';
  p.until := null;
  p.extended := false;
  perform private.save_payment(p);
  perform private.tell_hosts(v_event, 'pay_proof:' || p.id || ':' || private.epoch(p.proof_at),
    'A payment for ' || private.payment_title(v_event) || ' is waiting for you',
    'Somebody sent a picture of their payment. Look in your account, then say if it arrived.',
    (select t.set_by from private.event_terms t where t.id = p.terms_id));
  -- In the last hour, and in the ten minutes after the start, they are going at once.
  perform private.settle_paid_event(v_event.id);
  return true;
end;
$$;

-- Its owner, the organisers of its event, whoever it was paid to, and the team once somebody reported it.
-- Nobody lists files, and the host café's staff are none of these.
create function private.may_read_proof(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(current_setting('storage.operation', true), '') not like '%list%'
     and exists (
       select 1 from private.payments p
        where p_path in (p.proof, p.old_proof)
          and (p.user_id = (select auth.uid())
               or private.is_host((select auth.uid()), p.event_id)
               or exists (select 1 from private.event_terms t where t.id = p.terms_id and t.set_by = (select auth.uid()))
               or (public.is_admin() and exists (select 1 from private.people_reports r
                                                  where r.kind = 'payment' and r.thing = p.id::text))))
$$;

do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'no storage here: the policy for payment proofs is left out';
    return;
  end if;
  execute $sql$
    create policy "payment proofs: read what you may see" on storage.objects for select to authenticated
      using (bucket_id = 'payment-proofs' and private.may_read_proof(name))
  $sql$;
end;
$$;

revoke all on function
  private.answers_of(uuid), private.may_read_details(uuid, private.payments), private.payment_item(private.payments),
  private.may_read_proof(text)
  from public, anon, authenticated;
grant execute on function private.may_read_proof(text) to authenticated;
revoke all on function
  public.my_payment(uuid), public.my_payments(), public.start_payment_proof(uuid), public.finish_payment_proof(uuid, text)
  from public, anon, authenticated;
grant execute on function public.my_payment(uuid), public.my_payments(), public.start_payment_proof(uuid)
  to authenticated, service_role;
grant execute on function public.finish_payment_proof(uuid, text) to service_role;
