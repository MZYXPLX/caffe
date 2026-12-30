-- Piece 5a: an approved host posts an event at any active café (docs/LAUNCH-FLOWS.md, flow 15; docs/contracts/
-- posting-events.md). A café with a punch card is asked and has 48 hours, as before. At one without a card nobody is
-- asked: the event is confirmed in the same transaction and has no row in event_requests.
--
--   post_event(...)      what the app calls: with the id its form made, and the price
--   propose_event(...)   builds from before, which know neither. The same event comes out.
--
-- Refusals are those of 20261223100000_event_life.sql and of set_event_price, and:
--   CF122  day    ten postings of this community in 24 hours; the hint is when it works again
--   22023  id     post_event without an id
--   P0002  not_found  the id belongs to something else

-- ---------------------------------------------------------------------------
-- 1. What an event keeps about how it came to be
-- ---------------------------------------------------------------------------
alter table public.events
  -- Everything until now was at a café that was asked.
  add column asked boolean not null default true,
  add column moved_at timestamptz;

comment on column public.events.asked is
  'The café it is at was asked, so confirmed means that the café said yes. False: posted at a café without a punch card. It stays false when that café gets its card.';
comment on column public.events.moved_at is
  'When a confirmed event last got a new time or café without anybody being asked. A change the café accepted is in event_requests.';

-- ---------------------------------------------------------------------------
-- 2. When and where
-- ---------------------------------------------------------------------------
-- Any active café. The café's row is held until the end, so that whether it has a card does not change meanwhile.
create or replace function private.check_event_time(p_cafe_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_hours jsonb;
begin
  select c.hours into v_hours from public.cafes c where c.id = p_cafe_id and c.status = 'live' for share;
  if not found then
    perform private.refuse_event('22023', 'not_partner', 'an event is at a café people can see on the map');
  elsif p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    perform private.refuse_event('22023', 'ends_before_start', 'an event ends after it starts');
  elsif p_starts_at <= clock_timestamp() then
    perform private.refuse_event('22023', 'in_the_past', 'an event starts in the future');
  -- Hours shown as "Not confirmed" stop nothing: those of a café with no time on any day, as in explore_cafes.
  elsif jsonb_path_exists(v_hours, '$.*[*]') and not private.inside_cafe_hours(v_hours, p_starts_at, p_ends_at) then
    perform private.refuse_event('22023', 'cafe_closed', 'the café is closed then');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. The price, checked in one place for set_event_price and for a posting
-- ---------------------------------------------------------------------------
-- What will be written, or a refusal. p_was_text: the words about refunds that are there already.
create function private.checked_terms(
  p_user uuid, p_price integer, p_refund_rule text, p_refund_text text, p_method text,
  p_account_name text, p_account_number text, p_bank text, p_was_text text
)
returns private.event_terms
language plpgsql
stable
set search_path = ''
as $$
declare
  t private.event_terms;
begin
  t.set_by := p_user;
  t.rs := p_price;
  t.refund_rule := p_refund_rule;
  t.refund_text := btrim(replace(coalesce(p_refund_text, ''), E'\r\n', E'\n'), E' \t\n');
  t.method := p_method;
  t.account_name := btrim(regexp_replace(coalesce(p_account_name, ''), '\s+', ' ', 'g'));
  t.account_number := upper(regexp_replace(coalesce(p_account_number, ''), '[\s-]+', '', 'g'));
  t.bank := nullif(btrim(regexp_replace(coalesce(p_bank, ''), '\s+', ' ', 'g')), '');

  if not private.paid_allowed(p_user) then
    perform private.refuse_event('CF190', 'not_approved', 'the Commotion team has not approved you for paid events');
  end if;
  if t.rs is null or t.rs not between 100 and 25000 then
    perform private.refuse_event('22023', 'price', 'a price is 100 to 25,000 rupees');
  end if;
  if t.refund_rule is null or t.refund_rule not in ('none', 'until_48h', 'until_24h', 'until_start') then
    perform private.refuse_event('22023', 'refund_rule', 'choose a refund rule');
  end if;
  perform private.check_event_text(t.refund_text, 200, 'refund_text');
  -- A new price keeps the words about refunds that are there. The name on the account and the bank are not
  -- looked at: they have to be what the bank has.
  if t.refund_text is distinct from p_was_text then
    perform private.check_words(t.refund_text);
  end if;
  if t.method is null or t.method not in ('jazzcash', 'easypaisa', 'bank') then
    perform private.refuse_event('22023', 'method', 'method is jazzcash, easypaisa or bank');
  end if;
  if char_length(t.account_name) not between 2 and 60 then
    perform private.refuse_event('22023', 'account_name', 'the name on the account has 2 to 60 characters');
  end if;
  if t.method = 'bank' then
    if t.bank is null or char_length(t.bank) not between 2 and 40 then
      perform private.refuse_event('22023', 'bank', 'the name of the bank has 2 to 40 characters');
    end if;
    if t.account_number !~ '^[A-Z0-9]{8,34}$' then
      perform private.refuse_event('22023', 'account_number', 'an account number or IBAN has 8 to 34 letters and digits');
    end if;
  else
    t.bank := null;
    if t.account_number !~ '^03[0-9]{9}$' then
      perform private.refuse_event('22023', 'account_number', 'a mobile account has 11 digits and starts with 03');
    end if;
  end if;
  return t;
end;
$$;

-- As in 20270112100000_words_everywhere.sql, with the checks above.
create or replace function public.set_event_price(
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
  v_event public.events;
  e public.events;
  n private.event_terms;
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
  n := private.checked_terms(v_user, p_price, p_refund_rule, p_refund_text, p_method, p_account_name, p_account_number,
                             p_bank, (private.terms_now(p_event_id)).refund_text);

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
         is not distinct from (n.set_by, n.rs, n.refund_rule, n.refund_text, n.method, n.bank, n.account_name, n.account_number) then
      continue;
    end if;
    v_changed := v_changed + 1;
    v_other := v_other or (t.method, t.bank, t.account_name, t.account_number)
      is distinct from (n.method, n.bank, n.account_name, n.account_number);
    update private.event_terms x set current = false where x.id = t.id;
    insert into private.event_terms (event_id, rs, refund_rule, refund_text, method, bank, account_name, account_number, set_by)
    values (e.id, n.rs, n.refund_rule, n.refund_text, n.method, n.bank, n.account_name, n.account_number, n.set_by);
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

-- ---------------------------------------------------------------------------
-- 4. Posting
-- ---------------------------------------------------------------------------
-- An event is at a café where nobody was asked: the team hears it once for each run and café, because it is the one
-- to turn to when that café objects.
create function private.tell_team_posted(p_event public.events)
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell_team('team', 'An event at a café without a punch card',
           m.name || ': ' || p_event.title || ', ' || private.when_text(p_event.starts_at) || ' at ' || c.name || ', ' || c.area || '.'
             || case p_event.repeats when 'weekly' then ' It repeats every week.' when 'monthly' then ' It repeats every month.' else '' end,
           jsonb_build_object('screen', 'event', 'eventId', p_event.id),
           'team_event:' || coalesce(p_event.series_id, p_event.id) || ':' || c.id,
           p_push_body => 'Open the app to see which one.')
    from public.communities m, public.cafes c
   where m.id = p_event.community_id and c.id = p_event.cafe_id
$$;

-- What the posting answered: also later, when the same id comes again, whatever has happened to the event since.
create function private.posted_answer(p_event public.events)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'event_ids', (select jsonb_agg(e.id order by e.starts_at, e.id) from public.events e
                   where e.id = p_event.id or e.series_id = p_event.series_id),
    'live', ask.id is null,
    'answer_by', ask.answer_by,
    'warnings', to_jsonb(private.names_place(p_event.title || ' | ' || p_event.description, p_event.cafe_id)))
    from (select) x left join lateral (
      select q.id, q.answer_by from public.event_requests q
       where q.event_id = p_event.id and q.kind = 'new' order by q.id limit 1
    ) ask on true
$$;

-- p_id null: from propose_event, where a second tap is known by the title, the café and the time.
create function private.write_posting(
  p_id uuid, p_community_id uuid, p_cafe_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz,
  p_capacity integer, p_description text, p_audience text, p_approval boolean, p_walk_ins boolean, p_repeat text,
  p_note text, p_price jsonb
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  c_per_day constant integer := 10;
  v_user constant uuid := (select auth.uid());
  v_title constant text := btrim(coalesce(p_title, ''), E' \t\r\n');
  v_description constant text := btrim(coalesce(p_description, ''), E' \t\r\n');
  v_note constant text := btrim(coalesce(p_note, ''), E' \t\r\n');
  v_event public.events;
  v_terms private.event_terms;
  v_priced constant boolean := jsonb_typeof(p_price) <> 'null';
  v_asked boolean;
  v_full timestamptz;
  v_series uuid;
  v_start timestamptz;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to post an event');
  end if;
  -- As in set_event_price: a verification is never taken back in the middle of this.
  perform 1 from public.users u where u.id = v_user for key share;
  -- One posting at a time per community, so a second tap finds the first.
  perform 1 from public.communities c where c.id = p_community_id for no key update;
  if not private.runs_community(p_community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can post events');
  end if;
  perform private.require_verified(v_user);

  -- The form sent twice. An id that is not this community's says no more than that.
  if p_id is not null then
    select e.* into v_event from public.events e where e.id = p_id;
    if found then
      if v_event.community_id <> p_community_id then
        perform private.refuse_event('P0002', 'not_found', 'no such event');
      end if;
      return private.posted_answer(v_event);
    end if;
  end if;

  if v_title = '' then
    perform private.refuse_event('22023', 'no_title', 'an event has a title');
  end if;
  perform private.check_event_text(v_title, 60, 'title');
  perform private.check_event_text(v_description, 400, 'description');
  perform private.check_event_text(v_note, 300, 'note');
  perform private.check_words(v_title);
  perform private.check_words(v_description);
  perform private.check_words(v_note);
  if p_capacity is null or p_capacity not between 4 and 60 then
    perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
  end if;
  if p_audience is null or p_audience not in ('open', 'women') then
    perform private.refuse_event('22023', 'audience', 'audience is open or women');
  end if;
  if p_repeat is null or p_repeat not in ('none', 'weekly', 'monthly') then
    perform private.refuse_event('22023', 'repeat', 'repeat is none, weekly or monthly');
  end if;

  if p_id is null then
    select e.* into v_event from public.events e
     where e.community_id = p_community_id and e.cafe_id = p_cafe_id and e.title = v_title
       and e.starts_at = p_starts_at and e.ends_at = p_ends_at
       and private.event_state(e) in ('requested', 'confirmed')
     order by e.created_at, e.id
     limit 1;
    if found then
      return private.posted_answer(v_event);
    end if;
  end if;

  perform private.check_event_time(p_cafe_id, p_starts_at, p_ends_at);
  select c.has_card into v_asked from public.cafes c where c.id = p_cafe_id;
  if v_priced then
    v_terms := private.checked_terms(v_user,
      case when p_price ->> 'price' ~ '^[0-9]{1,9}$' then (p_price ->> 'price')::integer end,
      p_price ->> 'refund_rule', p_price ->> 'refund_text', p_price ->> 'method',
      p_price ->> 'account_name', p_price ->> 'account_number', p_price ->> 'bank', null);
  end if;

  -- The tenth newest of the last 24 hours, a run counted once: when it is a day old there is room again.
  select x.at into v_full
    from (select min(e.created_at) as at from public.events e
           where e.community_id = p_community_id and e.created_at > now() - interval '24 hours'
           group by coalesce(e.series_id, e.id)) x
   order by x.at desc offset c_per_day - 1 limit 1;
  if found then
    raise exception using errcode = 'CF122', message = 'too much at once', detail = 'day',
      hint = to_char((v_full + interval '24 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;

  if p_repeat <> 'none' then
    v_series := gen_random_uuid();
  end if;
  for i in 0 .. case p_repeat when 'weekly' then 3 when 'monthly' then 2 else 0 end loop
    v_start := (p_starts_at at time zone c_tz
      + i * case p_repeat when 'monthly' then interval '1 month' else interval '7 days' end) at time zone c_tz;
    insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity,
                               status, asked, audience, approval, walk_ins, repeats, series_id)
    values (case when i = 0 and p_id is not null then p_id else gen_random_uuid() end, p_community_id, p_cafe_id,
            v_title, v_description, v_start, v_start + (p_ends_at - p_starts_at), p_capacity,
            'requested', v_asked, p_audience, coalesce(p_approval, false), coalesce(p_walk_ins, false), p_repeat, v_series)
    on conflict (id) do nothing
    returning id into v_id;
    -- Another community's form with the same id, at this very moment.
    if v_id is null then
      perform private.refuse_event('P0002', 'not_found', 'no such event');
    end if;
    v_ids := v_ids || v_id;
    if v_asked then
      insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
      values (v_id, 'new', p_cafe_id, v_start, v_start + (p_ends_at - p_starts_at), v_note, v_user,
              least(now() + interval '48 hours', p_starts_at));
    end if;
  end loop;
  select e.* into v_event from public.events e where e.id = v_ids[1];

  if v_priced then
    insert into private.event_terms (event_id, rs, refund_rule, refund_text, method, bank, account_name, account_number, set_by)
    select x.id, v_terms.rs, v_terms.refund_rule, v_terms.refund_text, v_terms.method, v_terms.bank,
           v_terms.account_name, v_terms.account_number, v_user
      from unnest(v_ids) x(id);
    -- As in set_event_price: all of them know whose number it is.
    perform private.tell_hosts(v_event, 'pay_details:' || v_event.id || ':' || private.epoch(clock_timestamp()),
      private.payment_title(v_event) || ' has a price',
      private.first_name(v_user) || ' set where people pay. If that is not right, tell us at once.');
  end if;

  -- Confirmed only now, with its price: private.tell_events tells the members and followers, as after a café's yes.
  if not v_asked then
    update public.events e set status = 'confirmed' where e.id = any (v_ids);
    perform private.tell_team_posted(v_event);
  end if;
  return private.posted_answer(v_event);
end;
$$;

create function public.post_event(
  p_id uuid,
  p_community_id uuid,
  p_cafe_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer,
  p_description text default '',
  p_audience text default 'open',
  p_approval boolean default false,
  p_walk_ins boolean default false,
  p_repeat text default 'none',
  p_note text default '',
  p_price jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_id is null then
    perform private.refuse_event('22023', 'id', 'a form sends its own id');
  end if;
  return private.write_posting(p_id, p_community_id, p_cafe_id, p_title, p_starts_at, p_ends_at, p_capacity,
    p_description, p_audience, p_approval, p_walk_ins, p_repeat, p_note, p_price);
end;
$$;

-- For builds from before 5a. An app from before 23 Dec 2026 knows two kinds the organiser approves, women and adults.
create or replace function public.propose_event(
  p_community_id uuid,
  p_cafe_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer,
  p_description text default '',
  p_audience text default 'open',
  p_repeat text default 'none',
  p_note text default '',
  p_approval boolean default null,
  p_walk_ins boolean default false
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.write_posting(null, p_community_id, p_cafe_id, p_title, p_starts_at, p_ends_at, p_capacity,
    p_description, case p_audience when 'adults' then 'open' else p_audience end, coalesce(p_approval, p_audience <> 'open'),
    p_walk_ins, p_repeat, p_note, null)
$$;

revoke all on function
  private.checked_terms(uuid, integer, text, text, text, text, text, text, text),
  private.tell_team_posted(public.events), private.posted_answer(public.events),
  private.write_posting(uuid, uuid, uuid, text, timestamptz, timestamptz, integer, text, text, boolean, boolean, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.post_event(uuid, uuid, uuid, text, timestamptz, timestamptz, integer, text, text, boolean, boolean, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.post_event(uuid, uuid, uuid, text, timestamptz, timestamptz, integer, text, text, boolean, boolean, text, text, jsonb)
  to authenticated, service_role;
