-- The map with a month of visits behind it, faster (docs/LOAD.md). Every answer stays the same.
--
-- How many people came to a café in the last 30 days says which are popular. Every map that opened counted all of those visits
-- again: with 90,000 in a month that took longer than all the rest of the map. Now they are counted once, as they happen:
--
--   private.cafe_day_visits     what private.cafe_visits holds, by café and day in Lahore. `scanned`: by the counter (cafés
--                               with a punch card), else by "I'm at this café" (cafés without)
--   private.count_cafe_day()    keeps it, on public.visits and private.check_ins, also when one is undone or erased
--   public.explore_cafes        adds the days up. Today's visits count tomorrow, as before
--   private.delete_old_check_ins()   takes days nobody asks for any more out, with the old check-ins at night

create table private.cafe_day_visits (
  id bigint generated always as identity primary key,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  day date not null,
  scanned boolean not null,
  visits integer not null
);
create index cafe_day_visits_idx on private.cafe_day_visits (cafe_id, day);
alter table private.cafe_day_visits enable row level security;
revoke all on table private.cafe_day_visits from public, anon, authenticated;

-- Two counters at one café never wait for each other: a day can have more than one row, and they add up.
create function private.add_cafe_day(p_cafe_id uuid, p_at timestamptz, p_scanned boolean, p_count integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_day constant date := private.lahore_date(p_at);
  v_id bigint;
  v_left integer;
begin
  select k.id into v_id
    from private.cafe_day_visits k
   where k.cafe_id = p_cafe_id and k.day = v_day and k.scanned = p_scanned
   limit 1
     for no key update skip locked;
  if found then
    update private.cafe_day_visits k set visits = k.visits + p_count where k.id = v_id returning k.visits into v_left;
    if v_left = 0 then
      delete from private.cafe_day_visits k where k.id = v_id;
    end if;
  else
    insert into private.cafe_day_visits (cafe_id, day, scanned, visits) values (p_cafe_id, v_day, p_scanned, p_count);
  end if;
end;
$$;

create function private.count_cafe_day()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  -- One of the two tables, and a visit with nothing drunk is none.
  v_scanned constant boolean := tg_table_name = 'visits';
  v_was boolean := false;
  v_is boolean := false;
begin
  if tg_op <> 'INSERT' then
    v_was := case when v_scanned then (to_jsonb(old) ->> 'drinks')::integer > 0 and to_jsonb(old) ->> 'undone_at' is null
                  else (to_jsonb(old) ->> 'counted')::boolean end;
  end if;
  if tg_op <> 'DELETE' then
    v_is := case when v_scanned then (to_jsonb(new) ->> 'drinks')::integer > 0 and to_jsonb(new) ->> 'undone_at' is null
                 else (to_jsonb(new) ->> 'counted')::boolean end;
  end if;
  if v_was and v_is and old.cafe_id = new.cafe_id and old.created_at = new.created_at then
    return null;
  end if;
  -- With its café gone there is nothing left to count for.
  if v_was and exists (select 1 from public.cafes c where c.id = old.cafe_id) then
    perform private.add_cafe_day(old.cafe_id, old.created_at, v_scanned, -1);
  end if;
  if v_is then
    perform private.add_cafe_day(new.cafe_id, new.created_at, v_scanned, 1);
  end if;
  return null;
end;
$$;
revoke all on function private.add_cafe_day(uuid, timestamptz, boolean, integer), private.count_cafe_day() from public, anon, authenticated;

-- In one block, so that no visit slips in between the count and the triggers.
do $$
begin
  lock table public.visits, private.check_ins in share row exclusive mode;
  insert into private.cafe_day_visits (cafe_id, day, scanned, visits)
  select v.cafe_id, private.lahore_date(v.created_at), true, count(*)
    from public.visits v where v.drinks > 0 and v.undone_at is null and v.created_at > now() - interval '40 days'
   group by 1, 2
  union all
  select k.cafe_id, private.lahore_date(k.created_at), false, count(*)
    from private.check_ins k where k.counted and k.created_at > now() - interval '40 days'
   group by 1, 2;

  create trigger visits_count_day after insert or delete or update of cafe_id, created_at, drinks, undone_at on public.visits
    for each row execute function private.count_cafe_day();
  create trigger check_ins_count_day after insert or delete or update of cafe_id, created_at, counted on private.check_ins
    for each row execute function private.count_cafe_day();
end;
$$;

create or replace function public.explore_cafes(p_city text DEFAULT 'Lahore'::text, p_area text DEFAULT NULL::text, p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(id uuid, name text, short_name text, brand_id uuid, brand_name text, area text, city text, lat double precision, lon double precision, building cafe_building, paint cafe_paint, hours jsonb, slots smallint, punches integer, reward_ready boolean, check_ins_last_hour integer, popular_place integer, cafes_in_area integer, is_popular boolean, days_since_joined integer, is_new boolean, rating numeric, reviews integer, rank_in_area integer, rank_in_city integer, events jsonb, has_card boolean, hours_confirmed boolean, visits_30_days integer, reward_text text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET jit TO 'off'
AS $function$
  -- Once for the whole answer: asked at every café, whether the person is verified would take longer than all the rest.
  with moment as materialized (
    select m.today, m.today at time zone 'Asia/Karachi' as day_starts,
           private.is_verified((select auth.uid())) as verified
      from (select date_trunc('day', now() at time zone 'Asia/Karachi') as today) m
  ), live as materialized (
    select c.* from public.cafes c
     where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
       -- The places in an area need every café there.
       and (p_ids is null or c.area in (select w.area from public.cafes w where w.id = any (p_ids)))
  ), visited as (
    -- What came before today is counted by the day already (private.cafe_day_visits): only the last hour is looked up.
    select t.cafe_id, sum(t.last_hour)::integer as last_hour, sum(t.last_30_days)::integer as last_30_days
      from (
        select v.cafe_id, count(*) as last_hour, 0 as last_30_days
          from private.cafe_visits v
         where v.at > now() - interval '1 hour' and v.cafe_id in (select l.id from live l)
         group by v.cafe_id
        union all
        -- Today counts tomorrow.
        select d.cafe_id, 0, sum(d.visits)
          from private.cafe_day_visits d
          join live l on l.id = d.cafe_id and l.has_card = d.scanned
         cross join moment m
         where d.day >= m.today::date - 30 and d.day < m.today::date
           and (l.card_since is null or d.day > (l.card_since at time zone 'Asia/Karachi')::date)
         group by d.cafe_id
        union all
        -- On the day a card began or ended, only what came after that moment.
        select l.id, 0, (select count(*) from private.cafe_visits v
                          where v.cafe_id = l.id and v.at >= greatest(l.card_since, m.day_starts - interval '30 days')
                            and v.at < least(private.lahore_midnight(private.lahore_date(l.card_since) + 1 - m.today::date), m.day_starts))
          from live l cross join moment m
         where l.card_since >= m.day_starts - interval '30 days' and l.card_since < m.day_starts) t
     group by t.cafe_id
  ), counted as (
    select l.*, coalesce(v.last_hour, 0) as last_hour, coalesce(v.last_30_days, 0) as last_30_days,
           count(*) over (partition by l.area)::integer as in_area,
           row_number() over (partition by l.area order by coalesce(v.last_30_days, 0) desc, l.id)::integer as place
      from live l left join visited v on v.cafe_id = l.id
  )
  select c.id, c.name, coalesce(c.short_name, c.name), b.id, b.name, c.area, c.city,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry),
         c.building, c.paint, case when h.known then c.hours else (select g.hours from private.general_hours g) end,
         case when c.has_card then coalesce(k.slots, b.card_slots) end,
         k.punches,
         c.has_card and exists (
           select 1 from public.rewards r
            where r.user_id = (select auth.uid()) and r.brand_id = b.id
              and r.redeemed_at is null and r.voided_at is null and r.expires_at > now()
         ),
         case when c.last_hour >= 10 then 10 else 0 end,
         case when c.last_30_days >= 10 then c.place end,
         c.in_area,
         c.last_30_days >= 10 and c.place <= 3 and c.in_area >= 10,
         case when c.has_card then greatest(floor(extract(epoch from now() - c.card_since) / 86400), 0)::integer end,
         c.has_card and c.card_since > now() - interval '30 days',
         null::numeric, 0, null::integer, null::integer,
         coalesce(e.events, '[]'::jsonb),
         c.has_card, h.known,
         case when c.last_30_days >= 10 then c.last_30_days end,
         case when c.has_card then b.reward_text end
    from counted c
    cross join moment m
    -- Known: at least one day has a time. The admin saves a form left empty as seven empty days.
    cross join lateral (select jsonb_path_exists(c.hours, '$.*[*]') as known) h
    left join public.brands b on b.id = c.brand_id
    left join public.cards k on c.has_card and k.brand_id = b.id and k.user_id = (select auth.uid())
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', ev.id,
               'title', ev.title,
               'starts_at', ev.starts_at,
               'ends_at', ev.ends_at,
               -- One that began last night and is still on belongs to today.
               'day', greatest((ev.starts_at at time zone 'Asia/Karachi')::date - m.today::date, 0),
               'going', public.going_count(ev),
               'capacity', ev.capacity,
               'places_left', public.places_left(ev),
               'audience', ev.audience,
               'approval', ev.approval,
               'walk_ins', ev.walk_ins,
               'walk_in_open', private.walk_in_open(ev),
               'mine', private.my_place(ev, (select auth.uid())),
               'community', jsonb_build_object(
                 'id', co.id, 'name', co.name, 'kind', co.kind, 'mark', co.mark)
             ) order by ev.starts_at, ev.id) as events
        from public.events ev
        join public.communities co on co.id = ev.community_id
       where m.verified
         and ev.cafe_id = c.id
         and ev.status = 'confirmed'
         and ev.ends_at > now()
         and ev.starts_at < m.day_starts + interval '7 days'
         and private.event_access((select auth.uid()), ev) = 'full'
    ) e on true
   where p_ids is null or c.id in (select w.id from unnest(p_ids) w(id))
   order by c.name, c.id
$function$;

create or replace function private.delete_old_check_ins()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
 SET lock_timeout TO '500ms'
AS $function$
declare
  c_before constant timestamptz :=
    (date_trunc('day', now() at time zone 'Asia/Karachi') - interval '30 days') at time zone 'Asia/Karachi';
  v_person uuid;
  v_left uuid[] := array(select distinct k.user_id from private.check_ins k where k.created_at < c_before);
begin
  for v_try in 1..3 loop
    foreach v_person in array v_left loop
      begin
        perform private.delete_check_ins_of(v_person, c_before);
        v_left := array_remove(v_left, v_person);
      exception when lock_not_available or deadlock_detected then
        null;
      end;
    end loop;
  end loop;
  if cardinality(v_left) > 0 then
    raise warning 'the old check-ins of % people were busy, and go the next night', cardinality(v_left);
  end if;
  -- The map asks for 30 days.
  delete from private.cafe_day_visits d where d.day < private.lahore_date(now()) - 40;
end;
$function$;
