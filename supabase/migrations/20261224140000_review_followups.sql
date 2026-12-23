-- What a second reading of the server left open: one phone per person, shifts that end with a PIN or
-- a staff row, quieter notices, a faster map and a daily job in small steps.
--
-- Replaced, each from its newest definition: register_device, set_staff_pin,
-- community_announcements, private.tell_rsvp, explore_cafes and private.daily_job. The answers keep
-- their shape. New for the app: register_device_on_sign_in.

-- One phone per person -----------------------------------------------------------------------
-- A phone that registers becomes the person's only one: the codes of the earlier ones are refused at
-- the counter from then on, and pushes stop going to them. As revoke_device does for one phone.
create or replace function public.register_device(p_platform public.device_platform)
returns table (device_id uuid, totp_secret text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  new_device uuid;
  secret bytea := extensions.gen_random_bytes(20);
begin
  if caller is null then
    raise exception 'Sign in to register a device' using errcode = '42501';
  end if;

  -- One at a time per person, so that two phones registering at once do not both stay.
  perform 1 from public.users u where u.id = caller for no key update;
  delete from private.device_secrets s
   using public.devices d
   where d.id = s.device_id and d.user_id = caller;
  update public.devices d
     set revoked_at = now(), push_token = null
   where d.user_id = caller and d.revoked_at is null;

  insert into public.devices (user_id, platform)
  values (caller, p_platform)
  returning id into new_device;

  insert into private.device_secrets (device_id, totp_secret)
  values (new_device, secret);

  return query select new_device, private.base32_encode(secret);
end;
$$;

comment on function public.register_device(public.device_platform) is
  'Makes this the signed-in user''s one phone and returns its check-in secret (base32) once.';

-- What the app calls right after signing in. An owner also signs in on the café's counter phone, to
-- set it up or turn it off, and that must not stop the code on their own phone. So for an owner this
-- does nothing and returns no row: their phone registers when they first open a code on it.
create or replace function public.register_device_on_sign_in(p_platform public.device_platform)
returns table (device_id uuid, totp_secret text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to register a device' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.cafe_staff s
     where s.user_id = auth.uid() and s.role = 'owner' and s.removed_at is null
  ) then
    return;
  end if;
  return query select r.device_id, r.totp_secret from public.register_device(p_platform) r;
end;
$$;

revoke all on function public.register_device_on_sign_in(public.device_platform) from public, anon, authenticated;
grant execute on function public.register_device_on_sign_in(public.device_platform) to authenticated, service_role;

-- A new PIN or a removal ends the shift ----------------------------------------------------------
create index if not exists staff_shifts_open_person_idx on private.staff_shifts (cafe_staff_id)
  where ended_at is null;

create or replace function private.end_staff_shifts(p_cafe_staff_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update private.staff_shifts sh
     set ended_at = greatest(sh.started_at, least(now(), sh.expires_at))
   where sh.cafe_staff_id = p_cafe_staff_id and sh.ended_at is null
$$;

revoke all on function private.end_staff_shifts(uuid) from public, anon, authenticated;

create or replace function public.set_staff_pin(p_cafe_staff_id uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'only the Caffe team can set staff PINs' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'a PIN is exactly 4 digits' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cafe_staff s where s.id = p_cafe_staff_id) then
    raise exception 'no such staff member' using errcode = 'P0002';
  end if;

  -- counter_unlock holds this row while it checks a PIN, so no shift opens with the old one meanwhile.
  insert into private.staff_pin_failures (cafe_staff_id) values (p_cafe_staff_id)
  on conflict (cafe_staff_id) do nothing;
  perform 1 from private.staff_pin_failures f where f.cafe_staff_id = p_cafe_staff_id for update;

  insert into private.staff_pins (cafe_staff_id, pin_hash, updated_at)
  values (p_cafe_staff_id, extensions.crypt(p_pin, extensions.gen_salt('bf')), now())
  on conflict (cafe_staff_id)
    do update set pin_hash = excluded.pin_hash, updated_at = excluded.updated_at;
  perform private.end_staff_shifts(p_cafe_staff_id);
end;
$$;

-- A removed person's shift was already refused. It ends now, so it does not come back with them.
create or replace function private.cafe_staff_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.end_staff_shifts(new.id);
  return null;
end;
$$;

revoke all on function private.cafe_staff_removed() from public, anon, authenticated;

drop trigger if exists cafe_staff_removed on public.cafe_staff;
create trigger cafe_staff_removed
  after update of removed_at on public.cafe_staff
  for each row when (new.removed_at is not null and old.removed_at is null)
  execute function private.cafe_staff_removed();

-- An announcement by somebody who no longer runs the community names nobody -------------------------
create or replace function public.community_announcements(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to read a community''s page');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id,
             'author', case when r.user_id is null then 'An organiser'
                         else coalesce(r.display_name, private.customer_name(a.author_id)) end,
             'role', coalesce(r.role, 'organiser'),
             'at', a.created_at,
             'text', a.text,
             'event_id', a.event_id
           ) order by a.created_at desc, a.id)
      from (select x.* from public.announcements x
             where x.community_id = p_community_id and x.deleted_at is null
             order by x.created_at desc, x.id limit 30) a
      left join public.community_roles r on r.community_id = a.community_id and r.user_id = a.author_id
  ), '[]'::jsonb);
end;
$$;

-- Asking to join again ---------------------------------------------------------------------------
create or replace function private.tell_rsvp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was text;
  v_event public.events;
  v_target jsonb := jsonb_build_object('screen', 'event', 'eventId', new.event_id);
  v_now constant text := private.epoch(now());
begin
  if tg_op = 'UPDATE' then
    v_was := old.status::text;
  end if;
  if v_was is not distinct from new.status::text then
    return null;
  end if;
  select e.* into v_event from public.events e where e.id = new.event_id;
  if v_event.status <> 'confirmed' or v_event.starts_at <= now() then
    return null;
  end if;

  if new.status = 'pending' then
    perform private.tell(r.user_id, 'organiser', 'Someone wants to join ' || v_event.title,
      'They are waiting for your answer.',
      jsonb_build_object('screen', 'joinRequests', 'communityId', v_event.community_id, 'eventId', v_event.id),
      -- One a day for each person and event, however often they ask again. Who asked is not named.
      'asked:' || v_event.id || ':' || md5(v_event.id::text || new.user_id::text)
        || ':' || private.lahore_date(now()))
      from public.community_roles r
     where r.community_id = v_event.community_id and r.user_id <> new.user_id;
  elsif v_was = 'waitlist' and new.status = 'going' then
    -- Put on the waitlist and moved up in one go: only the place is news.
    delete from public.notifications n
     where n.user_id = new.user_id and n.source_key = 'queued:' || v_event.id || ':' || v_now;
    perform private.tell(new.user_id, 'event', 'You have a place at ' || v_event.title,
      'A place opened. You are going.', v_target,
      'place:' || v_event.id || ':' || private.epoch(new.updated_at));
  elsif v_was = 'pending' and new.status = 'going' then
    perform private.tell(new.user_id, 'event', 'You are going to ' || v_event.title,
      private.when_text(v_event.starts_at) || ' at ' || c.name || '.', v_target,
      'answer:' || v_event.id || ':' || private.epoch(new.updated_at))
      from public.cafes c where c.id = v_event.cafe_id;
  elsif v_was = 'pending' and new.status = 'waitlist' then
    perform private.tell(new.user_id, 'event', v_event.title || ' is full', 'You are on the waitlist.',
      v_target, 'queued:' || v_event.id || ':' || v_now);
  elsif v_was = 'pending' and new.status = 'declined' then
    perform private.tell(new.user_id, 'event', v_event.title || ' could not take you',
      'The organisers could not give you a place.', v_target,
      'answer:' || v_event.id || ':' || private.epoch(new.updated_at));
  end if;
  return null;
end;
$$;

-- The map without a count of every visit of the month -----------------------------------------------
create index if not exists rewards_user_id_idx on public.rewards (user_id);

-- Check-ins that stand, per café and month in Lahore. A café and month can have several rows, and the
-- count is their sum. A scan adds to a row nobody else is writing and makes a new one when there is
-- none, so two scans at one busy café never wait for each other: there are as many rows as scans
-- once ran at the same moment.
create table if not exists private.cafe_month_check_ins (
  id bigint generated always as identity primary key,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  -- Of this row alone, below 0 when undos landed here and their scans on another.
  check_ins integer not null
) with (fillfactor = 70);

create index if not exists cafe_month_check_ins_idx on private.cafe_month_check_ins (cafe_id, month);

alter table private.cafe_month_check_ins enable row level security;
revoke all on table private.cafe_month_check_ins from public, anon, authenticated;

create or replace function private.add_month_check_in(p_cafe_id uuid, p_at timestamptz, p_count integer)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_month constant date := date_trunc('month', p_at at time zone 'Asia/Karachi')::date;
  v_id bigint;
begin
  select k.id into v_id
    from private.cafe_month_check_ins k
   where k.cafe_id = p_cafe_id and k.month = v_month
   limit 1
     for no key update skip locked;
  if found then
    update private.cafe_month_check_ins k set check_ins = k.check_ins + p_count where k.id = v_id;
  else
    insert into private.cafe_month_check_ins (cafe_id, month, check_ins) values (p_cafe_id, v_month, p_count);
  end if;
end;
$$;

-- In the transaction of the scan, the undo or whatever else changes a visit, so the count is never
-- ahead of the visits or behind them.
create or replace function private.count_month_check_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' and old.undone_at is null then
    perform private.add_month_check_in(old.cafe_id, old.created_at, -1);
  end if;
  if tg_op <> 'DELETE' and new.undone_at is null then
    perform private.add_month_check_in(new.cafe_id, new.created_at, 1);
  end if;
  return null;
end;
$$;

revoke all on function private.add_month_check_in(uuid, timestamptz, integer) from public, anon, authenticated;
revoke all on function private.count_month_check_in() from public, anon, authenticated;

-- The visits so far. No visit is written between the trigger and the count.
do $$
begin
  lock table public.visits in share row exclusive mode;
  drop trigger if exists visits_count_month on public.visits;
  create trigger visits_count_month
    after insert or delete or update of cafe_id, created_at, undone_at on public.visits
    for each row execute function private.count_month_check_in();
  delete from private.cafe_month_check_ins;
  insert into private.cafe_month_check_ins (cafe_id, month, check_ins)
  select v.cafe_id, date_trunc('month', v.created_at at time zone 'Asia/Karachi')::date, count(*)
    from public.visits v
   where v.undone_at is null
   group by 1, 2;
end $$;

-- As in 20261223130000_card_keeps_slots.sql, with this month's check-ins from the table above.
create or replace function public.explore_cafes(p_city text default 'Lahore', p_area text default null)
returns table (
  id uuid,
  name text,
  short_name text,
  brand_id uuid,
  brand_name text,
  area text,
  city text,
  lat double precision,
  lon double precision,
  building public.cafe_building,
  paint public.cafe_paint,
  -- As in cafes.hours: Lahore time, a close at or before the open is after midnight.
  hours jsonb,
  -- Of the caller's card once it has a punch; otherwise of a new card.
  slots smallint,
  -- On the caller's card for the brand; null when they hold none.
  punches integer,
  -- The caller has a reward they can use here (any café of the brand, D48).
  reward_ready boolean,
  check_ins_last_hour integer,
  -- Its place in its area by check-ins this month, 1 first; null with none this month.
  popular_place integer,
  cafes_in_area integer,
  -- In the top 3 of an area with 10 or more partner cafés.
  is_popular boolean,
  -- Whole days since it became a partner café.
  days_since_joined integer,
  -- In its first 30 days.
  is_new boolean,
  -- C3 fills these four. A café without a rank shows "New".
  rating numeric,
  reviews integer,
  rank_in_area integer,
  rank_in_city integer,
  -- Confirmed events not over yet that start within 7 days, today included, soonest first:
  -- id, starts_at, ends_at, day (0 today), going, capacity, community {id, name, kind, mark}.
  events jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with moment as (
    select m.today, m.today at time zone 'Asia/Karachi' as day_starts,
           date_trunc('month', m.today)::date as month
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
  ), counted as (
    select c.*, n.last_hour, k.this_month,
           count(*) over (partition by c.area)::integer as in_area,
           row_number() over (partition by c.area order by k.this_month desc, c.id)::integer as place
      from public.cafes c
      cross join moment m
      cross join lateral (
        select count(*)::integer as last_hour
          from public.visits v
         where v.cafe_id = c.id and v.created_at > now() - interval '1 hour' and v.undone_at is null
      ) n
      cross join lateral (
        select coalesce(sum(x.check_ins), 0)::integer as this_month
          from private.cafe_month_check_ins x
         where x.cafe_id = c.id and x.month >= m.month
      ) k
     where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
  )
  select c.id, c.name, coalesce(c.short_name, c.name), b.id, b.name, c.area, c.city,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry),
         c.building, c.paint, c.hours, coalesce(k.slots, b.card_slots),
         k.punches,
         exists (
           select 1 from public.rewards r
            where r.user_id = (select auth.uid()) and r.brand_id = b.id
              and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
         ),
         c.last_hour,
         case when c.this_month > 0 then c.place end,
         c.in_area,
         c.this_month > 0 and c.place <= 3 and c.in_area >= 10,
         greatest(floor(extract(epoch from now() - c.live_at) / 86400), 0)::integer,
         c.live_at > now() - interval '30 days',
         null::numeric, 0, null::integer, null::integer,
         coalesce(e.events, '[]'::jsonb)
    from counted c
    cross join moment m
    join public.brands b on b.id = c.brand_id
    left join public.cards k on k.brand_id = b.id and k.user_id = (select auth.uid())
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', ev.id,
               'starts_at', ev.starts_at,
               'ends_at', ev.ends_at,
               -- One that began last night and is still on belongs to today.
               'day', greatest((ev.starts_at at time zone 'Asia/Karachi')::date - m.today::date, 0),
               'going', public.going_count(ev),
               'capacity', ev.capacity,
               'community', jsonb_build_object(
                 'id', co.id, 'name', co.name, 'kind', co.kind, 'mark', co.mark)
             ) order by ev.starts_at, ev.id) as events
        from public.events ev
        join public.communities co on co.id = ev.community_id
       where (select auth.uid()) is not null
         and ev.cafe_id = c.id
         and ev.status = 'confirmed'
         and ev.ends_at > now()
         and ev.starts_at < m.day_starts + interval '7 days'
    ) e on true
   order by c.name, c.id
$$;

-- The daily job in steps ---------------------------------------------------------------------------
-- This month's season in every city with a live café, and on the last day of a month the next one's
-- too, so that the first scans of a month find it there.
create or replace function private.open_month(p_at timestamptz default now())
returns void
language sql
volatile
set search_path = ''
as $$
  select private.season_for(k.city, t.at)
    from (select distinct c.city from public.cafes c where c.status = 'live') k
    cross join (values (1, p_at), (2, p_at + interval '1 day')) t(n, at)
   order by t.n, k.city
$$;

-- One step, and its row of the log. A step that fails is undone and says why there.
create or replace function private.daily_step(p_step text)
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    case p_step
      when 'close_seasons' then
        perform public.close_ended_seasons();
      when 'open_month' then
        perform private.open_month();
      when 'cafe_scores' then
        -- A review weighs less with age, so scores move with no new review.
        perform private.refresh_cafe_scores();
      when 'old_notifications' then
        perform public.delete_old_notifications();
      when 'rewards_ending' then
        perform private.tell_rewards_ending();
      when 'season_ending' then
        perform private.tell_season_ending();
    end case;
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'daily job, step %: %', p_step, v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values (p_step, v_error) returning l.*;
end;
$$;

-- Every step in one go, for running it by hand. The schedules below run them apart.
create or replace function private.daily_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_step text;
begin
  foreach v_step in array array['close_seasons', 'open_month', 'cafe_scores', 'old_notifications',
                                'rewards_ending', 'season_ending'] loop
    return query select * from private.daily_step(v_step);
  end loop;
end;
$$;

revoke all on function private.open_month(timestamptz) from public, anon, authenticated;
revoke all on function private.daily_step(text) from public, anon, authenticated;
revoke all on function private.daily_job() from public, anon, authenticated;

-- Each step is a job, so a transaction, of its own: what one locks is free again before the next
-- begins. pg_cron counts in UTC: 19:15 is 00:15 in Lahore, after the 10 minutes in which a visit of
-- the last evening can still be undone. Scheduling under a name that exists changes that job.
select cron.unschedule(j.jobname) from cron.job j where j.jobname = 'commotion-daily';
select cron.schedule('commotion-daily-' || replace(s.step, '_', '-'), s.at, format('select private.daily_step(%L)', s.step))
  from (values ('close_seasons', '15 19 * * *'), ('open_month', '18 19 * * *'), ('cafe_scores', '21 19 * * *'),
               ('old_notifications', '24 19 * * *'), ('rewards_ending', '27 19 * * *'),
               ('season_ending', '30 19 * * *')) s(step, at);
