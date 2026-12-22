-- B2: attendance at the barista's scan. A scan at the host café can also mark the customer at an
-- event there, from 30 minutes before its start to its end, with 0 drinks or more. The visit, its
-- punches and XP, the attendance and its XP are one transaction.
--
-- What changes for the counter phone (each function's own comment has the details):
--   staff_scan          the 'ok' result gains events: those this customer could be marked at now
--   staff_record_visit  a second form with p_event_id. The three-argument call is as before.
--   staff_undo_visit    also takes back the attendance and its XP
--
-- Not here yet: the event perk, the community board and the waitlist.

-- ---------------------------------------------------------------------------
-- visits.event_id: set on the visit that marked the attendance, and kept if it is undone.
-- ---------------------------------------------------------------------------
alter table public.visits
  add constraint visits_event_id_fkey foreign key (event_id) references public.events (id);

create index visits_event_id_idx on public.visits (event_id) where event_id is not null;

-- ---------------------------------------------------------------------------
-- event_attendance: who was scanned at which event, and by which visit. Undoing the visit deletes
-- the row, so the person can be marked again; the undone visit keeps the event's id.
-- ---------------------------------------------------------------------------
create table public.event_attendance (
  event_id uuid not null references public.events (id),
  user_id uuid not null references public.users (id) on delete cascade,
  visit_id uuid not null unique references public.visits (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_attendance_user_id_idx on public.event_attendance (user_id);

comment on table public.event_attendance is 'Written only by staff_record_visit and staff_undo_visit.';

alter table public.event_attendance enable row level security;

revoke all on table public.event_attendance from anon, authenticated;
grant all on table public.event_attendance to service_role;
grant select on table public.event_attendance to authenticated;

create policy "event_attendance: read own"
  on public.event_attendance for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- xp_ledger: a new source.
--   event  source_id = event id : user id : n    30 for attending
-- n is how many times this award has been undone, so a second award that still stands always hits
-- the unique key, and a customer marked again after an undo is still paid.
-- ---------------------------------------------------------------------------
alter table public.xp_ledger
  drop constraint xp_ledger_source_check,
  add constraint xp_ledger_source_check check (source in ('visit', 'first_visit', 'event', 'undo'));

-- The order visits were recorded in, taken under the customer's lock. Undo needs it, and a visit
-- with 0 drinks has no punch row to take it from.
alter table private.visit_results add column seq bigint generated always as identity;

-- ---------------------------------------------------------------------------
-- Room. A place is held by everyone Going and by every walk-in already scanned. rsvp_going uses
-- this too, so nobody takes a walk-in's place in the last 30 minutes before the start.
-- ---------------------------------------------------------------------------
create or replace function public.places_left(public.events)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    ($1).capacity - public.going_count($1) - (
      select count(*)::integer from public.event_attendance a
       where a.event_id = ($1).id
         and not exists (
           select 1 from public.event_rsvps r
            where r.event_id = a.event_id and r.user_id = a.user_id and r.status = 'going'
         )
    ), 0)
$$;

-- When scans start to count for an event. They stop at ends_at; both moments count.
create or replace function private.event_opens_at(p_event public.events)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select p_event.starts_at - interval '30 minutes'
$$;

revoke all on function private.event_opens_at(public.events) from public, anon, authenticated;

-- As in 20261213170000, but a visit with 0 drinks does not use up one of the day's 2 check-ins.
-- Kept in step with private.record_visit_core below.
create or replace function private.xp_drinks_left(p_user_id uuid, p_cafe_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  with day as (
    select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi' as starts
  ),
  todays as (
    select v.id
      from public.visits v, day
     where v.user_id = p_user_id and v.cafe_id = p_cafe_id
       and v.created_at >= day.starts and v.created_at < day.starts + interval '1 day'
       and v.undone_at is null
       and v.drinks > 0
  )
  select case
    when (select count(*) from todays) >= 2 then 0
    else greatest(0, 3 - (
      select coalesce(sum(x.delta), 0) / 10
        from public.xp_ledger x
       where x.source = 'visit' and x.visit_id in (select t.id from todays t)
    ))::integer
  end
$$;

-- ---------------------------------------------------------------------------
-- The visit and everything it earns, as in 20261213160000, now with an event. The caller has
-- checked the customer, the drinks and the event, and holds the customer's visit lock and the
-- event's row. Without an event the result is exactly as before. With one it also has
--   event     {id, title, community_name, attendance, xp, no_xp_reason}
--   xp.event  the same number as event.xp, included in xp_added
-- attendance is false only for someone already marked at this event. no_xp_reason is null when XP
-- was given, or 'already_attended', 'organiser' or 'daily_limit'.
-- ---------------------------------------------------------------------------
drop function private.record_visit_core(public.cafes, public.brands, uuid, uuid, text, uuid, bigint, integer);

create function private.record_visit_core(
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_method text,
  p_device_id uuid,
  p_code_window bigint,
  p_drinks integer,
  p_event_id uuid default null
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  c_xp_per_drink constant integer := 10;
  c_xp_drinks_per_day constant integer := 3;
  c_xp_checkins_per_day constant integer := 2;
  c_first_visit_xp constant integer := 40;
  c_event_xp constant integer := 30;
  c_xp_events_per_day constant integer := 2;
  c_reward_life constant interval := interval '90 days';
  c_flag_above constant integer := 10;
  v_visit_id uuid;
  v_punches integer;
  v_reward_id uuid;
  v_rewards jsonb := '[]'::jsonb;
  v_day_start timestamptz;
  v_prior_checkins integer;
  v_counted_drinks integer;
  v_xp_drinks integer := 0;
  v_xp_first integer := 0;
  v_xp_event integer := 0;
  v_xp_total integer;
  v_attends boolean := false;
  v_no_xp_reason text;
  v_season uuid;
  v_result jsonb;
begin
  v_attends := p_event_id is not null and not exists (
    select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p_user_id
  );

  -- The visit.
  insert into public.visits (user_id, cafe_id, staff_id, device_id, drinks, method, code_window, event_id)
  values (p_user_id, p_cafe.id, p_staff_id, p_device_id, p_drinks, p_method, p_code_window,
          case when v_attends then p_event_id end)
  returning id into v_visit_id;

  -- Punches: one per drink on the brand's card. Each full card becomes a reward and the rest
  -- carry on to a new card, so one big order can fill several. No drinks, no card.
  if p_drinks > 0 then
    insert into public.cards (user_id, brand_id) values (p_user_id, p_brand.id)
    on conflict (user_id, brand_id) do nothing;
    select c.punches into v_punches
      from public.cards c
     where c.user_id = p_user_id and c.brand_id = p_brand.id
       for update;

    insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, staff_id)
    values (p_user_id, p_brand.id, p_cafe.id, p_drinks, 'visit', v_visit_id, p_staff_id);
    v_punches := v_punches + p_drinks;

    while v_punches >= p_brand.card_slots loop
      insert into public.rewards (user_id, brand_id, cafe_id, visit_id, reward_text, expires_at)
      values (p_user_id, p_brand.id, p_cafe.id, v_visit_id, p_brand.reward_text, now() + c_reward_life)
      returning id into v_reward_id;
      insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id)
      values (p_user_id, p_brand.id, p_cafe.id, -p_brand.card_slots, 'card_full', v_visit_id,
              v_reward_id, p_staff_id);
      v_rewards := v_rewards || jsonb_build_array(
        jsonb_build_object('id', v_reward_id, 'expires_at', now() + c_reward_life));
      v_punches := v_punches - p_brand.card_slots;
    end loop;

    update public.cards c
       set punches = v_punches, updated_at = now()
     where c.user_id = p_user_id and c.brand_id = p_brand.id;
  end if;

  -- XP for drinks. Per customer, per café, per Asia/Karachi day: only the first 2 check-ins with
  -- drinks earn, and across them only 3 drinks. Undone visits do not count.
  v_day_start := date_trunc('day', now() at time zone c_tz) at time zone c_tz;

  select count(*) into v_prior_checkins
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null
     and v.drinks > 0
     and v.id <> v_visit_id;

  select coalesce(sum(x.delta), 0) / c_xp_per_drink into v_counted_drinks
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit'
     and v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  if v_prior_checkins < c_xp_checkins_per_day then
    v_xp_drinks := greatest(0, least(p_drinks, c_xp_drinks_per_day - v_counted_drinks));
  end if;

  if v_xp_drinks > 0 then
    v_season := private.season_for(p_cafe.city, now());
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (p_user_id, v_season, p_cafe.city, v_xp_drinks * c_xp_per_drink, 'visit',
            v_visit_id::text, p_cafe.id, v_visit_id);
  end if;

  -- First visit to this café: no other live visit there. An undone visit does not count, and
  -- its bonus was taken back with it.
  if not exists (
    select 1 from public.visits v
     where v.user_id = p_user_id and v.cafe_id = p_cafe.id
       and v.undone_at is null and v.id <> v_visit_id
  ) then
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (p_user_id, v_season, p_cafe.city, c_first_visit_xp, 'first_visit',
            v_visit_id::text, p_cafe.id, v_visit_id);
    v_xp_first := c_first_visit_xp;
  end if;

  -- Attendance and its XP: once per event, at most 2 events per Asia/Karachi day at any café, and
  -- never for the community's own organisers and co-hosts. The host café's staff never get here:
  -- the visit itself is refused.
  if v_attends then
    insert into public.event_attendance (event_id, user_id, visit_id)
    values (p_event_id, p_user_id, v_visit_id);

    if exists (
      select 1
        from public.events e
        join public.community_roles r on r.community_id = e.community_id
       where e.id = p_event_id and r.user_id = p_user_id
    ) then
      v_no_xp_reason := 'organiser';
    elsif (
      select count(*)
        from public.xp_ledger x
        join public.visits v on v.id = x.visit_id
       where x.user_id = p_user_id and x.source = 'event'
         and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
         and v.undone_at is null
    ) >= c_xp_events_per_day then
      v_no_xp_reason := 'daily_limit';
    else
      v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
      select p_user_id, v_season, p_cafe.city, c_event_xp, 'event',
             concat_ws(':', p_event_id, p_user_id, count(*)), p_cafe.id, v_visit_id
        from public.xp_ledger x
        join public.xp_ledger u on u.source = 'undo' and u.source_id = x.id::text
       where x.user_id = p_user_id and x.source = 'event'
         and x.source_id like concat_ws(':', p_event_id, p_user_id, '%');
      v_xp_event := c_event_xp;
    end if;
  elsif p_event_id is not null then
    v_no_xp_reason := 'already_attended';
  end if;

  v_xp_total := v_xp_drinks * c_xp_per_drink + v_xp_first + v_xp_event;
  if v_xp_total > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp_total, now())
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = excluded.reached_at;
  end if;

  -- Trust.
  if p_drinks > c_flag_above then
    insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail)
    values ('large_order', p_cafe.id, p_user_id, p_staff_id, v_visit_id,
            jsonb_build_object('drinks', p_drinks));
  end if;

  v_result := jsonb_build_object(
    'status', 'recorded',
    'repeat', false,
    'visit_id', v_visit_id,
    'customer', jsonb_build_object('display_name', private.customer_name(p_user_id)),
    'drinks', p_drinks,
    'punches_added', p_drinks,
    'rewards_created', v_rewards,
    'card', private.card_state(p_user_id, p_brand.id),
    'xp_added', v_xp_total,
    'xp', jsonb_build_object('drinks', v_xp_drinks * c_xp_per_drink, 'first_visit', v_xp_first)
  );
  if p_event_id is null then
    return v_result;
  end if;

  return jsonb_set(v_result, '{xp,event}', to_jsonb(v_xp_event)) || (
    select jsonb_build_object('event', jsonb_build_object(
             'id', e.id,
             'title', e.title,
             'community_name', m.name,
             'attendance', v_attends,
             'xp', v_xp_event,
             'no_xp_reason', v_no_xp_reason))
      from public.events e
      join public.communities m on m.id = e.community_id
     where e.id = p_event_id
  );
end;
$$;

revoke all on function private.record_visit_core(public.cafes, public.brands, uuid, uuid, text, uuid, bigint, integer, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The counter phone.
-- ---------------------------------------------------------------------------

-- Scan a customer's pass. Writes nothing.
--   status 'ok'            customer, card, is_staff_here, already_recorded, max_drinks,
--                          phone_masked, member_since, xp_drinks_left, first_visit, events
--   status 'invalid_pass'  reason 'format', 'device' or 'code' (see private.verify_pass)
--   status 'code_used'     this code window was already recorded at another café
--   status 'undone'        this code window was a visit here that was undone: ask for the next code
-- is_staff_here is true for current staff of any café of this brand; recording refuses them.
-- already_recorded is true when this code window is already a visit here: recording returns
-- that first result again.
-- events: confirmed events at this café whose scans count right now, by start, or []. Each is
--   {id, title, community_name, starts_at, ends_at, going, attended, has_room}
-- going: this customer is Going. attended: already marked. has_room: a walk-in would fit.
create or replace function public.staff_scan(p_shift_token text, p_payload text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_brand public.brands;
  v_cafe_id uuid;
  v_pass record;
  v_visit_cafe uuid;
  v_undone_at timestamptz;
begin
  v_shift := private.live_shift(p_shift_token);
  v_cafe_id := v_shift.cafe_id;
  select b.* into v_brand
    from public.brands b join public.cafes c on c.brand_id = b.id
   where c.id = v_cafe_id;

  select * into v_pass from private.verify_pass(p_payload);
  if v_pass.problem is not null then
    return jsonb_build_object('status', 'invalid_pass', 'reason', v_pass.problem);
  end if;

  select v.cafe_id, v.undone_at into v_visit_cafe, v_undone_at
    from public.visits v
   where v.user_id = v_pass.user_id and v.code_window = v_pass.code_window;
  if v_visit_cafe is not null and v_visit_cafe <> v_cafe_id then
    return jsonb_build_object('status', 'code_used');
  end if;
  if v_undone_at is not null then
    return jsonb_build_object('status', 'undone');
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'customer', jsonb_build_object('display_name', private.customer_name(v_pass.user_id)),
    'card', private.card_state(v_pass.user_id, v_brand.id),
    'is_staff_here', private.is_brand_staff(v_pass.user_id, v_brand.id),
    'already_recorded', v_visit_cafe is not null,
    'max_drinks', v_brand.max_drinks_per_scan,
    'phone_masked', (select private.mask_phone(u.phone) from public.users u where u.id = v_pass.user_id),
    'member_since', (
      select c.created_at from public.cards c
       where c.user_id = v_pass.user_id and c.brand_id = v_brand.id
    ),
    'xp_drinks_left', private.xp_drinks_left(v_pass.user_id, v_cafe_id),
    'first_visit', not exists (
      select 1 from public.visits v
       where v.user_id = v_pass.user_id and v.cafe_id = v_cafe_id and v.undone_at is null
    ),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id,
               'title', e.title,
               'community_name', m.name,
               'starts_at', e.starts_at,
               'ends_at', e.ends_at,
               'going', exists (
                 select 1 from public.event_rsvps r
                  where r.event_id = e.id and r.user_id = v_pass.user_id and r.status = 'going'),
               'attended', exists (
                 select 1 from public.event_attendance a
                  where a.event_id = e.id and a.user_id = v_pass.user_id),
               'has_room', public.places_left(e) > 0
             ) order by e.starts_at, e.id)
        from public.events e
        join public.communities m on m.id = e.community_id
       where e.cafe_id = v_cafe_id
         and e.status = 'confirmed'
         and now() between private.event_opens_at(e) and e.ends_at
    ), '[]'::jsonb)
  );
end;
$$;

-- Record a visit, and with p_event_id also mark the customer at that event, in one transaction.
--   status 'recorded'         repeat false, visit_id, customer, drinks, punches_added,
--                             rewards_created [{id, expires_at}], card (as staff_scan),
--                             xp_added, xp {drinks, first_visit}; with an event also event and
--                             xp.event (see private.record_visit_core)
--   status 'recorded' again   a repeat of a code window already recorded here returns the first
--                             result unchanged except repeat true, whatever drinks or event the
--                             repeat names; nothing is written
--   status 'invalid_pass'     reason 'format', 'device' or 'code'
--   status 'code_used'        this code window was already recorded at another café
--   status 'undone'           this code window was a visit here that was undone
--   status 'staff_here'       the customer is current staff of a café of this brand
--   status 'too_many_drinks'  more than the brand's max_drinks_per_scan, given as max_drinks
-- With an event only:
--   status 'event_not_here'        no such event at this café
--   status 'event_not_confirmed'   it is requested, declined, lapsed, cancelled or done
--   status 'event_outside_window'  scans count from opens_at to ends_at, both given
--   status 'event_full'            the customer is not Going and no place is left
--   status 'already_attended'      0 drinks, and they are already marked: nothing to record
-- Refusals write nothing. 22023: drinks is missing or below 0, or 0 without an event.
--
-- p_event_id has no default on purpose. The three-argument form below stays for phones in use,
-- and with a default here the API could not tell which of the two a three-argument call means.
create function public.staff_record_visit(p_shift_token text, p_payload text, p_drinks integer, p_event_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_cafe public.cafes;
  v_brand public.brands;
  v_pass record;
  v_existing public.visits;
  v_event public.events;
  v_result jsonb;
begin
  v_shift := private.live_shift(p_shift_token);
  select c.* into v_cafe from public.cafes c where c.id = v_shift.cafe_id;
  select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

  if p_drinks is null or p_drinks < 0 or (p_drinks = 0 and p_event_id is null) then
    raise exception 'drinks must be at least 1' using errcode = '22023',
      hint = 'Only a scan for an event may have 0 drinks.';
  end if;

  select * into v_pass from private.verify_pass(p_payload);
  if v_pass.problem is not null then
    return jsonb_build_object('status', 'invalid_pass', 'reason', v_pass.problem);
  end if;

  -- One visit at a time per customer, so the repeat check, the card and the daily XP caps
  -- all see every earlier visit.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_pass.user_id::text));

  select v.* into v_existing
    from public.visits v
   where v.user_id = v_pass.user_id and v.code_window = v_pass.code_window;
  if found then
    if v_existing.cafe_id <> v_cafe.id then
      return jsonb_build_object('status', 'code_used');
    end if;
    if v_existing.undone_at is not null then
      return jsonb_build_object('status', 'undone');
    end if;
    return (select r.result from private.visit_results r where r.visit_id = v_existing.id)
      || jsonb_build_object('repeat', true);
  end if;

  if private.is_brand_staff(v_pass.user_id, v_brand.id) then
    return jsonb_build_object('status', 'staff_here');
  end if;

  if p_drinks > v_brand.max_drinks_per_scan then
    return jsonb_build_object('status', 'too_many_drinks', 'max_drinks', v_brand.max_drinks_per_scan);
  end if;

  if p_event_id is not null then
    -- Locked, as rsvp_going does, so two people cannot take the last place.
    select e.* into v_event from public.events e
     where e.id = p_event_id and e.cafe_id = v_cafe.id
       for update;
    if not found then
      return jsonb_build_object('status', 'event_not_here');
    end if;
    if v_event.status <> 'confirmed' then
      return jsonb_build_object('status', 'event_not_confirmed');
    end if;
    if now() not between private.event_opens_at(v_event) and v_event.ends_at then
      return jsonb_build_object('status', 'event_outside_window',
        'opens_at', private.event_opens_at(v_event), 'ends_at', v_event.ends_at);
    end if;
    if exists (
      select 1 from public.event_attendance a
       where a.event_id = v_event.id and a.user_id = v_pass.user_id
    ) then
      if p_drinks = 0 then
        return jsonb_build_object('status', 'already_attended');
      end if;
    elsif public.places_left(v_event) = 0 and not exists (
      select 1 from public.event_rsvps r
       where r.event_id = v_event.id and r.user_id = v_pass.user_id and r.status = 'going'
    ) then
      return jsonb_build_object('status', 'event_full');
    end if;
  end if;

  v_result := private.record_visit_core(v_cafe, v_brand, v_shift.cafe_staff_id, v_pass.user_id,
                                        'pass', v_pass.device_id, v_pass.code_window, p_drinks, p_event_id);
  insert into private.visit_results (visit_id, result)
  values ((v_result ->> 'visit_id')::uuid, v_result);
  return v_result;
end;
$$;

-- The call phones in use make: a visit without an event, exactly as before.
create or replace function public.staff_record_visit(p_shift_token text, p_payload text, p_drinks integer)
returns jsonb
language sql
volatile
security definer
set search_path = ''
as $$
  select public.staff_record_visit(p_shift_token, p_payload, p_drinks, null::uuid)
$$;

revoke all on function public.staff_record_visit(text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.staff_record_visit(text, text, integer, uuid) to anon, authenticated, service_role;

-- Undo a visit recorded at this café in the last 10 minutes: its punches, its rewards, its XP and
-- its attendance. The ledgers get reversing rows; the attendance row goes.
--   status 'undone'          visit_id, customer, punches_removed, rewards_voided [ids],
--                            xp_removed, card (after), and event {id, title} if it had marked one
--   status 'not_found'       no such visit
--   status 'other_cafe'      it was recorded at another café
--   status 'already_undone'  undone_at
--   status 'too_late'        it was recorded more than 10 minutes ago
--   status 'not_latest'      the customer has a later visit at a café of this brand
--   status 'reward_used'     a reward it created has been redeemed
-- Refusals write nothing.
create or replace function public.staff_undo_visit(p_shift_token text, p_visit_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '10 minutes';
  v_shift private.staff_shifts;
  v_visit public.visits;
  v_brand_id uuid;
  v_latest uuid;
  v_net_punches integer;
  v_rewards jsonb;
  v_xp_removed integer;
  v_season uuid;
  v_xp integer;
  v_event jsonb;
begin
  v_shift := private.live_shift(p_shift_token);

  select v.* into v_visit from public.visits v where v.id = p_visit_id;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  -- The same per-customer lock as visits and redeem; then read the visit again under it.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_visit.user_id::text));
  select v.* into v_visit from public.visits v where v.id = p_visit_id for update;

  if v_visit.cafe_id <> v_shift.cafe_id then
    return jsonb_build_object('status', 'other_cafe');
  end if;
  if v_visit.undone_at is not null then
    return jsonb_build_object('status', 'already_undone', 'undone_at', v_visit.undone_at);
  end if;
  if v_visit.created_at < now() - c_undo_within then
    return jsonb_build_object('status', 'too_late');
  end if;

  -- The brand, and the customer's latest live visit at any of its cafés, in the order recorded.
  -- Visits with 0 drinks count too: they can hold the first-visit bonus.
  select c.brand_id into v_brand_id from public.cafes c where c.id = v_visit.cafe_id;
  select v.id into v_latest
    from private.visit_results s
    join public.visits v on v.id = s.visit_id
    join public.cafes c on c.id = v.cafe_id
   where v.user_id = v_visit.user_id and c.brand_id = v_brand_id
     and v.undone_at is null
   order by s.seq desc
   limit 1;
  if v_latest is distinct from v_visit.id then
    return jsonb_build_object('status', 'not_latest');
  end if;

  if exists (
    select 1 from public.rewards r where r.visit_id = v_visit.id and r.redeemed_at is not null
  ) then
    return jsonb_build_object('status', 'reward_used');
  end if;

  -- Punches: reverse each of its rows, then put the card back.
  select coalesce(sum(p.delta), 0) into v_net_punches
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason <> 'undo';
  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, reverses)
  select p.user_id, p.brand_id, p.cafe_id, -p.delta, 'undo', p.visit_id, p.reward_id, v_shift.cafe_staff_id, p.id
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason <> 'undo'
   order by p.id;
  if v_visit.drinks > 0 then
    update public.cards c
       set punches = c.punches - v_net_punches, updated_at = now()
     where c.user_id = v_visit.user_id and c.brand_id = v_brand_id;
  end if;

  -- Rewards it created.
  with voided as (
    update public.rewards r set voided_at = now() where r.visit_id = v_visit.id returning r.id
  )
  select coalesce(jsonb_agg(voided.id order by voided.id), '[]'::jsonb) into v_rewards from voided;

  -- XP: reverse each of its rows, then each season total it touched. A total back at 0 goes,
  -- as if never reached; otherwise reached_at returns to the last XP that still stands.
  select coalesce(sum(x.delta), 0) into v_xp_removed
    from public.xp_ledger x
   where x.visit_id = v_visit.id and x.source <> 'undo';
  insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
  select x.user_id, x.season_id, x.city, -x.delta, 'undo', x.id::text, x.cafe_id, x.visit_id
    from public.xp_ledger x
   where x.visit_id = v_visit.id and x.source <> 'undo'
   order by x.id;

  for v_season in
    select distinct x.season_id from public.xp_ledger x where x.visit_id = v_visit.id
  loop
    select coalesce(sum(x.delta), 0) into v_xp
      from public.xp_ledger x
     where x.user_id = v_visit.user_id and x.season_id = v_season;
    if v_xp = 0 then
      delete from public.season_totals t where t.user_id = v_visit.user_id and t.season_id = v_season;
    else
      update public.season_totals t
         set xp = v_xp,
             reached_at = (
               select max(x.created_at)
                 from public.xp_ledger x
                where x.user_id = v_visit.user_id and x.season_id = v_season
                  and x.source <> 'undo'
                  and not exists (
                    select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text
                  )
             )
       where t.user_id = v_visit.user_id and t.season_id = v_season;
    end if;
  end loop;

  -- Attendance.
  with gone as (
    delete from public.event_attendance a where a.visit_id = v_visit.id returning a.event_id
  )
  select jsonb_build_object('event', jsonb_build_object('id', e.id, 'title', e.title)) into v_event
    from gone join public.events e on e.id = gone.event_id;

  update public.visits v
     set undone_at = now(), undone_staff_id = v_shift.cafe_staff_id
   where v.id = v_visit.id;

  return jsonb_build_object(
    'status', 'undone',
    'visit_id', v_visit.id,
    'customer', jsonb_build_object('display_name', private.customer_name(v_visit.user_id)),
    'punches_removed', v_visit.drinks,
    'rewards_voided', v_rewards,
    'xp_removed', v_xp_removed,
    'card', private.card_state(v_visit.user_id, v_brand_id)
  ) || coalesce(v_event, '{}'::jsonb);
end;
$$;
