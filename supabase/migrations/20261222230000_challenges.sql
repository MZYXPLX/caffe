-- C5: challenges. A challenge belongs to one season (one city, one month), is a kind plus params,
-- and pays its XP once per person. Progress is worked out on the server in the same transaction as
-- the visit, from the person's live visits, so an undone visit gives nothing.
--
-- What changes for the counter phone:
--   staff_record_visit  when a visit completes challenges, the result gains challenges and
--                       xp.challenges, and xp_added includes them. Otherwise it is as before.
--   staff_undo_visit    also takes back progress, and the XP of a challenge no longer complete
--
-- Kinds, the ones the app has, each with the params it takes:
--   neighbourhoods  {goal}                  cafés in so many different neighbourhoods
--   new_cafes       {goal}                  so many cafés this person had never visited
--   early           {goal, before_minutes}  check-ins before a time of day, on so many different
--                                           days; minutes after midnight, Asia/Karachi
-- A visit makes at most one step of each, and a second visit to the same neighbourhood, café or
-- morning makes none, so the daily XP caps are never what limits a challenge. A visit with 0
-- drinks, scanned at an event, counts like any other.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create or replace function private.challenge_params_ok(p_kind text, p_params jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(case
    when jsonb_typeof(p_params) is distinct from 'object' then false
    when p_kind not in ('neighbourhoods', 'new_cafes', 'early') then false
    when jsonb_typeof(p_params -> 'goal') is distinct from 'number'
      or (p_params ->> 'goal') !~ '^[0-9]{1,2}$' then false
    when (p_params ->> 'goal')::integer not between 1 and 31 then false
    when p_kind <> 'early' then p_params - 'goal' = '{}'::jsonb
    when jsonb_typeof(p_params -> 'before_minutes') is distinct from 'number'
      or (p_params ->> 'before_minutes') !~ '^[0-9]{1,4}$' then false
    when (p_params ->> 'before_minutes')::integer not between 1 and 1440 then false
    else p_params - 'goal' - 'before_minutes' = '{}'::jsonb
  end, false)
$$;

revoke all on function private.challenge_params_ok(text, jsonb) from public, anon, authenticated;
-- The check constraint runs it as whoever inserts.
grant execute on function private.challenge_params_ok(text, jsonb) to service_role;

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  -- The season has the city.
  season_id uuid not null references public.seasons (id),
  kind text not null,
  params jsonb not null,
  goal integer not null generated always as ((params ->> 'goal')::integer) stored,
  -- "Visit cafés in 5 neighbourhoods this month", and for 11.4's heading without "this month".
  title text not null check (char_length(btrim(title)) between 1 and 80),
  short_title text not null check (char_length(btrim(short_title)) between 1 and 80),
  xp integer not null check (xp between 1 and 1000),
  -- Visits from starts_at until just before ends_at count.
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint challenges_kind_params check (private.challenge_params_ok(kind, params)),
  constraint challenges_dates check (ends_at > starts_at)
);

create index challenges_season_id_idx on public.challenges (season_id);

comment on table public.challenges is 'Written by the Commotion team through create_challenge and set_challenge_active.';

-- A row appears with the first step and goes if an undo takes the last step back.
create table public.challenge_progress (
  user_id uuid not null references public.users (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id),
  done integer not null check (done > 0),
  completed_at timestamptz,
  xp_paid integer not null default 0 check (xp_paid >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, challenge_id),
  constraint challenge_progress_paid_when_complete check ((completed_at is null) = (xp_paid = 0))
);

create index challenge_progress_challenge_id_idx on public.challenge_progress (challenge_id);

comment on table public.challenge_progress is 'Written only by private.update_challenges, with a visit or its undo.';

alter table public.challenges enable row level security;
alter table public.challenge_progress enable row level security;

revoke all on table public.challenges, public.challenge_progress from anon, authenticated;
grant all on table public.challenges, public.challenge_progress to service_role;
grant select on table public.challenges, public.challenge_progress to authenticated;

create policy "challenges: anyone signed in reads"
  on public.challenges for select to authenticated
  using (true);

create policy "challenge_progress: read own"
  on public.challenge_progress for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- xp_ledger: a new source.
--   challenge  source_id = challenge id : user id : n    the challenge's XP
-- n is how many times this award has been undone, as for events, so a second award that still
-- stands always hits the unique key.
-- ---------------------------------------------------------------------------
alter table public.xp_ledger
  drop constraint xp_ledger_source_check,
  add constraint xp_ledger_source_check
    check (source in ('visit', 'first_visit', 'event', 'challenge', 'undo'));

-- ---------------------------------------------------------------------------
-- Counting
-- ---------------------------------------------------------------------------

-- The steps a person has made toward a challenge, in order, up to its goal: for each new
-- neighbourhood, café or day, the live visit that made it. key is that neighbourhood, café id or
-- day. The visit being recorded has no result row yet, so it sorts last.
create or replace function private.challenge_steps(p_challenge public.challenges, p_user_id uuid)
returns table (n integer, key text, visit_id uuid, cafe_id uuid, at timestamptz)
language sql
stable
set search_path = ''
as $$
  with counted as (
    select v.id, v.cafe_id as cafe, v.created_at, r.seq,
           case p_challenge.kind
             when 'neighbourhoods' then c.area
             when 'new_cafes' then case when not exists (
               select 1 from public.visits o
                where o.user_id = v.user_id and o.cafe_id = v.cafe_id
                  and o.undone_at is null and o.created_at < p_challenge.starts_at
             ) then v.cafe_id::text end
             when 'early' then case
               when extract(hour from l.local_at) * 60 + extract(minute from l.local_at)
                    < (p_challenge.params ->> 'before_minutes')::integer
               then to_char(l.local_at, 'YYYY-MM-DD') end
           end as step
      from public.visits v
      join public.cafes c on c.id = v.cafe_id
      join public.seasons s on s.id = p_challenge.season_id and s.city = c.city
      left join private.visit_results r on r.visit_id = v.id
      cross join lateral (select v.created_at at time zone 'Asia/Karachi' as local_at) l
     where v.user_id = p_user_id
       and v.undone_at is null
       and v.created_at >= p_challenge.starts_at and v.created_at < p_challenge.ends_at
  ),
  firsts as (
    select distinct on (t.step) t.*
      from counted t
     where t.step is not null
     order by t.step, t.created_at, t.seq nulls last, t.id
  )
  select (row_number() over (order by f.created_at, f.seq nulls last, f.id))::integer,
         f.step, f.id, f.cafe, f.created_at
    from firsts f
   order by 1
   limit p_challenge.goal
$$;

-- The live cafés where a visit now would make a new step: in a neighbourhood not done yet, never
-- visited, or open before the time on some day of the week. None once the goal is reached or the
-- challenge is not running, and never a café of a brand this person works for.
create or replace function private.challenge_cafes_left(p_challenge public.challenges, p_user_id uuid)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  with steps as materialized (
    select t.key from private.challenge_steps(p_challenge, p_user_id) t
  )
  select c.id
    from public.cafes c
    join public.seasons s on s.id = p_challenge.season_id and s.city = c.city
   where c.status = 'live'
     and p_challenge.active
     and now() >= p_challenge.starts_at and now() < p_challenge.ends_at
     and (select count(*) from steps) < p_challenge.goal
     and not private.is_brand_staff(p_user_id, c.brand_id)
     and case p_challenge.kind
       when 'neighbourhoods' then not exists (select 1 from steps t where t.key = c.area)
       when 'new_cafes' then not exists (
         select 1 from public.visits v
          where v.user_id = p_user_id and v.cafe_id = c.id and v.undone_at is null)
       when 'early' then exists (
         select 1
           from jsonb_each(c.hours) d
           cross join lateral jsonb_array_elements(
             case when jsonb_typeof(d.value) = 'array' then d.value else '[]'::jsonb end) h
          where case when h ->> 0 ~ '^[0-9]{2}:[0-9]{2}'
                  then substr(h ->> 0, 1, 2)::integer * 60 + substr(h ->> 0, 4, 2)::integer
                       < (p_challenge.params ->> 'before_minutes')::integer
                  else false end)
     end
$$;

-- Brings a person's progress up to date after a visit in a city at a moment, or after its undo,
-- and pays or takes back XP to match. The caller holds the person's visit lock and then updates
-- season_totals by the xp returned: [{id, title, xp}], one per challenge paid (xp above 0) or
-- taken back (xp below 0).
--
-- After a visit, a completed challenge is left alone. After an undo every challenge the person
-- has progress in is counted again: undoing any visit it stood on can take it back, and if later
-- visits still reach the goal without the undone one it is paid again, on the visit that does.
-- The caller has already reversed the undone visit's own XP rows.
create or replace function private.update_challenges(
  p_user_id uuid,
  p_city text,
  p_at timestamptz,
  p_undo boolean default false
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_progress public.challenge_progress;
  v_done integer;
  v_last record;
  v_paid record;
  v_xp integer;
  v_completed_at timestamptz;
  v_changes jsonb := '[]'::jsonb;
begin
  for v_challenge in
    select c.*
      from public.challenges c
      join public.seasons s on s.id = c.season_id
     where s.city = p_city and p_at >= s.starts_at and p_at < s.ends_at
       and p_at >= c.starts_at and p_at < c.ends_at
       and (c.active or (p_undo and exists (
             select 1 from public.challenge_progress p where p.challenge_id = c.id and p.user_id = p_user_id)))
     order by c.created_at, c.id
  loop
    select p.* into v_progress
      from public.challenge_progress p
     where p.user_id = p_user_id and p.challenge_id = v_challenge.id;
    continue when not p_undo and v_progress.completed_at is not null;

    select count(*)::integer into v_done
      from private.challenge_steps(v_challenge, p_user_id);
    select t.visit_id, t.cafe_id, t.at into v_last
      from private.challenge_steps(v_challenge, p_user_id) t
     where t.n = v_challenge.goal;

    -- The award that still stands, if any.
    select x.id, x.delta, x.cafe_id, x.visit_id into v_paid
      from public.xp_ledger x
     where x.user_id = p_user_id and x.season_id = v_challenge.season_id and x.source = 'challenge'
       and x.source_id like v_challenge.id || ':%'
       and not exists (
         select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text);

    v_xp := 0;
    v_completed_at := null;
    if v_done >= v_challenge.goal and v_paid.id is null then
      insert into public.xp_ledger
        (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      select p_user_id, v_challenge.season_id, p_city, v_challenge.xp, 'challenge',
             concat_ws(':', v_challenge.id, p_user_id, count(*)), v_last.cafe_id, v_last.visit_id, v_last.at
        from public.xp_ledger x
        join public.xp_ledger u on u.source = 'undo' and u.source_id = x.id::text
       where x.user_id = p_user_id and x.source = 'challenge'
         and x.source_id like v_challenge.id || ':%';
      v_xp := v_challenge.xp;
      v_completed_at := v_last.at;
      v_changes := v_changes || jsonb_build_array(jsonb_build_object(
        'id', v_challenge.id, 'title', v_challenge.title, 'xp', v_challenge.xp));
    elsif v_done >= v_challenge.goal then
      v_xp := v_paid.delta;
      v_completed_at := coalesce(v_progress.completed_at, v_last.at);
    elsif v_paid.id is not null then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
      values (p_user_id, v_challenge.season_id, p_city, -v_paid.delta, 'undo', v_paid.id::text,
              v_paid.cafe_id, v_paid.visit_id);
      v_changes := v_changes || jsonb_build_array(jsonb_build_object(
        'id', v_challenge.id, 'title', v_challenge.title, 'xp', -v_paid.delta));
    end if;

    if v_done = 0 then
      delete from public.challenge_progress p
       where p.user_id = p_user_id and p.challenge_id = v_challenge.id;
    else
      insert into public.challenge_progress (user_id, challenge_id, done, completed_at, xp_paid)
      values (p_user_id, v_challenge.id, v_done, v_completed_at, v_xp)
      on conflict (user_id, challenge_id) do update
        set done = excluded.done, completed_at = excluded.completed_at,
            xp_paid = excluded.xp_paid, updated_at = now()
        where (public.challenge_progress.done, public.challenge_progress.completed_at, public.challenge_progress.xp_paid)
              is distinct from (excluded.done, excluded.completed_at, excluded.xp_paid);
    end if;
  end loop;
  return v_changes;
end;
$$;

revoke all on function private.challenge_steps(public.challenges, uuid) from public, anon, authenticated;
revoke all on function private.challenge_cafes_left(public.challenges, uuid) from public, anon, authenticated;
revoke all on function private.update_challenges(uuid, text, timestamptz, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The visit and its undo, as in 20261222180000 with one call each to update_challenges.
-- ---------------------------------------------------------------------------

-- When the visit completes challenges the result also has
--   challenges     [{id, title, xp}]
--   xp.challenges  their XP, included in xp_added
create or replace function private.record_visit_core(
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
  v_xp_challenges integer := 0;
  v_challenges jsonb;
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

  -- Challenges this visit moves, and the XP of any it completes.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, now());
  if v_challenges <> '[]'::jsonb then
    select sum((c ->> 'xp')::integer) into v_xp_challenges from jsonb_array_elements(v_challenges) c;
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
  end if;

  v_xp_total := v_xp_drinks * c_xp_per_drink + v_xp_first + v_xp_event + v_xp_challenges;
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
  if v_challenges <> '[]'::jsonb then
    v_result := jsonb_set(v_result, '{xp,challenges}', to_jsonb(v_xp_challenges))
      || jsonb_build_object('challenges', v_challenges);
  end if;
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

-- Undo a visit recorded at this café in the last 10 minutes: its punches, its rewards, its XP, its
-- attendance and its steps in challenges. The ledgers get reversing rows; the attendance row goes.
-- xp_removed includes the XP of a challenge that is no longer complete.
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
  v_challenges jsonb;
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

  -- From here the visit no longer counts.
  update public.visits v
     set undone_at = now(), undone_staff_id = v_shift.cafe_staff_id
   where v.id = v_visit.id;

  -- XP: reverse each of its rows, bring its challenges up to date, then each season total it
  -- touched. A challenge row on this visit may already be reversed, by the undo of another visit
  -- the challenge stood on. A total back at 0 goes, as if never reached; otherwise reached_at
  -- returns to the last XP that still stands.
  with reversed as (
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    select x.user_id, x.season_id, x.city, -x.delta, 'undo', x.id::text, x.cafe_id, x.visit_id
      from public.xp_ledger x
     where x.visit_id = v_visit.id and x.source <> 'undo'
       and not exists (
         select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text
       )
     order by x.id
    returning delta
  )
  select coalesce(-sum(reversed.delta), 0) into v_xp_removed from reversed;

  v_challenges := private.update_challenges(
    v_visit.user_id, (select c.city from public.cafes c where c.id = v_visit.cafe_id), v_visit.created_at, true);
  select v_xp_removed - coalesce(sum((c ->> 'xp')::integer), 0) into v_xp_removed
    from jsonb_array_elements(v_challenges) c;

  for v_season in
    select x.season_id from public.xp_ledger x where x.visit_id = v_visit.id
    union
    select h.season_id from jsonb_array_elements(v_challenges) c
      join public.challenges h on h.id = (c ->> 'id')::uuid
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

-- ---------------------------------------------------------------------------
-- The Commotion team
-- ---------------------------------------------------------------------------

-- Creates a challenge and returns its id. Admins and the service role only.
-- With no start it starts now, with no end it ends with the season. A start in a later month puts
-- it in that month's season. It cannot start in the past: progress is counted when a visit is
-- recorded, so earlier visits would not show until the person's next one.
--   42501  not on the team
--   22023  a kind, params, text, XP, city or date that is not allowed
create function public.create_challenge(
  p_city text,
  p_kind text,
  p_params jsonb,
  p_title text,
  p_short_title text,
  p_xp integer,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_starts timestamptz := coalesce(p_starts_at, now());
  v_season_id uuid;
  v_season public.seasons;
  v_id uuid;
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'only the Commotion team can create challenges' using errcode = '42501';
  end if;
  if not private.challenge_params_ok(p_kind, p_params) then
    raise exception 'this kind of challenge does not take these params' using errcode = '22023',
      hint = 'neighbourhoods and new_cafes take goal (1 to 31); early also takes before_minutes (1 to 1440).';
  end if;
  if coalesce(char_length(btrim(p_title)), 0) not between 1 and 80
     or coalesce(char_length(btrim(p_short_title)), 0) not between 1 and 80 then
    raise exception 'the title and the short title need 1 to 80 characters' using errcode = '22023';
  end if;
  if p_xp is null or p_xp not between 1 and 1000 then
    raise exception 'xp must be 1 to 1000' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cafes c where c.city = p_city and c.status = 'live') then
    raise exception 'no live café in that city' using errcode = '22023';
  end if;
  if v_starts < now() then
    raise exception 'a challenge cannot start in the past' using errcode = '22023';
  end if;

  -- Two statements: one that also created the season would not see it.
  v_season_id := private.season_for(p_city, v_starts);
  select s.* into v_season from public.seasons s where s.id = v_season_id;
  if coalesce(p_ends_at, v_season.ends_at) <= v_starts or p_ends_at > v_season.ends_at then
    raise exception 'a challenge ends after it starts and within its season' using errcode = '22023';
  end if;

  insert into public.challenges (season_id, kind, params, title, short_title, xp, starts_at, ends_at)
  values (v_season.id, p_kind, p_params, btrim(p_title), btrim(p_short_title), p_xp, v_starts,
          coalesce(p_ends_at, v_season.ends_at))
  returning id into v_id;
  return v_id;
end;
$$;

-- Takes a challenge off, or puts it back. While it is off nobody moves in it and only people who
-- completed it still see it; their XP stays. P0002: no such challenge.
create function public.set_challenge_active(p_challenge_id uuid, p_active boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'only the Commotion team can change challenges' using errcode = '42501';
  end if;
  if p_active is null then
    raise exception 'active must be true or false' using errcode = '22023';
  end if;
  update public.challenges c set active = p_active where c.id = p_challenge_id;
  if not found then
    raise exception 'no such challenge' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.create_challenge(text, text, jsonb, text, text, integer, timestamptz, timestamptz)
  from public, anon;
grant execute on function public.create_challenge(text, text, jsonb, text, text, integer, timestamptz, timestamptz)
  to authenticated, service_role;
revoke all on function public.set_challenge_active(uuid, boolean) from public, anon;
grant execute on function public.set_challenge_active(uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Reads for the signed-in person. 42501 when nobody is signed in.
-- ---------------------------------------------------------------------------

-- One challenge with one person's progress, as 11.3 lists it.
create or replace function private.challenge_card(p_challenge public.challenges, p_user_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_challenge.id,
    'kind', p_challenge.kind,
    'title', p_challenge.title,
    'short_title', p_challenge.short_title,
    'xp', p_challenge.xp,
    'done', coalesce(p.done, 0),
    'goal', p_challenge.goal,
    'unit', case p_challenge.kind when 'neighbourhoods' then 'neighbourhoods'
                                  when 'new_cafes' then 'cafés' else 'mornings' end,
    'unit_one', case p_challenge.kind when 'neighbourhoods' then 'neighbourhood'
                                      when 'new_cafes' then 'café' else 'morning' end,
    'completed_at', p.completed_at,
    'xp_paid', coalesce(p.xp_paid, 0),
    'starts_at', p_challenge.starts_at,
    'ends_at', p_challenge.ends_at)
  from (select 1) one
  left join public.challenge_progress p
    on p.challenge_id = p_challenge.id and p.user_id = p_user_id
$$;

revoke all on function private.challenge_card(public.challenges, uuid) from public, anon, authenticated;

-- 11.3: the running season's challenges in a city.
--   {season "2026-12", city, starts_at, ends_at, xp_earned, challenges [...]}
-- Under way first, the furthest along first; finished ones at the end, the latest first. Left
-- out: challenges not started, and those over or taken off that this person did not complete.
-- ends_at is the first moment after the end.
create function public.my_challenges(p_city text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_month timestamp := date_trunc('month', now() at time zone 'Asia/Karachi');
  v_starts timestamptz := v_month at time zone 'Asia/Karachi';
begin
  if v_user is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'season', to_char(v_month, 'YYYY-MM'),
      'city', p_city,
      'starts_at', v_starts,
      'ends_at', (v_month + interval '1 month') at time zone 'Asia/Karachi',
      'xp_earned', coalesce(sum(p.xp_paid), 0),
      'challenges', coalesce(jsonb_agg(private.challenge_card(c, v_user) order by
        p.completed_at is not null, p.completed_at desc,
        coalesce(p.done, 0)::numeric / c.goal desc, c.created_at, c.id), '[]'::jsonb))
      from public.challenges c
      join public.seasons s on s.id = c.season_id and s.city = p_city and s.starts_at = v_starts
      left join public.challenge_progress p on p.challenge_id = c.id and p.user_id = v_user
     where p.completed_at is not null
        or (c.active and now() >= c.starts_at and now() < c.ends_at)
  );
end;
$$;

-- 11.4: one challenge, or null when there is none or it was taken off before this person
-- completed it. As in my_challenges, and
--   steps  [{n, key, cafe_id, cafe_name, area, at}]: each step made, in order, and where. key is
--          the neighbourhood, the café id or the day ("2026-12-24").
--   cafes  [{cafe_id, name, area, done, counts}]: done where this person made a step, counts
--          where a visit still makes one (both, for another morning at the same café). The done
--          ones first, then by name.
create function public.challenge_detail(p_challenge_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_challenge public.challenges;
begin
  if v_user is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select c.* into v_challenge
    from public.challenges c
   where c.id = p_challenge_id
     and ((c.active and now() >= c.starts_at) or exists (
       select 1 from public.challenge_progress p
        where p.challenge_id = c.id and p.user_id = v_user and p.completed_at is not null));
  if not found then
    return null;
  end if;

  return private.challenge_card(v_challenge, v_user) || (
    with steps as materialized (
      select t.* from private.challenge_steps(v_challenge, v_user) t
    ),
    places as (
      select coalesce(t.cafe_id, l.id) as cafe_id, t.cafe_id is not null as done, l.id is not null as counts
        from (select distinct s.cafe_id from steps s) t
        full join private.challenge_cafes_left(v_challenge, v_user) l(id) on l.id = t.cafe_id
    )
    select jsonb_build_object(
      'steps', coalesce((
        select jsonb_agg(jsonb_build_object('n', t.n, 'key', t.key, 'cafe_id', c.id,
                 'cafe_name', c.name, 'area', c.area, 'at', t.at) order by t.n)
          from steps t join public.cafes c on c.id = t.cafe_id), '[]'::jsonb),
      'cafes', coalesce((
        select jsonb_agg(jsonb_build_object('cafe_id', c.id, 'name', c.name, 'area', c.area,
                 'done', p.done, 'counts', p.counts) order by p.done desc, c.name, c.id)
          from places p join public.cafes c on c.id = p.cafe_id), '[]'::jsonb))
  );
end;
$$;

-- The map's cyan: every café where a visit now moves one of this person's running, unfinished
-- challenges, one row per café and challenge, in 11.3's order. steps_left is how many steps the
-- challenge still needs.
create function public.my_challenge_cafes(p_city text)
returns table (cafe_id uuid, challenge_id uuid, short_title text, steps_left integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return query
    select l.id, c.id, c.short_title, c.goal - coalesce(p.done, 0)
      from public.challenges c
      join public.seasons s on s.id = c.season_id and s.city = p_city
                           and now() >= s.starts_at and now() < s.ends_at
      left join public.challenge_progress p on p.challenge_id = c.id and p.user_id = v_user
      cross join lateral private.challenge_cafes_left(c, v_user) l(id)
     where p.completed_at is null
     order by coalesce(p.done, 0)::numeric / c.goal desc, c.created_at, c.id, l.id;
end;
$$;

revoke all on function public.my_challenges(text) from public, anon;
revoke all on function public.challenge_detail(uuid) from public, anon;
revoke all on function public.my_challenge_cafes(text) from public, anon;
grant execute on function public.my_challenges(text) to authenticated, service_role;
grant execute on function public.challenge_detail(uuid) to authenticated, service_role;
grant execute on function public.my_challenge_cafes(text) to authenticated, service_role;
