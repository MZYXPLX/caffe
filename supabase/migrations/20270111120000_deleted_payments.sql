-- A deleted account is out of everyone's sight at once (D121), third part: paid events, and what runs when an
-- account goes or comes back.
--
-- A host reads that a place was paid and how much, and no longer who by or the picture. Where a host is gone,
-- nobody reads their account. The team still opens a payment somebody reported, whole.
--
-- Replaced, from their newest versions: private.may_read_details, private.may_read_proof (20270105150000),
-- private.host_payment_item, public.event_payments (20270105160000), private.event_changed_payments
-- (20270105170000).

create or replace function private.may_read_details(p_user uuid, p private.payments)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id = p_user and p.place in ('held', 'going') and private.is_verified(p_user)
     and exists (select 1 from public.events e where e.id = p.event_id and e.status = 'confirmed' and e.ends_at > now())
     and exists (select 1 from private.event_terms t where t.id = p.terms_id and t.account_number is not null and t.set_by is not null
                    and (p.proof_at is not null or private.may_collect(t.set_by, p.event_id)))
$$;

-- Its owner, the organisers of its event and whoever it was paid to, as long as the owner has an account, and
-- the team once somebody reported it. Nobody lists files, and the host café's staff are none of these.

create or replace function private.may_read_proof(p_path text)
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
               or (p.user_id is not null and (private.is_host((select auth.uid()), p.event_id)
                   or exists (select 1 from private.event_terms t where t.id = p.terms_id and t.set_by = (select auth.uid()))))
               or (public.is_admin() and exists (select 1 from private.people_reports r
                                                  where r.kind = 'payment' and r.thing = p.id::text))))
$$;

-- Without a viewer it is for the team (public.team_payment), which reads the pictures of a deleted account too.

create or replace function private.host_payment_item(p private.payments, p_viewer uuid)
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
    'proof', case when p.user_id is not null or p_viewer is null then p.proof end, 'proof_at', p.proof_at,
    'old_proof', case when p.user_id is not null or p_viewer is null then p.old_proof end,
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('received', a.received, 'reason', a.reason, 'note', a.note,
                         'by', private.host_name(p.event_id, a.answered_by), 'at', a.answered_at) order by a.id), '[]'::jsonb)
                  from private.payment_answers a where a.payment_id = p.id),
    'ended', p.ended, 'ended_at', p.ended_at, 'refund', private.refund_of(p),
    'checked_in', p.user_id is not null and exists (
      select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id))
$$;

create or replace function public.event_payments(p_event_id uuid)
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
        'refund_text', t.refund_text, 'method', t.method, 'bank', t.bank,
        -- Whoever gave the account deleted theirs.
        'name', case when t.set_by is not null then t.account_name end,
        'number', case when t.set_by is not null then t.account_number end,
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
         -- Not the empty account that holds what deleted people attended: who paid is in the list already.
         where private.is_person(w.user_id) and not private.is_host(w.user_id, p_event_id)
           and not exists (select 1 from private.payments p
                            where p.event_id = p_event_id and p.user_id = w.user_id and p.proof_at is not null)) else '[]'::jsonb end)
      from mine m);
end;
$$;

create or replace function private.event_changed_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p private.payments;
  v_owed integer := 0;
  v_gone integer;
  v_title text := private.payment_title(new);
begin
  if new.status = 'cancelled' then
    for p in select x.* from private.payments x where x.event_id = new.id and x.place <> 'gone' order by x.held_at, x.id for update loop
      p := private.closed_payment(p, new, 'event_cancelled');
      perform private.save_payment(p);
      -- After the payment: event_rsvps_paid ends one that is still open, and would tell everybody twice.
      update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
       where r.event_id = new.id and r.user_id = p.user_id and r.status = 'held';
      if p.refund = 'owed' then
        v_owed := v_owed + case when p.user_id is not null then 1 else 0 end;
        perform private.tell_payer(p, 'pay_refund', 'You are owed a refund for ' || v_title,
          'The event was cancelled. The host has to refund you outside the app. Tell us if they do not.');
      else
        perform private.tell_payer(p, 'pay_refund', v_title || ' is cancelled', 'Do not pay for it any more.');
      end if;
    end loop;
    -- Whoever deleted their account paid for an event that does not take place, as everybody else here.
    update private.payments x set refund = 'owed', refund_why = 'event_cancelled'
     where x.event_id = new.id and x.user_id is null and x.left_at is not null and x.ended = 'removed'
       and x.state in ('sent', 'received') and x.refund = 'not_owed';
    select count(*) into v_gone from private.payments x
     where x.event_id = new.id and x.user_id is null and x.refund in ('owed', 'reported');
    v_owed := v_owed + v_gone;
    if v_owed > 0 then
      perform private.tell_hosts(new, 'pay_refunds:' || new.id,
        case v_owed when 1 then '1 person is' else v_owed || ' people are' end || ' owed a refund for ' || v_title,
        case when v_gone = 1 and v_owed = 1
               then 'They deleted their account. Tell us from the payment on your list, and the Commotion team helps.'
             else 'Refund them outside the app, then mark each one on your list.'
               || case v_gone when 0 then ''
                    else case v_gone when 1 then ' 1 of them has' else ' ' || v_gone || ' of them have' end
                      || ' deleted their account: tell us from the payment on your list, and the Commotion team helps.' end end,
        (select t.set_by from private.event_terms t where t.event_id = new.id and t.current));
    end if;
  else
    update private.payments x
       set changed = true,
           until = case when x.until is not null then
             greatest(least(x.until, new.starts_at), least(x.until, clock_timestamp() + interval '10 minutes')) end
     where x.event_id = new.id and x.place <> 'gone';
    for p in select x.* from private.payments x where x.event_id = new.id and x.place <> 'gone' order by x.held_at, x.id loop
      perform private.tell_payer(p, 'pay_changed', v_title || ' has moved',
        'If you paid and cannot come any more, cancel before the start and the host owes you a refund.');
    end loop;
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- An account that goes, comes back, or is erased
-- ---------------------------------------------------------------------------

-- Before the account goes, while its rows still say who it is. The archive has been written by then
-- (private.archive_account). By its name it runs after users_leave_hangouts, which tells people things.
create function private.account_out_of_sight()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p private.payments;
  e public.events;
begin
  -- An empty account that stood in for somebody is not in anything here.
  if not private.is_person(old.id) then
    return old;
  end if;
  perform private.reload_chats(old.id);
  -- The host cannot see any more whom to refund. Whoever was not told of this payment by itself is told now;
  -- private.hide_notices says why, in this notice and in one that was there.
  for p in select x.* from private.payments x
            where x.user_id = old.id and x.refund in ('owed', 'reported') order by x.held_at, x.id loop
    select v.* into e from public.events v where v.id = p.event_id;
    if e.ends_at > now() - interval '90 days' then
      perform private.tell_hosts(e, 'pay_refunds:' || p.id, 'Somebody is owed a refund for ' || private.payment_title(e),
        'Refund them outside the app, then mark it on your list.',
        (select t.set_by from private.event_terms t where t.id = p.terms_id));
    end if;
  end loop;
  perform private.hide_notices(old.id);
  return old;
end;
$$;
create trigger users_out_of_sight
  before delete on public.users
  for each row execute function private.account_out_of_sight();

create function private.account_in_sight()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.show_notices();
  perform private.reload_chats(new.user_id);
  -- Notices that came back with this account can speak of somebody who left meanwhile.
  perform private.hide_notices(a.user_id) from private.archived_accounts a
    where a.restored_at is null and a.erased_at is null and not private.is_person(a.user_id);
  return null;
end;
$$;
create trigger archived_accounts_in_sight
  after update of restored_at on private.archived_accounts
  for each row when (old.restored_at is null and new.restored_at is not null)
  execute function private.account_in_sight();

-- The erase: the old words of the notices too. A trigger on the archive, as private.erase_chat_person.
create function private.erase_hidden_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.hidden_notices h where h.archive_id = new.id;
  return null;
end;
$$;
create trigger archived_accounts_erase_notices
  after update of erased_at on private.archived_accounts
  for each row when (old.erased_at is null and new.erased_at is not null)
  execute function private.erase_hidden_notices();

revoke all on function
  private.account_out_of_sight(), private.account_in_sight(), private.erase_hidden_notices()
  from public, anon, authenticated;

-- Accounts that were deleted before this.
select private.hide_notices(a.user_id) from private.archived_accounts a
 where a.restored_at is null and a.erased_at is null and not private.is_person(a.user_id);
