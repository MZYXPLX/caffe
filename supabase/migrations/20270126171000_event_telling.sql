-- What people are told about an event: the notices, their pushes and the announcements. docs/contracts/posting-events.md, "Who is
-- told", and docs/contracts/pushes.md, "Locked screen".

-- ---------------------------------------------------------------------------
-- 1. A locked screen
-- ---------------------------------------------------------------------------
-- What stands for a title starts with a capital only where the sentence does: "You are going to an event by Margin Notes".
create function private.in_sentence(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_text, '(?<=[a-z:,] )An event by ', 'an event by ', 'g')
$$;

-- As in 20270126130000_event_words.sql, with two things more. Where a push repeats the list and is about an event, it calls it
-- what somebody would read who may not know where it is: anybody can read a locked screen. What is given for the push is sent
-- as it is given, and an empty title for it means that this one is for the list only.
create or replace function private.tell(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_target jsonb, p_key text, p_at timestamptz default now(),
  p_push_title text default null, p_push_body text default null, p_about uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_words private.push_words;
  v_title text;
  v_locked text;
begin
  if p_at is null or p_at <= now() - interval '1 day'
     or current_setting('commotion.tell_nobody', true) is not distinct from 'on'
     or (p_about is not null and private.kept_apart(p_user_id, p_about)) then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, target, source_key, created_at)
  select u.id, p_kind, private.in_sentence(p_title), private.in_sentence(p_body), p_target, p_key, p_at
    from public.users u
   where u.id = p_user_id
  on conflict (user_id, source_key) do nothing
  returning id into v_id;
  if v_id is null then
    return;
  end if;

  if p_push_title = '' then
    return;
  end if;

  select w.* into v_words from private.push_words w where w.key_start = split_part(p_key, ':', 1);
  begin
    if p_target ->> 'eventId' ~ '^[0-9a-f-]{36}$' then
      select e.title, private.shown_title(e, 'locked') into v_title, v_locked
        from public.events e where e.id = (p_target ->> 'eventId')::uuid;
      if v_locked <> v_title then
        p_title := replace(p_title, v_title, v_locked);
        p_body := replace(p_body, v_title, v_locked);
      end if;
    end if;
    p_push_title := coalesce(p_push_title, v_words.push_title, p_title);
    p_push_body := coalesce(p_push_body, v_words.push_body, p_body);
    perform private.queue_push(p_user_id, p_kind, private.in_sentence(p_push_title), private.in_sentence(p_push_body),
      p_target, 'n' || v_id, p_about, v_id, p_at);
  exception when others then
    -- A push never stops a punch, a place or a reward.
    raise warning 'a push was not queued: % %', sqlstate, sqlerrm;
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. A new event, one that moved, one that is cancelled
-- ---------------------------------------------------------------------------
-- As in 20270115100000_community_follows.sql, with two things more. The other hosts hear it too where nobody had to answer:
-- a café that answers is how they hear it otherwise (private.tell_event_answer). And who cancelled is said as it was.
create or replace function private.tell_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by constant uuid := (select auth.uid());
begin
  -- It is on: who hears of the community's events, once for a run.
  perform private.tell(m.user_id, 'community', c.name || ' has a new event',
    case a.access when 'full' then e.title || ', ' || private.when_text(e.starts_at) || ', in ' || k.area || '.'
      else private.where_locked(v) end,
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'new_event:' || e.run,
    p_push_body => private.shown_title(v, 'locked') || ', '
      || case a.access when 'full' then private.when_text(e.starts_at) else private.day_text(e.starts_at) end || '.')
    from (
      select distinct on (coalesce(n.series_id, n.id)) n.*, coalesce(n.series_id, n.id) as run
        from new_rows n join old_rows o on o.id = n.id
       where o.status = 'requested' and n.status = 'confirmed'
       order by coalesce(n.series_id, n.id), n.starts_at, n.id
    ) e
    join public.communities c on c.id = e.community_id
    join public.cafes k on k.id = e.cafe_id
    cross join lateral (
      select h.user_id from private.community_hearers(e.community_id, 'events') h
       where not exists (select 1 from public.community_roles r where r.community_id = e.community_id and r.user_id = h.user_id)
      union all
      select r.user_id from public.community_roles r
       where r.community_id = e.community_id and not e.asked and r.user_id is distinct from v_by
    ) m
    join public.events v on v.id = e.id
    cross join lateral (select private.event_access(m.user_id, v) as access) a
   where a.access <> 'none';

  -- A new time or café: everyone going, waiting or asking.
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
    cross join lateral (
      select x.user_id, x.status::text as status from public.event_rsvps x
       where x.event_id = n.id and x.status in ('going', 'waitlist', 'pending')
         and not exists (select 1 from public.community_roles r where r.community_id = n.community_id and r.user_id = x.user_id)
      union all
      select r.user_id, 'host' from public.community_roles r
       where r.community_id = n.community_id and not n.asked and r.user_id is distinct from v_by
    ) p
    join public.events v on v.id = n.id
    cross join lateral (select private.event_access(p.user_id, v) as access) a
   where a.access <> 'none' and o.status = 'confirmed' and n.status = 'confirmed' and n.ends_at > now()
     and (n.cafe_id, n.starts_at, n.ends_at) is distinct from (o.cafe_id, o.starts_at, o.ends_at);

  -- What an organiser wrote can name the café. Why the team did it is for the hosts (team_cancel_event).
  perform private.tell(p.user_id, 'event', private.shown_title(v, a.access) || ' is cancelled',
    coalesce(case when a.access = 'full' and t.event_id is null then nullif(btrim(n.cancel_reason), '') end, b.words),
    jsonb_build_object('screen', 'event', 'eventId', n.id), 'cancelled:' || n.id, p_push_body => b.words)
    from new_rows n
    join old_rows o on o.id = n.id
    left join private.team_cancellations t on t.event_id = n.id
    cross join lateral (select case when t.event_id is null then 'The organisers' else 'Commotion' end || ' cancelled this event.' as words) b
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
    join public.events v on v.id = n.id
    cross join lateral (select private.audience_access(p.user_id, v) as access) a
   where a.access <> 'none' and o.status = 'confirmed' and n.status = 'cancelled' and n.ends_at > now()
     and p.user_id is distinct from n.cancelled_by;
  return null;
end;
$$;

-- As in 20270126110000_move_event.sql, and only for who may know the time and the café: they are what this notice says. Its
-- push says them too, to somebody who is on the way (private.event_notice_stands looks once more before it goes out).
create or replace function private.tell_events_soon()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(p.user_id, 'event', w.soon, 'You have a place at ' || e.title || '.',
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'event_soon:' || e.id,
    p_push_title => w.soon, p_push_body => 'You have a place at ' || private.shown_title(e, 'locked') || '.')
    from public.events e
    join public.communities m on m.id = e.community_id
    join public.cafes c on c.id = e.cafe_id
    join public.event_rsvps p on p.event_id = e.id and p.status = 'going'
    cross join lateral (
      select m.name || ' at ' || c.name || ', ' || split_part(private.when_text(e.starts_at), ', ', 2) as soon) w
   where e.status = 'confirmed' and e.starts_at > now() and e.starts_at <= now() + interval '3 hours'
     and private.event_access(p.user_id, e) = 'full'
     and p.updated_at <= e.starts_at - interval '3 hours'
     and not exists (select 1 from public.notifications n
                      where n.user_id = p.user_id and n.source_key = 'event_soon:' || e.id)
$$;

-- ---------------------------------------------------------------------------
-- 3. What leaves the list of somebody who is not verified any more
-- ---------------------------------------------------------------------------
-- As in 20261230140000_event_notices.sql, with what a host was told: requests to join, walk-ins and why the team cancelled.
create or replace function private.forget_event_notices(p_user uuid)
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.notifications n
     where (p_user is null or n.user_id = p_user)
       and (
         exists (
           select 1 from public.events e
            where n.target ->> 'eventId' = e.id::text
              and case private.audience_access(n.user_id, e)
                    when 'none' then n.target ->> 'screen' = 'event' and n.kind <> 'walk_in'
                    when 'locked' then split_part(n.source_key, ':', 1) in ('new_event', 'moved', 'answer', 'event_soon')
                                       or private.event_gives_away(e, n.title || ' | ' || n.body)
                    else false end)
         or (split_part(n.source_key, ':', 1) in ('cafe_answer', 'lapsed', 'team_cancelled') and not private.is_verified(n.user_id))
         or (split_part(n.source_key, ':', 1) = 'announcement' and exists (
           select 1 from public.announcements a
            where n.source_key = 'announcement:' || a.id
              and (private.announcement_hidden(n.user_id, a) or not private.announcement_there(n.user_id, a)))))
    returning 1
  )
  select count(*)::integer from gone
$$;

-- ---------------------------------------------------------------------------
-- 4. Announcements
-- ---------------------------------------------------------------------------
-- As in 20270126140000_event_day.sql, with more of the ways people write a time: "doors 7", "7-9", "7ish", "7 baje", "1900 hrs".
-- The app has the same ones in src/data/eventDay.ts.
create or replace function private.says_time(p_text text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_text constant text := lower(normalize(coalesce(p_text, ''), nfkc));
begin
  return v_text ~ '(^|[^0-9a-z])([01]?[0-9]|2[0-3])([:.][0-5][0-9])? ?(am|pm|a\.m|p\.m|o.?clock|ish|baje|bajay|h)([^a-z]|$)'
      or v_text ~ '(^|[^0-9:.])([01]?[0-9]|2[0-3]):[0-5][0-9]([^0-9]|$)'
      or v_text ~ '(^|[^0-9])([01][0-9]|2[0-3])[0-5][0-9] ?(h|hrs|hours)([^a-z]|$)'
      or v_text ~ '(^|[^a-z])(at|from|by|until|till|around|after|before|doors|starts?|starting|begins?|@) ?([01]?[0-9]|2[0-3])([:.][0-5][0-9])?([^0-9a-z]|$)'
      -- "7 to 9", and not "chapters 7 to 9".
      or regexp_replace(v_text, '\m(chapters?|pages?|parts?|verses?|volumes?|levels?|rounds?|ages?|aged) [0-9]+ ?(-|–|to) ?[0-9]+', '', 'g')
         ~ '(^|[^0-9a-z])([01]?[0-9]|2[0-3]) ?(-|–|to) ?([01]?[0-9]|2[0-3])([^0-9a-z]|$)'
      or v_text ~ '\m(at|from|by|until|till|around|after|before|doors|starts?|starting|begins?) (half past |quarter (past|to) )?(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\M'
      or v_text ~ '\m(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (fifteen|thirty|forty.?five)\M'
      or v_text ~ '\m(noon|midday|midnight)\M'
      or v_text ~ 'بجے';
end;
$$;

-- As in 20270126140000_event_day.sql. Also a café that is asked to take over one of the community's events. And who wrote a
-- text reads it back as it is.
create or replace function private.announcement_hidden(p_user uuid, p_announcement public.announcements)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not private.is_verified(p_user) and not coalesce(p_announcement.author_id = p_user, false) and (
    (p_announcement.event_id is not null and private.says_time(p_announcement.text))
    or exists (
      select 1
        from (
          select e.cafe_id from public.events e where e.community_id = p_announcement.community_id
          union
          select q.cafe_id from public.events e join public.event_requests q on q.event_id = e.id and q.status = 'open'
           where e.community_id = p_announcement.community_id
        ) k
       where private.gives_away(p_announcement.text, k.cafe_id)))
$$;

-- ---------------------------------------------------------------------------
-- 5. A café's answer, a walk-in, a request to join, and what the team tells a community
-- ---------------------------------------------------------------------------
-- As in 20270115100000_community_follows.sql. The push has the café's name as the list has it. A host who may not know which café it
-- is reads the answer in the list only.
create or replace function private.tell_event_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'organiser',
    case a.access when 'full' then k.name else 'The café' end || w.answered || private.shown_title(e, a.access),
    case
      when new.kind = 'new' and new.status = 'accepted' then 'It is on your community''s page now.'
      when new.kind = 'new' then case when new.reason is null then 'The café gave no reason.'
        when a.access = 'full' then new.reason else 'Verify to read why.' end
      when new.status = 'accepted' then 'The new time is ' || private.when_text(new.starts_at) || '.'
      else 'The event stays as it was.'
    end,
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'cafe_answer', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)),
    p_push_title => case a.access when 'full' then k.name || w.answered || private.shown_title(e, 'locked') else '' end,
    p_push_body => case when new.kind = 'new' and new.status <> 'accepted' then 'Open the app to see why.' end)
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
    cross join lateral (select private.event_access(r.user_id, e) as access) a
    cross join lateral (select case new.status when 'accepted' then ' accepted ' else ' declined ' end as answered) w
   where e.id = new.event_id
     and r.user_id is distinct from (select f.user_id from public.cafe_staff f where f.id = new.answered_by);
  return null;
end;
$$;

create or replace function private.tell_event_lapsed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'organiser', 'The request for ' || private.shown_title(e, a.access) || ' has lapsed',
    case a.access when 'full' then k.name else 'The café' end || ' did not answer in time. Try another time or another café.',
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'lapsed', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)),
    new.answer_by,
    p_push_title => case a.access when 'full' then 'The request for ' || private.shown_title(e, 'locked') || ' has lapsed' else '' end,
    p_push_body => k.name || ' did not answer in time.')
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
    cross join lateral (select private.event_access(r.user_id, e) as access) a
   where e.id = new.event_id;
  return null;
end;
$$;

-- A push that names a café is looked at once more when it goes out: a place given back, an event cancelled, a host who is not
-- one any more or not verified any more, and it stays here. As private.friend_notice_stands does for a hangout.
create function private.event_notice_stands(p_user uuid, p_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_what constant text := split_part(p_key, ':', 1);
  v_id uuid;
begin
  if v_what is null or v_what not in ('event_soon', 'cafe_answer', 'lapsed') then
    return true;
  end if;
  v_id := split_part(p_key, ':', 2)::uuid;
  if v_what = 'event_soon' then
    return exists (
      select 1 from public.events e join public.event_rsvps r on r.event_id = e.id and r.user_id = p_user and r.status = 'going'
       where e.id = v_id and e.status = 'confirmed' and private.event_access(p_user, e) = 'full');
  end if;
  -- The key of an answer has the event, or the run.
  return exists (
    select 1 from public.events e join public.community_roles r on r.community_id = e.community_id and r.user_id = p_user
     where (e.id = v_id or e.series_id = v_id) and e.status <> 'cancelled' and private.event_access(p_user, e) = 'full');
end;
$$;

-- As in 20270105140000_paid_places.sql. It opens the hosts' page of the event, and who it is stands in the list only.
create or replace function private.tell_walk_in(p_event public.events, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The organisers hear it even from somebody they blocked, without saying who.
  perform private.tell(r.user_id, 'walk_in',
    case when private.kept_apart(r.user_id, p_user) then 'Someone' else private.first_name(p_user) end || ' is walking in',
    private.shown_title(p_event, private.event_access(r.user_id, p_event)) || '.',
    jsonb_build_object('screen', 'organiserEvent', 'communityId', p_event.community_id, 'eventId', p_event.id,
      'picture', private.profile_picture(r.user_id, p_user)),
    'walk_in:' || p_event.id || ':' || md5(p_event.id::text || p_user::text), p_push_title => 'Someone is walking in')
    from public.community_roles r
   where r.community_id = p_event.community_id and r.user_id <> p_user;
end;
$$;

-- What a locked screen says of a request to join, a picture that was removed and a community that was not approved: no title,
-- and not what was removed. An announcement opens the community's page, where it is. A text that is not there exactly once
-- stops the migration.
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      (1, 'public.claim_pushes', '                   when n.read_at is not null then ''read already''',
          '                   when not private.event_notice_stands(q.user_id, n.source_key) then ''taken back''' || chr(10)
          || '                   when n.read_at is not null then ''read already'''),
      (2, 'private.tell_rsvp', '        || '':'' || private.lahore_date(now()))', '        || '':'' || private.lahore_date(now()), p_push_title => ''Someone wants to join your event'')'),
      (3, 'private.tell_community_request', '''communityRequest''), ''community_request:'' || new.id)', '''communityRequest''), ''community_request:'' || new.id, p_push_title => ''An answer about '' || new.name)'),
      (4, 'private.tell_announcement', 'case when new.event_id is null then jsonb_build_object(''screen'', ''community'', ''communityId'', c.id)' || chr(10)
          || '        else jsonb_build_object(''screen'', ''event'', ''eventId'', new.event_id) end,', 'jsonb_build_object(''screen'', ''community'', ''communityId'', c.id),')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;
update private.push_words w set push_title = 'A message from the Commotion team' where w.key_start = 'community_picture';
delete from private.push_words w where w.key_start = 'lapsed';

revoke all on function private.event_notice_stands(uuid, text) from public, anon, authenticated;
revoke all on function private.in_sentence(text) from public, anon, authenticated;

-- Those that were written before these rules.
select private.forget_event_notices(null);
