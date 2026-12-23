-- What is deleted, and the person's own copy.

-- Every night. 90 days after an event the pictures, the host's account and the notes go; the amounts, the
-- answers and the refunds stay. While a report on a payment is open, what belongs to it waits. An account that
-- went 30 days ago, when private.erase_accounts erases it, leaves no picture, note or account number either.
create function private.forget_payments()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(p.id), '{}') into v_ids
    from private.payments p join public.events e on e.id = p.event_id
   where (e.ends_at < now() - interval '90 days' or p.left_at < now() - interval '30 days')
     and (p.left_at < now() - interval '30 days' or not exists (
       select 1 from private.people_reports r where r.kind = 'payment' and r.thing = p.id::text and r.status = 'open'));
  insert into private.files_to_erase (bucket_id, path)
  select 'payment-proofs', f.path
    from private.payments p cross join lateral (values (p.proof), (p.old_proof), (p.next_proof)) f(path)
   where p.id = any (v_ids) and f.path is not null
  on conflict do nothing;
  update private.payments p set proof = null, old_proof = null, next_proof = null
   where p.id = any (v_ids) and num_nonnulls(p.proof, p.old_proof, p.next_proof) > 0;
  update private.payment_answers a set note = '' where a.payment_id = any (v_ids) and a.note <> '';
  delete from private.payment_detail_reads d where d.payment_id = any (v_ids);

  update private.event_terms t set account_name = null, account_number = null
    from public.events e
   where e.id = t.event_id and num_nonnulls(t.account_name, t.account_number) > 0
     and (t.left_at < now() - interval '30 days' or (e.ends_at < now() - interval '90 days' and not exists (
       select 1 from private.payments p join private.people_reports r on r.kind = 'payment' and r.thing = p.id::text
        where p.event_id = e.id and r.status = 'open')));

  -- A picture that was stored and never got its place: the time ran out, or the connection broke.
  if to_regclass('storage.objects') is not null then
    insert into private.files_to_erase (bucket_id, path)
    select o.bucket_id, o.name from storage.objects o
     where o.bucket_id = 'payment-proofs' and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from private.payments p where o.name in (p.proof, p.old_proof, p.next_proof))
    on conflict do nothing;
  end if;
end;
$$;

-- For my_data(). Never the host's account: that is another person's.
create function private.my_payments_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(jsonb_build_object(
        'event', private.shown_title(e, private.event_access(p_user, e)), 'day', private.lahore_date(e.starts_at),
        'rs', p.rs, 'refund_rule', p.refund_rule, 'refund_text', p.refund_text, 'held_at', p.held_at,
        'state', p.state, 'place', p.place, 'proof', p.proof, 'proof_at', p.proof_at,
        'answers', private.answers_of(p.id), 'ended', p.ended, 'refund', private.refund_of(p))
        order by p.held_at, p.id), '[]'::jsonb)
      from private.payments p join public.events e on e.id = p.event_id where p.user_id = p_user),
    'detail_reads', (select count(*) from private.payment_detail_reads d where d.user_id = p_user),
    'stopped', private.paid_stopped(p_user),
    'stops', (select coalesce(jsonb_agg(jsonb_build_object('lifted_at', l.lifted_at) order by l.lifted_at, l.id), '[]'::jsonb)
                from private.paid_stop_lifts l where l.user_id = p_user))
$$;

revoke all on function private.forget_payments(), private.my_payments_data(uuid) from public, anon, authenticated;

-- Before erase_files, at 39 past, so that the same night asks for the files.
select cron.schedule('paid-events-forget', '37 19 * * *', 'select private.forget_payments()');
