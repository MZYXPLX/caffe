-- The numbers on a person's page (7.12, 7.22; docs/LAUNCH-FLOWS.md, flow 21), and no XP and no rank on it any more.
-- docs/contracts/people.md, "The numbers", and docs/contracts/check-in.md, "What is kept".
--
--   person_page   coffee {visits, cafes, new_this_month}, activities {events, events_hosted, hangouts, hangouts_hosted},
--                 events for each community, the profile picture, a pile for each photo; season is always null
--
-- For the person, every number and the tick count up to yesterday in Lahore. For everybody else they move once a week: they
-- count up to the end of Sunday, from Monday at 6 in the morning. Whoever may open the page could otherwise read, the day
-- after, that the person was out and did not show it.
--
-- Nothing is counted twice and nothing is stored that can be counted: scans, events and hangouts stay in their tables. Only
-- check-ins are deleted after 30 days, so of those two things are kept, for the person's page alone:
--   private.kept_visits   how many visits they were, without the café or the day
--   private.kept_cafes    that the person has been to this café, without a day
-- No role reads them. Both go with the account, at once and into no archive, and are in "Export my data".
--
-- Replaced: private.delete_old_check_ins (20270123120000_check_in_keeping.sql), which now deletes whole days, so that no
-- day is counted in two parts, and goes person by person. Gone: private.page_season, private.hangouts_been_to.
--
-- Closed: public.season_board. The leaderboard is hidden, and nobody reads the XP of others. docs/contracts/people.md says
-- how to open it again.

create table private.kept_visits (
  user_id uuid primary key references public.users (id) on delete cascade,
  visits integer not null check (visits > 0)
);
create table private.kept_cafes (
  user_id uuid not null references public.users (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  primary key (user_id, cafe_id)
);
alter table private.kept_visits enable row level security;
alter table private.kept_cafes enable row level security;
revoke all on table private.kept_visits, private.kept_cafes from public, anon, authenticated, service_role;

-- The first day that does not count yet. For the person: today. For others: the Monday of this week, and on Monday before 6
-- in the morning still that of the week before, so that whoever comes in on Sunday night, and a barista's undo, are past.
create function private.counted_before(p_viewer uuid, p_person uuid, p_now timestamptz default now())
returns date
language sql
stable
set search_path = ''
as $$
  select case when p_viewer = p_person then private.lahore_date(p_now)
              else date_trunc('week', (p_now at time zone 'Asia/Karachi') - interval '6 hours')::date end
$$;

-- The cafés and days of a person's scans and events before a day. A scan that was taken back, or a visit added by phone
-- number, is none. Being at an event may be written down a day late: the day is still the event's.
create function private.scan_days(p_person uuid, p_before date)
returns table (cafe_id uuid, day date)
language sql
stable
set search_path = ''
as $$
  select v.cafe_id, private.lahore_date(v.created_at)
    from public.visits v
   where v.user_id = p_person and v.method = 'pass' and v.undone_at is null
     and private.lahore_date(v.created_at) < p_before
  union
  select e.cafe_id, private.lahore_date(least(a.created_at, e.ends_at))
    from public.event_attendance a
    join public.events e on e.id = a.event_id
   where a.user_id = p_person and private.lahore_date(a.created_at) < p_before
$$;

-- One person's check-ins from before a moment, or those of the people who left. A scan or an event at that café on that day
-- is a visit already. The person comes first, as in a check-in and in deleting an account.
create function private.delete_check_ins_of(p_person uuid, p_before timestamptz)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_person is null then
    delete from private.check_ins k where k.user_id is null and k.created_at < p_before;
    return;
  end if;
  perform 1 from public.users u where u.id = p_person for key share;
  with gone as (
    delete from private.check_ins k where k.user_id = p_person and k.created_at < p_before
    returning k.cafe_id, private.lahore_date(k.created_at) as day
  ), counted as (
    insert into private.kept_visits as v (user_id, visits)
    select p_person, count(*)::integer
      from (select g.cafe_id, g.day from gone g
            except
            select s.cafe_id, s.day from private.scan_days(p_person, private.lahore_date(now())) s) d
    having count(*) > 0
    on conflict (user_id) do update set visits = v.visits + excluded.visits
  )
  insert into private.kept_cafes (user_id, cafe_id)
  select distinct p_person, g.cafe_id from gone g
  on conflict do nothing;
end;
$$;

-- The night after a day is 30 days back, its check-ins go. For somebody who is busy it waits half a second, shorter than
-- PostgreSQL takes to look for two that wait for each other: so it is this one that gives way, for that person alone. It
-- comes back to them twice, and else the next night.
create or replace function private.delete_old_check_ins()
returns void
language plpgsql
volatile
set search_path = ''
set lock_timeout = '500ms'
as $$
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
end;
$$;

-- ---------------------------------------------------------------------------
-- What is counted
-- ---------------------------------------------------------------------------

-- The events that are over where the person was scanned in, or that a community they organise held. Those for women are
-- counted only for the person and for verified women, as hangouts are: a number is a way to see one too.
create function private.page_events(p_viewer uuid, p_person uuid)
returns table (event_id uuid, community_id uuid, hosted boolean)
language sql
stable
set search_path = ''
as $$
  select e.id, e.community_id, bool_or(x.hosted)
    from (select a.event_id, false as hosted
            from public.event_attendance a
           where a.user_id = p_person and private.lahore_date(a.created_at) < (select private.counted_before(p_viewer, p_person))
          union all
          select o.id, true
            from public.community_roles r
            join public.events o on o.community_id = r.community_id
           where r.user_id = p_person and r.created_at <= o.ends_at
             and not o.withdrawn and private.event_state(o) = 'done') x
    join public.events e on e.id = x.event_id
   where private.lahore_date(e.ends_at) < (select private.counted_before(p_viewer, p_person))
     and (e.audience <> 'women' or p_viewer = p_person or private.is_verified_woman(p_viewer))
   group by e.id, e.community_id
$$;

-- The hangouts the person was going to when they began, their own among them. One that nobody was accepted to did not take
-- place, nor did one that was cancelled before it began or that the team ended.
create function private.page_hangouts(p_viewer uuid, p_person uuid)
returns table (hangout_id uuid, hosted boolean)
language sql
stable
set search_path = ''
as $$
  select h.id, h.starter_id is not distinct from p_person
    from private.hangouts_with(p_person) w(id)
    join private.hangouts h on h.id = w.id
   where private.lahore_date(h.starts_at) < (select private.counted_before(p_viewer, p_person))
     and (h.cancelled_at is null or (h.cancelled_at > h.starts_at and h.ended_reason is null))
     and (h.starter_id = p_person
          or exists (select 1 from private.hangout_people p
                      where p.hangout_id = h.id and p.user_id = p_person and private.was_at_hangout(p, h)))
     and exists (select 1 from private.hangout_people g where g.hangout_id = h.id and private.was_at_hangout(g, h))
     and (not h.women_only or p_viewer = p_person or private.is_verified_woman(p_viewer))
$$;

create function private.page_numbers(p_viewer uuid, p_person uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with days as materialized (
    select s.cafe_id, s.day from private.scan_days(p_person, private.counted_before(p_viewer, p_person)) s
    union
    select k.cafe_id, private.lahore_date(k.created_at)
      from private.check_ins k
     where k.user_id = p_person and private.lahore_date(k.created_at) < (select private.counted_before(p_viewer, p_person))
  ), cafes as (
    select d.cafe_id, min(d.day) as first_day from days d group by d.cafe_id
  ), kept as (
    select c.cafe_id from private.kept_cafes c where c.user_id = p_person
  ), events as (
    select * from private.page_events(p_viewer, p_person)
  ), hangouts as (
    select * from private.page_hangouts(p_viewer, p_person)
  )
  select jsonb_build_object(
    'coffee', jsonb_build_object(
      'visits', (select count(*) from days)
                + coalesce((select v.visits from private.kept_visits v where v.user_id = p_person), 0),
      'cafes', (select count(*) from (select c.cafe_id from cafes c union select k.cafe_id from kept k) t),
      -- A check-in of this month is not deleted yet, so what is kept was before it. A new month begins at none for everybody.
      'new_this_month', (select count(*) from cafes c
                          where c.first_day >= date_trunc('month', private.lahore_date(now())::timestamp)::date
                            and not exists (select 1 from kept k where k.cafe_id = c.cafe_id))),
    'activities', jsonb_build_object(
      'events', (select count(*) from events),
      'events_hosted', (select count(*) from events e where e.hosted),
      'hangouts', (select count(*) from hangouts),
      'hangouts_hosted', (select count(*) from hangouts h where h.hosted)))
$$;

-- ---------------------------------------------------------------------------
-- The page
-- ---------------------------------------------------------------------------
create or replace function public.person_page(p_person_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.require_signed_in();
  v_you boolean := coalesce(p_person_id = v_viewer, false);
  v_person public.users;
  v_name text;
  v_numbers jsonb;
begin
  if not private.is_person(p_person_id) then
    return jsonb_build_object('state', 'left');
  end if;
  select u.* into v_person from public.users u where u.id = p_person_id;
  v_name := private.customer_name(p_person_id);

  if not private.may_open_page(v_viewer, p_person_id) then
    -- Only somebody who meets them learns that the page is private. For anybody else one answer covers
    -- a block, a hide and nothing in common.
    if private.hangout_tie(v_viewer, p_person_id) is null or private.kept_apart(v_viewer, p_person_id) then
      return jsonb_build_object('state', 'unavailable');
    end if;
    return jsonb_build_object('state', 'private', 'name', v_name, 'initials', private.initials(v_name));
  end if;

  v_numbers := private.page_numbers(v_viewer, p_person_id);
  return jsonb_build_object(
      'state', 'open',
      'you', v_you,
      'name', v_name,
      'initials', private.initials(v_name),
      -- A visit by phone number is not a scan, and one that was taken back is no visit. The first ever shows when it counts.
      'scanned', exists (select 1 from public.visits v
                          where v.user_id = p_person_id and v.method = 'pass' and v.undone_at is null
                            and private.lahore_date(v.created_at) < private.counted_before(v_viewer, p_person_id)),
      'picture', private.profile_picture(v_viewer, p_person_id),
      'photos', private.shown_photos(p_person_id, v_you),
      'prompts', private.shown_prompts(p_person_id),
      'communities', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind, 'events',
                 (select count(*) from private.page_events(v_viewer, p_person_id) e where e.community_id = c.id))
                 order by c.name, c.id), '[]'::jsonb)
          from private.person_communities(p_person_id) c where v_person.show_name),
      'shared', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name, c.id), '[]'::jsonb)
          from private.person_communities(p_person_id) c
         where not v_you and v_person.show_name
           and (select u.show_name from public.users u where u.id = v_viewer)
           and exists (select 1 from public.community_members m where m.community_id = c.id and m.user_id = v_viewer)),
      'since', private.season_month(v_person.created_at),
      -- For the app installed before this: it reads these three, and leaves out what is null.
      'season', null,
      'cafe_visits', v_numbers -> 'coffee' -> 'visits',
      'hangouts', v_numbers -> 'activities' -> 'hangouts')
    || v_numbers
    -- The group, "Gulberg": the exact neighbourhood is for the person alone.
    || coalesce((
      select jsonb_build_object('area', private.area_group(c.area, c.city), 'city', c.city)
        from private.person_settings s
        join public.cafes c on c.area = s.home_area
       where s.user_id = p_person_id
       order by c.status = 'live' desc, c.city limit 1), '{"area": null, "city": null}'::jsonb);
end;
$$;
drop function private.page_season(uuid);
drop function private.hangouts_been_to(uuid);

-- ---------------------------------------------------------------------------
-- The account and the export. A text that is not there exactly once stops the migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.mark, x.adds from (values
      ('private.archive_account', '  insert into private.archived_accounts (user_id, phone, data, links)',
        '  -- What was kept of old check-ins goes into no archive either.' || E'\n'
          || '  delete from private.kept_visits k where k.user_id = p_user_id;' || E'\n'
          || '  delete from private.kept_cafes k where k.user_id = p_user_id;' || E'\n\n'),
      ('public.my_data', '''communities'', (select',
        '''old_check_ins'', jsonb_build_object(''visits'', coalesce((select k.visits from private.kept_visits k where k.user_id = v_user), 0),'
          || E'\n                         ''cafes'', (select coalesce(jsonb_agg(c.name order by c.name, c.id), ''[]'')'
          || E'\n                         from private.kept_cafes k join public.cafes c on c.id = k.cafe_id where k.user_id = v_user)),'
          || E'\n      ')
    ) x(f, mark, adds)
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.mark), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.mark;
    end if;
    execute replace(v_body, r.mark, r.adds || r.mark);
  end loop;
end $$;

revoke all on function
  private.delete_old_check_ins(), private.delete_check_ins_of(uuid, timestamptz), private.counted_before(uuid, uuid, timestamptz),
  private.scan_days(uuid, date), private.page_events(uuid, uuid), private.page_hangouts(uuid, uuid), private.page_numbers(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.season_board(text, text) from anon, authenticated;
