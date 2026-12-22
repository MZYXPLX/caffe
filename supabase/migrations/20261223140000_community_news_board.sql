-- C6, second half: what organisers write (13.2 to 13.4) and the community board (11.2).
--
--   edit_community_page(community, kind, about, whatsapp)  organisers: the words on their page
--   announcement_reach(community)                          organisers: who a post reaches, when, and
--                                                          the events with a message still due
--   post_announcement(community, text, event)              organisers: one a day
--   delete_announcement(announcement)                      organisers: off the page
--   community_announcements(community)                     anyone signed in: what the page shows
--   community_board(city, season)                          anyone signed in: running or closed month
--
-- Refusals raise as in 20261223100000_event_life.sql: DETAIL holds the app's own word. By SQLSTATE:
--   42501  signed_out, not_organiser
--   P0002  not_found
--   CF040  one_a_day
--   22023  length, event, kind, about, whatsapp; from community_board, a month not written YYYY-MM
--
-- Not here yet: photos on the page (the app has nowhere to upload them), following (so a post
-- reaches members only), and pushes. A push goes out when an announcement is posted: to members, and
-- to followers with alerts on, but not to the person who wrote it.

-- ---------------------------------------------------------------------------
-- announcements
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  -- Deleting an account deletes what the person wrote, as with reviews.
  author_id uuid not null references public.users (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 300),
  event_id uuid references public.events (id) on delete set null,
  -- False for a message about a changed or cancelled event: it is not the day's announcement.
  counts boolean not null default true,
  created_at timestamptz not null default now(),
  -- Taken off the page. The row stays, because the day's announcement was still used.
  deleted_at timestamptz
);

create index announcements_community_idx on public.announcements (community_id, created_at desc);
create index announcements_author_idx on public.announcements (author_id);
create index announcements_event_idx on public.announcements (event_id) where event_id is not null;

comment on table public.announcements is
  'Written only by post_announcement and delete_announcement; read through community_announcements.';

alter table public.announcements enable row level security;
revoke all on table public.announcements from anon, authenticated;
grant all on table public.announcements to service_role;
grant select on table public.announcements to authenticated;

create policy "announcements: admins read all"
  on public.announcements for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Organisers and co-hosts
-- ---------------------------------------------------------------------------

-- The community, if the caller runs it. With p_lock its row is held, so two organisers write one
-- after the other.
create function private.community_as_organiser(p_community_id uuid, p_lock boolean)
returns public.communities
language plpgsql
set search_path = ''
as $$
declare
  v_community public.communities;
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to run a community');
  end if;
  if p_lock then
    perform 1 from public.communities c where c.id = p_community_id for no key update;
  end if;
  select c.* into v_community from public.communities c where c.id = p_community_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such community');
  elsif not private.runs_community(p_community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can do this');
  end if;
  return v_community;
end;
$$;

-- Edit the page (13.2). A null leaves that part as it is, and an empty link takes the link away.
-- The name, area and rhythm stay with the Commotion team. Changes show at once.
--   {kind, about, whatsapp}  as the page now has them
create function public.edit_community_page(
  p_community_id uuid,
  p_kind text default null,
  p_about text default null,
  p_whatsapp text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, true);
  v_kind text := coalesce(btrim(p_kind, E' \t\r\n'), v_community.kind);
  v_about text := coalesce(btrim(p_about, E' \t\r\n'), v_community.about);
  v_whatsapp text := case when p_whatsapp is null then v_community.whatsapp
                          else nullif(btrim(p_whatsapp, E' \t\r\n'), '') end;
begin
  if char_length(v_kind) not between 1 and 40 then
    perform private.refuse_event('22023', 'kind', 'what the community is has 1 to 40 characters');
  end if;
  perform private.check_event_text(v_about, 400, 'about');
  if v_whatsapp !~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,}$' then
    perform private.refuse_event('22023', 'whatsapp', 'this is not a WhatsApp group link');
  end if;

  update public.communities c
     set kind = v_kind, about = v_about, whatsapp = v_whatsapp
   where c.id = p_community_id;
  return jsonb_build_object('kind', v_kind, 'about', v_about, 'whatsapp', v_whatsapp);
end;
$$;

-- When the community may post its next announcement; null when it may now. One a day by Pakistan's
-- date; one that was deleted still counts, because it went out.
create function private.next_announcement_at(p_community_id uuid)
returns timestamptz
language sql
volatile
set search_path = ''
as $$
  select case when exists (
    select 1 from public.announcements a
     where a.community_id = p_community_id and a.counts and a.created_at >= d.starts
  ) then (d.starts at time zone 'Asia/Karachi' + interval '1 day') at time zone 'Asia/Karachi' end
    from (select date_trunc('day', clock_timestamp() at time zone 'Asia/Karachi')
                 at time zone 'Asia/Karachi' as starts) d
$$;

-- Whether a message about this event may go out beside the day's announcement, and why: 'cancelled',
-- 'changed' when its new time or café was accepted, or null. One for each change, until the event
-- would have ended.
create function private.message_due(p_event public.events, p_now timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case when p_event.status = 'cancelled' then 'cancelled' else 'changed' end
    from (select greatest(p_event.cancelled_at, (
            select max(q.answered_at) from public.event_requests q
             where q.event_id = p_event.id and q.kind = 'change' and q.status = 'accepted')) as at) c
   where p_event.status in ('confirmed', 'cancelled', 'done') and not p_event.withdrawn
     and c.at is not null and p_event.ends_at > p_now
     and not exists (select 1 from public.announcements a
                      where a.event_id = p_event.id and not a.counts and a.created_at >= c.at)
$$;

-- What 13.3 shows before posting. events are those with a message due that does not use up the day.
--   {members, followers, next_at, events: [{id, what: 'cancelled' or 'changed'}]}
create function public.announcement_reach(p_community_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, false);
begin
  return jsonb_build_object(
    'members', public.member_count(v_community),
    'followers', 0,
    'next_at', private.next_announcement_at(p_community_id),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'what', d.what) order by e.starts_at, e.id)
        from public.events e
        cross join lateral private.message_due(e, clock_timestamp()) d(what)
       where e.community_id = p_community_id and d.what is not null
    ), '[]'::jsonb));
end;
$$;

-- Post an announcement (13.3), if wanted about one of the community's events that people can see.
-- One about an event with a message due (private.message_due) does not use up the day. A further one
-- is an ordinary announcement. The same post again on the same day returns the first.
--   {id, members, followers}
create function public.post_announcement(p_community_id uuid, p_text text, p_event_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, true);
  v_user constant uuid := (select auth.uid());
  -- After the lock.
  v_now constant timestamptz := clock_timestamp();
  v_text constant text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_event public.events;
  v_free boolean := false;
  v_id uuid;
begin
  if char_length(v_text) not between 1 and 300 then
    perform private.refuse_event('22023', 'length', 'an announcement has 1 to 300 characters');
  end if;

  if p_event_id is not null then
    select e.* into v_event from public.events e
     where e.id = p_event_id and e.community_id = p_community_id
       and e.status in ('confirmed', 'cancelled', 'done') and not e.withdrawn;
    if not found then
      perform private.refuse_event('22023', 'event', 'this is not an event on the community''s page');
    end if;
    v_free := private.message_due(v_event, v_now) is not null;
  end if;

  select a.id into v_id from public.announcements a
   where a.community_id = p_community_id and a.author_id = v_user and a.text = v_text
     and a.event_id is not distinct from p_event_id and a.deleted_at is null
     and a.created_at >= date_trunc('day', v_now at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
   order by a.created_at limit 1;
  if v_id is null then
    if not v_free and private.next_announcement_at(p_community_id) is not null then
      perform private.refuse_event('CF040', 'one_a_day', 'this community has posted its announcement today');
    end if;
    insert into public.announcements (community_id, author_id, text, event_id, counts, created_at)
    values (p_community_id, v_user, v_text, p_event_id, not v_free, v_now)
    returning id into v_id;
  end if;

  return jsonb_build_object('id', v_id, 'members', public.member_count(v_community), 'followers', 0);
end;
$$;

-- Take an announcement off the page (13.4), by any of the community's organisers. The day's
-- announcement stays used.
create function public.delete_announcement(p_announcement_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community_id uuid;
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to run a community');
  end if;
  select a.community_id into v_community_id from public.announcements a
   where a.id = p_announcement_id and a.deleted_at is null
     for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such announcement');
  end if;
  perform private.community_as_organiser(v_community_id, false);
  update public.announcements a set deleted_at = clock_timestamp() where a.id = p_announcement_id;
  return true;
end;
$$;

-- What the community's page shows (12.3), newest first, the latest 30: everyone signed in can read
-- it, also before joining. The author is named as on the page's list of organisers; someone who no
-- longer runs the community keeps their name on what they wrote.
--   [{id, author, role, at, text, event_id}]
create function public.community_announcements(p_community_id uuid)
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
             'author', coalesce(r.display_name, private.customer_name(a.author_id)),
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

-- ---------------------------------------------------------------------------
-- The community board. While a month runs it is counted from event_attendance itself, so a scan or
-- an undo moves it in the same transaction and nothing has to be kept in step. When the season
-- closes, close_ended_seasons freezes it with the people's results.
-- ---------------------------------------------------------------------------
create index event_attendance_created_at_idx on public.event_attendance (created_at);

create table public.community_season_results (
  season_id uuid not null references public.seasons (id),
  community_id uuid not null references public.communities (id) on delete cascade,
  rank integer not null check (rank > 0),
  attended integer not null check (attended > 0),
  events integer not null check (events > 0),
  cafe_ids uuid[] not null,
  created_at timestamptz not null default now(),
  primary key (season_id, community_id),
  unique (season_id, rank)
);

create index community_season_results_community_idx on public.community_season_results (community_id);

comment on table public.community_season_results is
  'Written only when a season closes or, for sample data, opens again (trigger seasons_community_results).';

alter table public.community_season_results enable row level security;
revoke all on table public.community_season_results from anon, authenticated;
grant all on table public.community_season_results to service_role;
grant select on table public.community_season_results to authenticated;

create policy "community_season_results: admins read all"
  on public.community_season_results for select to authenticated
  using ((select public.is_admin()));

-- Communities by people scanned at their events, in a city between two moments. As with XP, the
-- city is that of the café and the moment that of the scan. Ties go to whoever reached the total
-- first: the time of their last attendance that still stands. events and cafe_ids are those with at
-- least one attendance.
create function private.community_totals(p_city text, p_from timestamptz, p_to timestamptz)
returns table (community_id uuid, rank integer, attended integer, events integer, cafe_ids uuid[])
language sql
stable
set search_path = ''
as $$
  select e.community_id,
         (row_number() over (order by count(*) desc, max(a.created_at), e.community_id))::integer,
         count(*)::integer,
         count(distinct a.event_id)::integer,
         array_agg(distinct v.cafe_id)
    from public.event_attendance a
    join public.events e on e.id = a.event_id
    join public.visits v on v.id = a.visit_id
    join public.cafes c on c.id = v.cafe_id
   where a.created_at >= p_from and a.created_at < p_to and c.city = p_city
   group by e.community_id
$$;

create function private.freeze_community_board(p_season_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.community_season_results (season_id, community_id, rank, attended, events, cafe_ids)
  select s.id, t.community_id, t.rank, t.attended, t.events, t.cafe_ids
    from public.seasons s
    cross join lateral private.community_totals(s.city, s.starts_at, s.ends_at) t
   where s.id = p_season_id
$$;

-- Part of closing a season, whoever closes it. The sample world also opens seasons again.
create function private.seasons_community_results()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.closed_at is null then
    delete from public.community_season_results r where r.season_id = new.id;
  else
    perform private.freeze_community_board(new.id);
  end if;
  return null;
end;
$$;

create trigger seasons_community_results
  after update of closed_at on public.seasons
  for each row when ((old.closed_at is null) <> (new.closed_at is null))
  execute function private.seasons_community_results();

-- Months that closed before this board existed.
select private.freeze_community_board(s.id) from public.seasons s where s.closed_at is not null;

-- 11.2: a season's board. p_season null is the running month. Null when the city has no such
-- season; rows is empty when nobody has been scanned at an event yet.
--   {season, city, starts_at, ends_at, closed,
--    rows: [{rank, community: {id, name, kind}, events, cafes: [names], attended, yours}]}
create function public.community_board(p_city text, p_season text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
  v_starts timestamptz := private.season_start(p_season);
  v_season public.seasons;
begin
  select s.* into v_season from public.seasons s where s.city = p_city and s.starts_at = v_starts;
  if not found then
    -- As in season_board: a new month has a board before its season has a row.
    if v_starts <> private.season_start(null)
       or not exists (select 1 from public.cafes c where c.city = p_city and c.status = 'live') then
      return null;
    end if;
    v_season.city := p_city;
    v_season.starts_at := v_starts;
    v_season.ends_at := ((v_starts at time zone 'Asia/Karachi') + interval '1 month')
                        at time zone 'Asia/Karachi';
  end if;

  return jsonb_build_object(
    'season', private.season_month(v_season.starts_at),
    'city', v_season.city,
    'starts_at', v_season.starts_at,
    'ends_at', v_season.ends_at,
    'closed', v_season.closed_at is not null,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'rank', b.rank,
               'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind),
               'events', b.events,
               'cafes', (select jsonb_agg(c.name order by c.name) from public.cafes c where c.id = any (b.cafe_ids)),
               'attended', b.attended,
               'yours', exists (select 1 from public.community_members x
                                 where x.community_id = m.id and x.user_id = v_viewer)
             ) order by b.rank)
        from (
          select t.community_id, t.rank, t.attended, t.events, t.cafe_ids
            from private.community_totals(v_season.city, v_season.starts_at, v_season.ends_at) t
           where v_season.closed_at is null
          union all
          select r.community_id, r.rank, r.attended, r.events, r.cafe_ids
            from public.community_season_results r
           where r.season_id = v_season.id and v_season.closed_at is not null
        ) b
        join public.communities m on m.id = b.community_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The sample world (D105). Neither is part of sample_load: call both after it, or on a world that is
-- already loaded. A second call changes nothing. Unload takes away what they make, because the posts
-- go with their authors and the events are on record.
-- ---------------------------------------------------------------------------

-- One or two announcements in each sample community, by the people who run it, from the days before
-- today, so that today's can still be posted. The newest is about the next event if there is one.
create function private.sample_announcements(p_seed integer default 1)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  -- One about the next event for each kind of community, then one for any of them.
  c_next constant jsonb := '{
    "Books": "Our next evening is on the page. Bring whatever you are reading, finished or not.",
    "Running": "Our next meeting is on the page. The pace is easy and nobody runs alone.",
    "Games": "Our next evening is on the page. Come alone or bring a friend, there is a seat at every table.",
    "Writing": "Our next evening is on the page. Bring a page of something new, or just come and listen.",
    "Poetry": "Our next evening is on the page. Bring a poem you like, your own or someone else''s."}';
  c_any constant text[] := array[
    'Thank you to everyone who came last time. It was good to see so many new faces.',
    'We are planning the next few evenings. Tell us in person which days suit you best.',
    'A few of you asked if you can come alone. Yes, most people do the first time.',
    'We will start on time from now on, so please come ten minutes early to find a seat.'];
  v_today date := (now() at time zone c_tz)::date;
  v_added integer;
begin
  perform private.sample_ready(p_seed);
  insert into public.announcements (id, community_id, author_id, text, event_id, created_at)
  select private.sample_uuid('announcement/' || m.id || '/' || t.i), m.id, w.user_id,
         case when t.i = 1 then c_next ->> m.tag
              else c_any[1 + floor(private.sample_rand(p_seed, 'news/' || s.n) * 4)::integer] end,
         case when t.i = 1 then (
           select e.id from public.events e
            where e.community_id = m.id and e.status = 'confirmed' and e.starts_at > now()
            order by e.starts_at, e.id limit 1) end,
         w.at
    from private.sample_rows s
    join public.communities m on m.id = s.id
    cross join generate_series(1, 2) t(i)
    cross join lateral (
      -- The first is by the organiser, the second by a co-host if there is one.
      select r.user_id, r.created_at,
             private.sample_at(v_today - case t.i when 1 then 1 else 8 end
               - floor(private.sample_rand(p_seed, 'news day/' || s.n || '/' || t.i) * 5)::integer,
               600 + floor(private.sample_rand(p_seed, 'news time/' || s.n || '/' || t.i) * 600)) as planned
        from public.community_roles r
        join private.sample_rows p on p.kind = 'user' and p.id = r.user_id
       where r.community_id = m.id
       order by (r.role = 'organiser') = (t.i = 1) desc, r.created_at, r.user_id
       limit 1
    ) p
    -- Nobody posts before they run the community; the newest then waits until they do.
    cross join lateral (
      select p.user_id, case when t.i = 1 then greatest(p.planned, p.created_at + interval '1 hour') else p.planned end as at
    ) w
   where s.kind = 'community'
     and w.at > p.created_at and w.at < private.sample_at(v_today, 0)
  on conflict (id) do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end;
$$;

-- An event with attendances in last month and in this month, for each sample community that has none
-- there yet, so that both boards have something on them. Those who came are people who had never been
-- to a café of that brand, as in sample_extra_visit, so no card, reward or first visit changes; every
-- visit earns what a real one does. A season the loader closed is worked out again; one that closed
-- by itself is left alone.
create function private.sample_community_board(p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_this timestamp := date_trunc('month', now() at time zone c_tz);
  v_today date := (now() at time zone c_tz)::date;
  v_month timestamp;
  v_first date;
  v_days integer;
  v_key text;
  v_event public.events;
  v_cafe public.cafes;
  v_brand public.brands;
  v_season uuid;
  v_staff uuid;
  v_came integer;
  v_redo uuid[] := '{}';
  v_events integer := 0;
  v_attended integer := 0;
  r record;
  h record;
  p record;
begin
  perform private.sample_ready(p_seed);
  foreach v_month in array array[v_this - interval '1 month', v_this] loop
    v_first := v_month::date;
    -- Days in the month that are over.
    v_days := least((v_month + interval '1 month')::date, v_today) - v_first;
    continue when v_days < 1;

    for r in
      select s.n, m.id, m.tag
        from private.sample_rows s join public.communities m on m.id = s.id
       where s.kind = 'community'
         and exists (select 1 from public.community_roles o where o.community_id = m.id)
         and not exists (
           select 1 from public.event_attendance a join public.events e on e.id = a.event_id
            where e.community_id = m.id and a.created_at >= v_month at time zone c_tz
              and a.created_at < (v_month + interval '1 month') at time zone c_tz)
       order by s.n
    loop
      v_key := r.n || '/' || v_first;
      v_event.id := private.sample_uuid('event/' || r.id || '/' || v_first);
      continue when exists (select 1 from public.events e where e.id = v_event.id);

      -- A café and a day: open for two hours that evening if any is, and one that already had guests.
      select k.id, t.day, t.start into h
        from (
          select c.id, c.hours, c.created_at, x.n,
                 (select min(v.created_at) from public.visits v where v.cafe_id = c.id) as first_at
            from private.sample_rows x join public.cafes c on c.id = x.id
           where x.kind = 'cafe' and c.status = 'live'
             and x.n <= (select count(*) - count(*) / 5 from private.sample_rows q where q.kind = 'cafe')
        ) k
        cross join generate_series(1, 4) j(j)
        cross join lateral (
          select v_first + floor(private.sample_rand(p_seed, 'board day/' || v_key || '/' || k.n || '/' || j.j) * v_days)::integer as day
        ) d
        cross join lateral (select private.sample_day_hours(k.hours, d.day) as o) o
        cross join lateral (
          select d.day, case when o.o[1] <= 1080 and o.o[2] >= 1200 then 1080 else ((o.o[1] + 59) / 60) * 60 end as start
        ) t
       where k.first_at is not null and o.o is not null and o.o[2] >= t.start + 120 and t.start + 120 <= 1440
         and private.sample_at(t.day, t.start - 30) >= greatest(k.first_at, k.created_at, v_month at time zone c_tz)
         and private.sample_at(t.day, t.start + 120) < least(now(), (v_month + interval '1 month') at time zone c_tz)
       order by t.start = 1080 desc, private.sample_rand(p_seed, 'board host/' || v_key || '/' || k.n || '/' || j.j), k.n, j.j
       limit 1;
      continue when not found;

      select c.* into v_cafe from public.cafes c where c.id = h.id;
      select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;
      v_season := private.sample_season_at(v_cafe.city, private.sample_at(h.day, h.start));
      if (select s.closed_at from public.seasons s where s.id = v_season) is not null then
        continue when not exists (select 1 from private.sample_rows x where x.kind = 'closed' and x.id = v_season);
        v_redo := v_redo || v_season;
      end if;

      select s.id into v_staff
        from public.cafe_staff s join private.sample_rows x on x.kind = 'staff' and x.id = s.id
       where s.cafe_id = v_cafe.id and s.role = 'barista' and s.removed_at is null
       order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || h.day), s.id
       limit 1;
      continue when not found;

      insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, created_at)
      values (v_event.id, r.id, v_cafe.id,
              case r.tag when 'Books' then 'Reading by the window' when 'Running' then 'Morning route, evening coffee'
                         when 'Poetry' then 'Two poems each' when 'Writing' then 'One page each'
                         else 'Quick games evening' end,
              'An easy evening at the café. New people are welcome.',
              private.sample_at(h.day, h.start), private.sample_at(h.day, h.start + 120), 24, 'confirmed',
              private.sample_at(h.day, h.start) - interval '7 days')
      returning * into v_event;
      insert into private.sample_rows (kind, id, n) values ('event', v_event.id, r.n * 10 + 8)
      on conflict (kind, id) do nothing;
      v_events := v_events + 1;
      update public.communities m set created_at = v_event.created_at - interval '1 day'
       where m.id = r.id and m.created_at > v_event.created_at - interval '1 day';

      -- Three to fourteen came, and two more had said yes.
      v_came := 3 + floor(private.sample_rand(p_seed, 'board size/' || v_key) * 12)::integer;
      for p in
        select w.id, w.n, row_number() over (order by w.member desc, w.x, w.n) as place,
               date_trunc('second', v_event.starts_at
                 + (private.sample_rand(p_seed, 'board came/' || v_key || '/' || w.n) * 70 - 25) * interval '1 minute') as at,
               v_event.starts_at - (1 + private.sample_rand(p_seed, 'board said/' || v_key || '/' || w.n) * 5) * interval '1 day' as said,
               private.sample_rand(p_seed, 'board round/' || v_key || '/' || w.n) as drinks
          from (
            select s.id, s.n, exists (select 1 from public.community_members m where m.community_id = r.id and m.user_id = s.id) as member,
                   private.sample_rand(p_seed, 'board who/' || v_key || '/' || s.n) as x
              from private.sample_rows s
             where s.kind = 'user' and s.n between 19 and 135
               and not private.is_brand_staff(s.id, v_brand.id)
               and not exists (select 1 from public.visits v join public.cafes c on c.id = v.cafe_id
                                where v.user_id = s.id and c.brand_id = v_brand.id)
               and not exists (select 1 from public.visits v
                                where v.user_id = s.id and v.created_at between v_event.starts_at - interval '1 hour'
                                                                            and v_event.ends_at + interval '1 hour')
               and not exists (select 1 from public.event_rsvps o join public.events e on e.id = o.event_id
                                where o.user_id = s.id and o.status = 'going'
                                  and e.starts_at < v_event.ends_at and e.ends_at > v_event.starts_at)
          ) w
         order by place
         limit v_came + 2
      loop
        -- An account is older than its first answer.
        update public.users u set created_at = p.said - interval '5 minutes', show_name_asked = true
         where u.id = p.id and u.created_at > p.said - interval '5 minutes';
        update public.users u set show_name_asked = true where u.id = p.id and not u.show_name_asked;
        update auth.users a set created_at = u.created_at, phone_confirmed_at = u.created_at
          from public.users u where u.id = p.id and a.id = u.id and a.created_at > u.created_at;

        insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
        values (v_event.id, p.id, 'going', p.said, p.said);
        if p.place <= v_came then
          perform private.sample_visit(private.sample_uuid('visit/' || v_event.id || '/' || p.n), v_cafe, v_brand,
            v_staff, p.id, case when p.drinks < 0.35 then 0 when p.drinks < 0.85 then 1 else 2 end, p.at, v_event.id);
          v_attended := v_attended + 1;
        end if;
      end loop;
    end loop;
  end loop;

  perform private.sample_reclose(v_redo);
  return jsonb_build_object('events', v_events, 'attended', v_attended);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.community_as_organiser(uuid, boolean) from public, anon, authenticated;
revoke all on function private.next_announcement_at(uuid) from public, anon, authenticated;
revoke all on function private.message_due(public.events, timestamptz) from public, anon, authenticated;
revoke all on function private.community_totals(text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.freeze_community_board(uuid) from public, anon, authenticated;
revoke all on function private.seasons_community_results() from public, anon, authenticated;
revoke all on function private.sample_announcements(integer) from public, anon, authenticated;
revoke all on function private.sample_community_board(integer) from public, anon, authenticated;

revoke all on function public.edit_community_page(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.announcement_reach(uuid) from public, anon, authenticated;
revoke all on function public.post_announcement(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.delete_announcement(uuid) from public, anon, authenticated;
revoke all on function public.community_announcements(uuid) from public, anon, authenticated;
revoke all on function public.community_board(text, text) from public, anon, authenticated;
grant execute on function public.edit_community_page(uuid, text, text, text) to authenticated;
grant execute on function public.announcement_reach(uuid) to authenticated;
grant execute on function public.post_announcement(uuid, text, uuid) to authenticated;
grant execute on function public.delete_announcement(uuid) to authenticated;
grant execute on function public.community_announcements(uuid) to authenticated;
grant execute on function public.community_board(text, text) to authenticated;
