-- Who may put a price on an event, and doing it.

-- ---------------------------------------------------------------------------
-- The team's switch
-- ---------------------------------------------------------------------------

-- Everybody who runs a community, and who was allowed before. The allowed first.
create function public.team_paid_organisers(p_search text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := private.plain_words(p_search);
begin
  perform private.require_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'person_id', o.id, 'name', o.name, 'communities', o.communities,
             'allowed', private.paid_allowed(o.id),
             'since', c.changed_at, 'by', (select u.display_name from public.users u where u.id = c.changed_by), 'note', c.note,
             'answered', n.answered, 'not_received', n.not_received)
             order by private.paid_allowed(o.id) desc, o.name, o.id)
      from (
        select u.id, private.customer_name(u.id) as name,
               (select coalesce(jsonb_agg(m.name order by m.name), '[]'::jsonb) from public.community_roles r
                  join public.communities m on m.id = r.community_id where r.user_id = u.id) as communities
          from public.users u
         where exists (select 1 from public.community_roles r where r.user_id = u.id)
            or exists (select 1 from private.paid_organiser_changes x where x.user_id = u.id)
      ) o
      left join lateral (select x.* from private.paid_organiser_changes x where x.user_id = o.id order by x.id desc limit 1) c on true
      cross join lateral (select count(*) as answered, count(*) filter (where not a.received) as not_received
                            from private.payment_answers a where a.answered_by = o.id) n
     where position(v_search in private.plain_words(o.name || ' ' || (o.communities)::text)) > 0
  ), '[]'::jsonb);
end;
$$;

create function public.team_allow_paid_events(p_person_id uuid, p_allowed boolean, p_note text)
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
  if not found or not private.is_person(p_person_id) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  if p_allowed is null or p_allowed = private.paid_allowed(p_person_id) then
    perform private.refuse_event('55000', 'no_change', 'that is the answer already');
  end if;
  insert into private.paid_organiser_changes (user_id, allowed, note, changed_by)
  values (p_person_id, p_allowed, v_note, (select auth.uid()));
end;
$$;

create function public.may_set_prices()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.paid_allowed(private.require_signed_in());
end;
$$;

-- ---------------------------------------------------------------------------
-- A price
-- ---------------------------------------------------------------------------

-- The events an organiser is setting or clearing a price for. They are locked.
create function private.priceable(p_event public.events, p_whole_run boolean)
returns setof public.events
language plpgsql
volatile
set search_path = ''
as $$
begin
  if private.event_state(p_event) not in ('requested', 'confirmed') then
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer change');
  end if;
  if clock_timestamp() >= p_event.starts_at then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  return query
    select e.* from public.events e
     where (e.id = p_event.id or (p_whole_run and e.series_id = p_event.series_id))
       and private.event_state(e) in ('requested', 'confirmed') and e.starts_at > clock_timestamp()
     order by e.id;
end;
$$;

create function public.set_event_price(
  p_event_id uuid, p_price integer, p_refund_rule text, p_refund_text text, p_method text,
  p_account_name text, p_account_number text, p_bank text default null, p_whole_run boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_text text := btrim(replace(coalesce(p_refund_text, ''), E'\r\n', E'\n'), E' \t\n');
  v_name text := btrim(regexp_replace(coalesce(p_account_name, ''), '\s+', ' ', 'g'));
  v_number text := upper(regexp_replace(coalesce(p_account_number, ''), '[\s-]+', '', 'g'));
  v_bank text := nullif(btrim(regexp_replace(coalesce(p_bank, ''), '\s+', ' ', 'g')), '');
  v_event public.events;
  e public.events;
  t private.event_terms;
  v_changed integer := 0;
  v_held integer := 0;
  v_other boolean := false;
  r record;
begin
  -- As in rsvp_going: a verification is never taken back in the middle of this.
  perform 1 from public.users u where u.id = v_user for key share;
  v_event := private.lock_event_as_organiser(p_event_id, coalesce(p_whole_run, false));
  perform private.require_verified(v_user);
  if not private.paid_allowed(v_user) then
    perform private.refuse_event('CF190', 'not_approved', 'the Commotion team has not approved you for paid events');
  end if;
  if p_price is null or p_price not between 100 and 25000 then
    perform private.refuse_event('22023', 'price', 'a price is 100 to 25,000 rupees');
  end if;
  if p_refund_rule is null or p_refund_rule not in ('none', 'until_48h', 'until_24h', 'until_start') then
    perform private.refuse_event('22023', 'refund_rule', 'choose a refund rule');
  end if;
  perform private.check_event_text(v_text, 200, 'refund_text');
  if p_method is null or p_method not in ('jazzcash', 'easypaisa', 'bank') then
    perform private.refuse_event('22023', 'method', 'method is jazzcash, easypaisa or bank');
  end if;
  if char_length(v_name) not between 2 and 60 then
    perform private.refuse_event('22023', 'account_name', 'the name on the account has 2 to 60 characters');
  end if;
  if p_method = 'bank' then
    if v_bank is null or char_length(v_bank) not between 2 and 40 then
      perform private.refuse_event('22023', 'bank', 'the name of the bank has 2 to 40 characters');
    end if;
    if v_number !~ '^[A-Z0-9]{8,34}$' then
      perform private.refuse_event('22023', 'account_number', 'an account number or IBAN has 8 to 34 letters and digits');
    end if;
  else
    v_bank := null;
    if v_number !~ '^03[0-9]{9}$' then
      perform private.refuse_event('22023', 'account_number', 'a mobile account has 11 digits and starts with 03');
    end if;
  end if;

  -- Before anything is written: people who said yes to a free event get a day to pay.
  for e in select * from private.priceable(v_event, p_whole_run) loop
    if not private.is_paid(e) and e.starts_at < clock_timestamp() + interval '24 hours' and exists (
         select 1 from public.event_rsvps x where x.event_id = e.id and x.status = 'going'
            and not private.is_host(x.user_id, e.id)) then
      perform private.refuse_event('CF191', 'too_late', 'people are going and it starts within 24 hours');
    end if;
  end loop;

  for e in select * from private.priceable(v_event, p_whole_run) loop
    t := private.terms_now(e.id);
    if t.id is not null and (t.set_by, t.rs, t.refund_rule, t.refund_text, t.method, t.bank, t.account_name, t.account_number)
         is not distinct from (v_user, p_price, p_refund_rule, v_text, p_method, v_bank, v_name, v_number) then
      continue;
    end if;
    v_changed := v_changed + 1;
    v_other := v_other or (t.method, t.bank, t.account_name, t.account_number)
      is distinct from (p_method, v_bank, v_name, v_number);
    update private.event_terms x set current = false where x.id = t.id;
    insert into private.event_terms (event_id, rs, refund_rule, refund_text, method, bank, account_name, account_number, set_by)
    values (e.id, p_price, p_refund_rule, v_text, p_method, v_bank, v_name, v_number, v_user);
    if t.id is null and e.status = 'confirmed' then
      for r in select x.user_id from public.event_rsvps x
                where x.event_id = e.id and x.status = 'going' and not private.is_host(x.user_id, e.id)
                  -- Somebody who paid before the event was free for a while.
                  and (private.open_payment(e.id, x.user_id)).id is null
                order by x.user_id loop
        perform private.hold_place(e, r.user_id, 'early', private.payment_title(e) || ' has a price now');
        v_held := v_held + 1;
      end loop;
    end if;
    perform private.settle_paid_event(e.id);
  end loop;

  -- A number that somebody else changed is how a stolen account would be misused, so all of them hear it.
  if v_other then
    perform private.tell_hosts(v_event, 'pay_details:' || v_event.id || ':' || private.epoch(clock_timestamp()),
      'The payment details of ' || private.payment_title(v_event) || ' were changed',
      private.first_name(v_user) || ' changed where people pay. If that is not right, tell us at once.');
  end if;
  return jsonb_build_object('events', v_changed, 'held', v_held);
end;
$$;

-- Any organiser can do it: it takes nothing from anybody.
create function public.clear_event_price(p_event_id uuid, p_whole_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := private.lock_event_as_organiser(p_event_id, coalesce(p_whole_run, false));
  e public.events;
  p private.payments;
  v_changed integer := 0;
begin
  for e in select * from private.priceable(v_event, p_whole_run) loop
    continue when not private.is_paid(e);
    perform private.settle_paid_event(e.id);
    v_changed := v_changed + 1;
    update private.event_terms t set current = false where t.event_id = e.id and t.current;
    for p in select x.* from private.payments x where x.event_id = e.id and x.place = 'held' order by x.held_at, x.id loop
      if p.state = 'holding' then
        perform private.end_payment(p.id, 'free');
      else
        p.place := 'going';
        p.state := case p.state when 'again' then 'not_received' else p.state end;
        p.until := null;
        perform private.save_payment(p);
      end if;
      update public.event_rsvps r set status = 'going', updated_at = clock_timestamp()
       where r.event_id = e.id and r.user_id = p.user_id;
      perform private.tell_payer(p, 'pay_hold', 'You are going to ' || private.payment_title(e),
        'It has no price any more. You do not have to pay.');
    end loop;
    perform private.move_up_waitlist(e.id);
  end loop;
  return jsonb_build_object('events', v_changed);
end;
$$;

revoke all on function private.priceable(public.events, boolean) from public, anon, authenticated;
revoke all on function
  public.team_paid_organisers(text), public.team_allow_paid_events(uuid, boolean, text), public.may_set_prices(),
  public.set_event_price(uuid, integer, text, text, text, text, text, text, boolean),
  public.clear_event_price(uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.team_paid_organisers(text), public.team_allow_paid_events(uuid, boolean, text), public.may_set_prices(),
  public.set_event_price(uuid, integer, text, text, text, text, text, text, boolean),
  public.clear_event_price(uuid, boolean)
  to authenticated, service_role;
