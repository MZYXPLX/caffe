-- Following a community (12.3, 12.8), and the two alerts of 12.9 for its members and followers.
--
-- A follower hears about new events and announcements and does not count as a member. Nobody is both. Joining is
-- still a row of one's own in community_members, as in the app versions people have now.
--
-- Refusals: 42501 with nobody signed in. With the word in DETAIL: P0002 not_found (also a community the team has hidden),
-- CF211 organiser (whoever runs it cannot leave), CF212 not_in (no alerts without following or joining), and
-- CF122 day (60 follows in 24 hours).

create table public.community_followers (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index community_followers_user_id_idx on public.community_followers (user_id);
comment on table public.community_followers is
  'Who follows a community without being a member. Private: a person reads their own rows, and organisers a number.';

-- Only what differs from the start: no row means that both are on.
create table public.community_alerts (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  events boolean not null default true,
  announcements boolean not null default true,
  primary key (community_id, user_id)
);
create index community_alerts_user_id_idx on public.community_alerts (user_id);
comment on table public.community_alerts is
  'What a member or follower does not want to hear of. Off is off everywhere: no notice in the app and no push.';

alter table public.community_followers enable row level security;
alter table public.community_alerts enable row level security;
revoke all on table public.community_followers, public.community_alerts from public, anon, authenticated;
grant select on table public.community_followers, public.community_alerts to authenticated;
grant all on table public.community_followers, public.community_alerts to service_role;
create policy "community_followers: read own"
  on public.community_followers for select to authenticated using (user_id = (select auth.uid()));
create policy "community_alerts: read own"
  on public.community_alerts for select to authenticated using (user_id = (select auth.uid()));

create trigger limit_per_day before insert on public.community_followers
  for each row execute function private.limit_per_day('follows_day', '60');

-- ---------------------------------------------------------------------------
-- A member is not also a follower
-- ---------------------------------------------------------------------------

-- Joining and following at the same moment take turns: both lock the person first.
create function private.member_turn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.users u where u.id = new.user_id for no key update;
  return new;
end;
$$;
create trigger member_turn before insert on public.community_members
  for each row execute function private.member_turn();

create function private.member_not_follower()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.community_followers f where f.community_id = new.community_id and f.user_id = new.user_id;
  return null;
end;
$$;
create trigger member_not_follower after insert on public.community_members
  for each row execute function private.member_not_follower();

-- Whoever joins from following keeps the alerts as they were (12.8). Whoever goes starts again with both on.
create function private.forget_alerts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.community_alerts a
   where a.community_id = old.community_id and a.user_id = old.user_id
     and not exists (select 1 from public.community_members m
                      where m.community_id = old.community_id and m.user_id = old.user_id)
     and not exists (select 1 from public.community_followers f
                      where f.community_id = old.community_id and f.user_id = old.user_id);
  return null;
end;
$$;
create trigger forget_alerts after delete on public.community_members
  for each row execute function private.forget_alerts();
create trigger forget_alerts after delete on public.community_followers
  for each row execute function private.forget_alerts();

-- ---------------------------------------------------------------------------
-- What the app calls
-- ---------------------------------------------------------------------------

-- The community, for somebody who may open its page. One the team has hidden is not there.
create function private.open_community(p_community_id uuid)
returns public.communities
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_community public.communities;
begin
  select c.* into v_community from public.communities c where c.id = p_community_id and c.hidden_at is null;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such community');
  end if;
  return v_community;
end;
$$;

-- Where the person stands with it: none, member or follower, with their alerts.
create function private.community_standing(p_community_id uuid, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', case when exists (select 1 from public.community_members m
                               where m.community_id = p_community_id and m.user_id = p_user) then 'member'
                 when exists (select 1 from public.community_followers f
                               where f.community_id = p_community_id and f.user_id = p_user) then 'follower'
                 else 'none' end,
    'events', coalesce((select a.events from public.community_alerts a
                         where a.community_id = p_community_id and a.user_id = p_user), true),
    'announcements', coalesce((select a.announcements from public.community_alerts a
                                where a.community_id = p_community_id and a.user_id = p_user), true))
$$;

-- For a member it changes nothing.
create function public.follow_community(p_community_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  perform private.open_community(p_community_id);
  if not exists (select 1 from public.community_members m
                  where m.community_id = p_community_id and m.user_id = v_user)
     -- The limit counts new follows, not a second tap.
     and not exists (select 1 from public.community_followers f
                      where f.community_id = p_community_id and f.user_id = v_user) then
    insert into public.community_followers (community_id, user_id) values (p_community_id, v_user);
  end if;
  return private.community_standing(p_community_id, v_user);
end;
$$;

-- Leave, or stop following. It works for a community the team has hidden too, and a second time.
create function public.leave_community(p_community_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  if exists (select 1 from public.community_roles r
              where r.community_id = p_community_id and r.user_id = v_user) then
    perform private.refuse_event('CF211', 'organiser', 'whoever runs a community cannot leave it');
  end if;
  delete from public.community_members m where m.community_id = p_community_id and m.user_id = v_user;
  delete from public.community_followers f where f.community_id = p_community_id and f.user_id = v_user;
  return private.community_standing(p_community_id, v_user);
end;
$$;

-- Null leaves one as it is.
create function public.set_community_alerts(
  p_community_id uuid, p_events boolean default null, p_announcements boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  perform private.open_community(p_community_id);
  if private.community_standing(p_community_id, v_user) ->> 'kind' = 'none' then
    perform private.refuse_event('CF212', 'not_in', 'join or follow it first');
  end if;
  insert into public.community_alerts as a (community_id, user_id, events, announcements)
  values (p_community_id, v_user, coalesce(p_events, true), coalesce(p_announcements, true))
  on conflict (community_id, user_id) do update
    set events = coalesce(p_events, a.events), announcements = coalesce(p_announcements, a.announcements);
  return private.community_standing(p_community_id, v_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who hears of what
-- ---------------------------------------------------------------------------

-- The members and followers who have not switched this off: 'events' or 'announcements'.
create function private.community_hearers(p_community_id uuid, p_what text)
returns table (user_id uuid, member boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select x.user_id, x.member
    from (select m.user_id, true as member from public.community_members m where m.community_id = p_community_id
          union all
          select f.user_id, false from public.community_followers f where f.community_id = p_community_id) x
   where not exists (select 1 from public.community_alerts a
                      where a.community_id = p_community_id and a.user_id = x.user_id
                        and not case p_what when 'events' then a.events else a.announcements end)
$$;

create function private.followers_reached(p_community_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from private.community_hearers(p_community_id, 'announcements') h where not h.member
$$;

-- As in 20261230140000_event_notices.sql, with the followers and without whoever switched it off.
create or replace function private.tell_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The café said yes: who hears of the community's events. Its organisers hear it from private.tell_event_answer.
  perform private.tell(m.user_id, 'community', c.name || ' has a new event',
    case a.access when 'full' then e.title || ', ' || private.when_text(e.starts_at) || ', in ' || k.area || '.'
      else private.where_locked(v) end,
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'new_event:' || e.run,
    p_push_body => case a.access when 'full' then e.title || ', ' || private.when_text(e.starts_at) || '.'
      else private.shown_title(v, a.access) || ', ' || private.day_text(e.starts_at) || '.' end)
    from (
      select distinct on (coalesce(n.series_id, n.id)) n.*, coalesce(n.series_id, n.id) as run
        from new_rows n join old_rows o on o.id = n.id
       where o.status = 'requested' and n.status = 'confirmed'
       order by coalesce(n.series_id, n.id), n.starts_at, n.id
    ) e
    join public.communities c on c.id = e.community_id
    join public.cafes k on k.id = e.cafe_id
    cross join lateral private.community_hearers(e.community_id, 'events') m
    join public.events v on v.id = e.id
    cross join lateral (select private.event_access(m.user_id, v) as access) a
   where a.access <> 'none' and not exists (select 1 from public.community_roles r
                      where r.community_id = e.community_id and r.user_id = m.user_id);

  -- A new time or café: everyone going, waiting or asking. Organisers hear the café's answer.
  perform private.tell(p.user_id, 'event', private.shown_title(v, a.access) || ' has moved',
    case a.access when 'full' then 'It is now ' || private.when_text(n.starts_at) || ' at ' || k.name || '.'
        else 'It is now ' || private.day_text(n.starts_at) || ', in ' || private.shown_area(v, a.access) || '. Verify to see where.' end
      || case p.status when 'going' then ' You keep your place.' else '' end,
    jsonb_build_object('screen', 'event', 'eventId', n.id),
    'moved:' || n.id || ':' || private.epoch(clock_timestamp()),
    p_push_body => 'It is now ' || case a.access when 'full' then private.when_text(n.starts_at)
        else private.day_text(n.starts_at) end || '.'
      || case when n.cafe_id is distinct from o.cafe_id then ' The café has changed.' else '' end
      || case p.status when 'going' then ' You keep your place.' else '' end)
    from new_rows n
    join old_rows o on o.id = n.id
    join public.cafes k on k.id = n.cafe_id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
    join public.events v on v.id = n.id
    cross join lateral (select private.event_access(p.user_id, v) as access) a
   where a.access <> 'none' and o.status = 'confirmed' and n.status = 'confirmed' and n.ends_at > now()
     and (n.cafe_id, n.starts_at, n.ends_at) is distinct from (o.cafe_id, o.starts_at, o.ends_at)
     and not exists (select 1 from public.community_roles r
                      where r.community_id = n.community_id and r.user_id = p.user_id);

  -- What the organiser wrote can name the café. Also when the team hides the community, with its events.
  perform private.tell(p.user_id, 'event', private.shown_title(v, a.access) || ' is cancelled',
    coalesce(case a.access when 'full' then nullif(btrim(n.cancel_reason), '') end, 'The organisers cancelled this event.'),
    jsonb_build_object('screen', 'event', 'eventId', n.id), 'cancelled:' || n.id,
    p_push_body => 'The organisers cancelled this event.')
    from new_rows n
    join old_rows o on o.id = n.id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
    join public.events v on v.id = n.id
    cross join lateral (select private.audience_access(p.user_id, v) as access) a
   where a.access <> 'none' and o.status = 'confirmed' and n.status = 'cancelled' and n.ends_at > now()
     and p.user_id is distinct from n.cancelled_by;
  return null;
end;
$$;

create or replace function private.tell_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n where n.source_key = 'announcement:' || old.id;
  elsif tg_op = 'UPDATE' then
    if new.deleted_at is not null then
      delete from public.notifications n where n.source_key = 'announcement:' || old.id;
    end if;
  elsif new.deleted_at is null then
    perform private.tell(m.user_id, 'community', 'An announcement from ' || c.name,
      case when private.announcement_hidden(m.user_id, new) then 'It says where an event is. Verify to read it.' else new.text end,
      case when new.event_id is null then jsonb_build_object('screen', 'community', 'communityId', c.id)
        else jsonb_build_object('screen', 'event', 'eventId', new.event_id) end,
      'announcement:' || new.id, new.created_at)
      from public.communities c
      cross join lateral private.community_hearers(c.id, 'announcements') m
     where c.id = new.community_id and c.hidden_at is null and m.user_id <> new.author_id
       and private.announcement_there(m.user_id, new);
  end if;
  return null;
end;
$$;

-- As in 20261223140000_community_news_board.sql, with the followers the next one reaches.
create or replace function public.announcement_reach(p_community_id uuid)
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
    'followers', private.followers_reached(p_community_id),
    'next_at', private.next_announcement_at(p_community_id),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'what', d.what) order by e.starts_at, e.id)
        from public.events e
        cross join lateral private.message_due(e, clock_timestamp()) d(what)
       where e.community_id = p_community_id and d.what is not null
    ), '[]'::jsonb));
end;
$$;

-- As in 20270112100000_words_everywhere.sql, with the followers.
create or replace function public.post_announcement(p_community_id uuid, p_text text, p_event_id uuid default null)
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
  perform private.check_words(v_text);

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

  return jsonb_build_object('id', v_id, 'members', public.member_count(v_community),
    'followers', private.followers_reached(p_community_id),
    'warnings', private.text_warnings(p_community_id, v_text, null, p_event_id));
end;
$$;

revoke all on function
  private.member_turn(), private.member_not_follower(), private.forget_alerts(), private.open_community(uuid),
  private.community_standing(uuid, uuid), private.community_hearers(uuid, text), private.followers_reached(uuid)
  from public, anon, authenticated;
revoke all on function
  public.follow_community(uuid), public.leave_community(uuid), public.set_community_alerts(uuid, boolean, boolean)
  from public, anon, authenticated;
grant execute on function
  public.follow_community(uuid), public.leave_community(uuid), public.set_community_alerts(uuid, boolean, boolean)
  to authenticated;
