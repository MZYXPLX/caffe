-- C8: notifications (7.8, 7.9), the settings of 7.3, when 18.3 is asked, and a device's push token.
-- Nothing here sends a push.
--
-- public.notifications has one row for each thing told to one person. It is written in the same
-- transaction as the thing itself, by triggers on the tables where it happens, so no function that
-- makes it happen changes here. source_key names the happening: the same one is never told twice.
--   punches       a visit with drinks                   private.tell_visit
--   reward_ready  each card it filled                   private.tell_visit
--   visit_undone  a barista took a visit back           private.tell_undone
--   reward_used   a reward given at the counter         private.tell_reward_used
--   challenge     its last step                         private.tell_challenge
--   season        a season closed                       private.tell_season
--   review_reply  the café's reply                      private.tell_reply
--   event         a place, an answer, a move, a cancel  private.tell_rsvp, private.tell_events
--   community     a new event, an announcement, and for organisers what the café answered
--                                       private.tell_events, tell_announcement, tell_event_answer
--   organiser     someone asks to join                  private.tell_rsvp
--   owner         an event request, a checked report    private.tell_event_request, tell_report
-- Not written yet, since nothing on the server happens then: a reward that ends in 7 days
-- (reward_ending), a season that ends in 2 days, and an event that starts in 3 hours.
--
-- The words name cafés, communities, events and challenges, never another person.
--
-- For the app:
--   notifications             read your own of the last 30 days
--   mark_notification_read, mark_all_notifications_read
--   my_settings, set_home_area, set_notice_switch
--   notice_ask_due, mark_notice_asked       18.3, at most twice
--   set_push_token            store a device's push token, or remove it with null
-- For a daily job, service role only: delete_old_notifications.
--
-- Errors: 42501 not signed in; P0002 not your device; 22023 no such switch or neighbourhood.
-- Replaced, otherwise as they were: public.revoke_device, which now also removes the push token, and
-- private.sample_guard, which every sample data function calls first: they tell nobody anything.

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('punches', 'reward_ready', 'reward_ending', 'reward_used',
    'visit_undone', 'challenge', 'season', 'review_reply', 'event', 'community', 'organiser', 'owner')),
  title text not null check (char_length(title) > 0),
  body text not null,
  -- The screen it is about and its ids, as the app's NoticeTarget.
  target jsonb check (jsonb_typeof(target) = 'object' and target ? 'screen'),
  source_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_user_source_key unique (user_id, source_key)
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_source_key_idx on public.notifications (source_key);
create index notifications_created_at_idx on public.notifications (created_at);
comment on table public.notifications is
  'Written only by the private.tell_ triggers; read_at by mark_notification_read and mark_all_notifications_read.';
alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, authenticated;
revoke all on sequence public.notifications_id_seq from anon, authenticated;
grant all on table public.notifications to service_role;
grant select on table public.notifications to authenticated;

create policy "notifications: read own, for 30 days"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and created_at > now() - interval '30 days');

-- What a person set on 7.3, and when 18.3 was on their screen. No row: as the defaults here.
create table private.person_settings (
  user_id uuid primary key references public.users (id) on delete cascade,
  home_area text check (char_length(btrim(home_area)) between 1 and 60),
  -- The switches. Off stops the push, once there are pushes; the list still says what happened.
  punches boolean not null default true,
  rewards boolean not null default true,
  challenges boolean not null default true,
  events boolean not null default true,
  season boolean not null default false,
  asked_at timestamptz,
  asked_again_at timestamptz,
  constraint person_settings_asked_in_order check (asked_again_at is null or asked_at is not null)
);
alter table private.person_settings enable row level security;
revoke all on table private.person_settings from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers. No client can call them.
-- ---------------------------------------------------------------------------

-- As in 20261222190000_sample_data.sql. The setting lasts until the end of the transaction.
create or replace function private.sample_guard()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from private.test_database) then
    raise exception 'this database is not marked as a test database' using errcode = '42501';
  end if;
  perform set_config('commotion.tell_nobody', 'on', true);
end;
$$;

-- Tells one person one thing. What happened more than a day ago is not news.
create function private.tell(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_target jsonb, p_key text,
  p_at timestamptz default now()
)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, target, source_key, created_at)
  select u.id, p_kind, p_title, p_body, p_target, p_key, p_at
    from public.users u
   where u.id = p_user_id and p_at > now() - interval '1 day'
     and current_setting('commotion.tell_nobody', true) is distinct from 'on'
  on conflict (user_id, source_key) do nothing
$$;

-- "Thu 12 Nov, 9 pm", in Lahore.
create function private.when_text(p_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select to_char(l.at, 'Dy FMDD Mon, FMHH12')
         || case when extract(minute from l.at) = 0 then '' else to_char(l.at, ':MI') end
         || case when extract(hour from l.at) < 12 then ' am' else ' pm' end
    from (select p_at at time zone 'Asia/Karachi' as at) l
$$;

create function private.punches_text(p_punches integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select p_punches || case p_punches when 1 then ' punch' else ' punches' end
$$;

-- "1 free drink" from "6 punches = 1 free drink", as the app's rewardItemOf. Other text is whole.
create function private.reward_item(p_reward_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce((regexp_match(p_reward_text, '^\s*\d+\s+punch(?:es)?\s*=\s*(.+?)\s*$', 'i'))[1],
                  btrim(p_reward_text))
$$;

create function private.epoch(p_at timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select extract(epoch from p_at)::text
$$;

-- ---------------------------------------------------------------------------
-- Cards and XP
-- ---------------------------------------------------------------------------

-- The counter keeps the result of each visit once all of it is written: punches, rewards and card.
create function private.tell_visit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit public.visits;
  v_cafe text;
  v_punches integer;
  v_left integer;
  v_item text;
  v_full boolean;
  v_reward record;
begin
  select v.* into v_visit from public.visits v where v.id = new.visit_id;
  if not found or v_visit.drinks = 0 then
    return null;
  end if;
  select c.name, coalesce(k.slots, b.card_slots) - k.punches
    into v_cafe, v_left
    from public.cafes c
    join public.brands b on b.id = c.brand_id
    left join public.cards k on k.brand_id = b.id and k.user_id = v_visit.user_id
   where c.id = v_visit.cafe_id;
  select sum(p.delta)::integer into v_punches
    from public.punch_ledger p
   where p.visit_id = v_visit.id and p.reason in ('visit', 'event_perk');
  select private.reward_item(min(r.reward_text)), count(*) > 0 into v_item, v_full
    from public.rewards r where r.visit_id = v_visit.id;
  if v_punches is null or v_left is null then
    return null;
  end if;

  perform private.tell(v_visit.user_id, 'punches',
    private.punches_text(v_punches) || ' added at ' || v_cafe,
    case
      when not v_full then v_left || ' more for your reward.'
      when v_item ~ '^1 [aeiouAEIOU]' then 'Your card is full. An ' || substr(v_item, 3) || ' is ready.'
      when v_item ~ '^1 ' then 'Your card is full. A ' || substr(v_item, 3) || ' is ready.'
      else 'Your card is full. Your reward is ready.'
    end,
    jsonb_build_object('screen', case when v_full then 'reward' else 'card' end, 'cafeId', v_visit.cafe_id),
    'visit:' || v_visit.id, v_visit.created_at);

  for v_reward in
    select r.id, r.reward_text, r.created_at from public.rewards r where r.visit_id = v_visit.id order by r.id
  loop
    perform private.tell(v_visit.user_id, 'reward_ready', 'Reward ready at ' || v_cafe,
      private.reward_item(v_reward.reward_text) || '. Redeem at the counter.',
      jsonb_build_object('screen', 'reward', 'cafeId', v_visit.cafe_id),
      'reward:' || v_reward.id, v_reward.created_at);
  end loop;
  return null;
end;
$$;

create trigger visit_results_tell
  after insert on private.visit_results
  for each row execute function private.tell_visit();

create function private.tell_undone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_punches integer;
begin
  select coalesce(sum(p.delta), 0)::integer into v_punches
    from public.punch_ledger p
   where p.visit_id = new.id and p.reason in ('visit', 'event_perk');
  perform private.tell(new.user_id, 'visit_undone',
    'Visit undone at ' || (select c.name from public.cafes c where c.id = new.cafe_id),
    case when v_punches > 0
      then private.punches_text(v_punches) || ' and the XP from that visit were taken off.'
      else 'The XP from that visit was taken off.' end,
    case when v_punches > 0 then jsonb_build_object('screen', 'card', 'cafeId', new.cafe_id)
      else jsonb_build_object('screen', 'leaderboard') end,
    'undone:' || new.id, new.undone_at);
  return null;
end;
$$;

create trigger visits_undone_tell
  after update of undone_at on public.visits
  for each row when (old.undone_at is null and new.undone_at is not null)
  execute function private.tell_undone();

create function private.tell_reward_used()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(new.user_id, 'reward_used', 'Reward used at ' || c.name,
    private.reward_item(new.reward_text) || '.' || coalesce((
      select ' Your card is at ' || k.punches || ' of ' || coalesce(k.slots, b.card_slots) || '.'
        from public.cards k join public.brands b on b.id = k.brand_id
       where k.user_id = new.user_id and k.brand_id = new.brand_id), ''),
    jsonb_build_object('screen', 'card', 'cafeId', c.id), 'used:' || new.id, new.redeemed_at)
    from public.cafes c where c.id = new.redeemed_cafe_id;
  return null;
end;
$$;

create trigger rewards_used_tell
  after update of redeemed_at on public.rewards
  for each row when (old.redeemed_at is null and new.redeemed_at is not null)
  execute function private.tell_reward_used();

-- Once per challenge, also when an undo takes the last step back and a later visit makes it again.
create function private.tell_challenge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(new.user_id, 'challenge', 'Challenge complete',
    c.title || '. +' || new.xp_paid || ' XP added.', jsonb_build_object('screen', 'challenges'),
    'challenge:' || c.id, new.completed_at)
    from public.challenges c where c.id = new.challenge_id;
  return null;
end;
$$;

create trigger challenge_progress_tell
  after insert or update of completed_at on public.challenge_progress
  for each row when (new.completed_at is not null)
  execute function private.tell_challenge();

-- When the daily job closes the season. Only the month that has just ended is news.
create function private.tell_season()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(new.user_id, 'season',
    to_char(s.starts_at at time zone 'Asia/Karachi', 'FMMonth') || ' is done. You finished #' || new.rank,
    to_char(new.xp, 'FM999,999,999') || ' XP. A new season has started.',
    jsonb_build_object('screen', 'season', 'seasonId', private.season_month(s.starts_at)),
    'season:' || s.id)
    from public.seasons s
   where s.id = new.season_id and s.ends_at at time zone 'Asia/Karachi' = date_trunc('month', now() at time zone 'Asia/Karachi');
  return null;
end;
$$;

create trigger season_results_tell
  after insert on public.season_results
  for each row execute function private.tell_season();

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------

-- The words of the reply are the café's: an edit changes them here too, and a reply that goes takes
-- its notification with it.
create function private.tell_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n where n.source_key = 'reply:' || old.review_id;
  elsif tg_op = 'UPDATE' then
    update public.notifications n set body = new.body where n.source_key = 'reply:' || new.review_id;
  else
    perform private.tell(r.user_id, 'review_reply', c.name || ' replied to your review', new.body,
      jsonb_build_object('screen', 'reviews', 'cafeId', c.id), 'reply:' || new.review_id, new.created_at)
      from public.reviews r join public.cafes c on c.id = r.cafe_id
     where r.id = new.review_id and r.removed_at is null;
  end if;
  return null;
end;
$$;

create trigger review_replies_tell
  after insert or update of body or delete on public.review_replies
  for each row execute function private.tell_reply();

-- The team answered the café's report: every owner of the café hears it.
create function private.tell_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(f.user_id, 'owner', 'The Commotion team checked your report',
    case new.status when 'removed' then 'The review was removed.' else 'The review stays up.' end,
    jsonb_build_object('screen', 'ownerReviews', 'cafeId', r.cafe_id), 'report:' || new.id)
    from public.reviews r
    join public.cafe_staff f on f.cafe_id = r.cafe_id and f.role = 'owner' and f.removed_at is null
   where r.id = new.review_id;
  return null;
end;
$$;

create trigger review_reports_tell
  after update of status on public.review_reports
  for each row when (new.source = 'cafe' and old.status = 'open' and new.status <> 'open')
  execute function private.tell_report();

-- ---------------------------------------------------------------------------
-- Communities and events
-- ---------------------------------------------------------------------------

-- Three things that happen to events. A repeating proposal is one new event, told by its first.
create function private.tell_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The café said yes: the community's members. Its organisers hear it from private.tell_event_answer.
  perform private.tell(m.user_id, 'community', c.name || ' has a new event',
    e.title || ' at ' || k.name || ', ' || private.when_text(e.starts_at) || '.',
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'new_event:' || e.run)
    from (
      select distinct on (coalesce(n.series_id, n.id)) n.*, coalesce(n.series_id, n.id) as run
        from new_rows n join old_rows o on o.id = n.id
       where o.status = 'requested' and n.status = 'confirmed'
       order by coalesce(n.series_id, n.id), n.starts_at, n.id
    ) e
    join public.communities c on c.id = e.community_id
    join public.cafes k on k.id = e.cafe_id
    join public.community_members m on m.community_id = e.community_id
   where not exists (select 1 from public.community_roles r
                      where r.community_id = e.community_id and r.user_id = m.user_id);

  -- A new time or café: everyone going, waiting or asking. Organisers hear the café's answer.
  perform private.tell(p.user_id, 'event', n.title || ' has moved',
    'It is now ' || private.when_text(n.starts_at) || ' at ' || k.name || '.'
      || case p.status when 'going' then ' You keep your place.' else '' end,
    jsonb_build_object('screen', 'event', 'eventId', n.id),
    'moved:' || n.id || ':' || private.epoch(clock_timestamp()))
    from new_rows n
    join old_rows o on o.id = n.id
    join public.cafes k on k.id = n.cafe_id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
   where o.status = 'confirmed' and n.status = 'confirmed' and n.ends_at > now()
     and (n.cafe_id, n.starts_at, n.ends_at) is distinct from (o.cafe_id, o.starts_at, o.ends_at)
     and not exists (select 1 from public.community_roles r
                      where r.community_id = n.community_id and r.user_id = p.user_id);

  perform private.tell(p.user_id, 'event', n.title || ' is cancelled',
    coalesce(nullif(btrim(n.cancel_reason), ''), 'The organisers cancelled this event.'),
    jsonb_build_object('screen', 'event', 'eventId', n.id), 'cancelled:' || n.id)
    from new_rows n
    join old_rows o on o.id = n.id
    join public.event_rsvps p on p.event_id = n.id and p.status in ('going', 'waitlist', 'pending')
   where o.status = 'confirmed' and n.status = 'cancelled' and n.ends_at > now()
     and p.user_id is distinct from n.cancelled_by;
  return null;
end;
$$;

create trigger events_tell
  after update on public.events
  referencing old table as old_rows new table as new_rows
  for each statement execute function private.tell_events();

-- A place from the waitlist, and the organiser's answer to a request to join. And for the
-- organisers, that someone asks: without a name, which 13.10 shows them.
create function private.tell_rsvp()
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
      'asked:' || v_event.id || ':' || private.epoch(new.updated_at))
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

create trigger event_rsvps_tell
  after insert or update of status on public.event_rsvps
  for each row execute function private.tell_rsvp();

-- A post goes to the community's members, but not to who wrote it. Taken off the page, it goes from
-- their lists too.
create function private.tell_announcement()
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
    perform private.tell(m.user_id, 'community', 'An announcement from ' || c.name, new.text,
      case when new.event_id is null then jsonb_build_object('screen', 'community', 'communityId', c.id)
        else jsonb_build_object('screen', 'event', 'eventId', new.event_id) end,
      'announcement:' || new.id, new.created_at)
      from public.communities c
      join public.community_members m on m.community_id = c.id
     where c.id = new.community_id and m.user_id <> new.author_id;
  end if;
  return null;
end;
$$;

create trigger announcements_tell
  after insert or update of deleted_at or delete on public.announcements
  for each row execute function private.tell_announcement();

-- A request reaches every owner of the café, a repeating proposal once.
create function private.tell_event_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(f.user_id, 'owner', 'An event request is waiting',
    case new.kind when 'new' then c.name || ': ' || e.title || ', '
      else c.name || ' asks for a new time or café for ' || e.title || ': ' end
      || private.when_text(new.starts_at) || '.',
    jsonb_build_object('screen', 'ownerRequest', 'cafeId', new.cafe_id, 'eventId', e.id),
    concat_ws(':', 'request', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)))
    from public.events e
    join public.communities c on c.id = e.community_id
    join public.cafe_staff f on f.cafe_id = new.cafe_id and f.role = 'owner' and f.removed_at is null
   where e.id = new.event_id and f.user_id is distinct from new.requested_by;
  return null;
end;
$$;

create trigger event_requests_tell
  after insert on public.event_requests
  for each row when (new.status = 'open')
  execute function private.tell_event_request();

-- What the café answered reaches the community's organisers and co-hosts, once per answer.
create function private.tell_event_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(r.user_id, 'community',
    k.name || case new.status when 'accepted' then ' accepted ' else ' declined ' end || e.title,
    case
      when new.kind = 'new' and new.status = 'accepted' then 'It is on your community''s page now.'
      when new.kind = 'new' then coalesce(new.reason, 'The café gave no reason.')
      when new.status = 'accepted' then 'The new time is ' || private.when_text(new.starts_at) || '.'
      else 'The event stays as it was.'
    end,
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id),
    concat_ws(':', 'cafe_answer', case new.kind when 'new' then coalesce(e.series_id, e.id) else e.id end,
              new.cafe_id, new.kind, private.epoch(new.requested_at)))
    from public.events e
    join public.cafes k on k.id = new.cafe_id
    join public.community_roles r on r.community_id = e.community_id
   where e.id = new.event_id
     and r.user_id is distinct from (select f.user_id from public.cafe_staff f where f.id = new.answered_by);
  return null;
end;
$$;

create trigger event_requests_answer_tell
  after update of status on public.event_requests
  for each row when (old.status = 'open' and new.status in ('accepted', 'declined'))
  execute function private.tell_event_answer();

-- ---------------------------------------------------------------------------
-- The person's list (7.8)
-- ---------------------------------------------------------------------------

create function public.mark_notification_read(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  update public.notifications n set read_at = now()
   where n.id = p_id and n.user_id = v_user and n.read_at is null;
end;
$$;

create function public.mark_all_notifications_read()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  update public.notifications n set read_at = now() where n.user_id = v_user and n.read_at is null;
end;
$$;

-- For a daily job. Reads leave these out already. Returns how many went.
create function public.delete_old_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gone integer;
begin
  delete from public.notifications n where n.created_at <= now() - interval '30 days';
  get diagnostics v_gone = row_count;
  return v_gone;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settings (7.3)
-- ---------------------------------------------------------------------------

-- {area, areas, switches: {punches, rewards, challenges, events, season}}
--   area    their home neighbourhood, or null before they pick one
--   areas   the neighbourhoods with partner cafés, to pick from
create function public.my_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return (
    select jsonb_build_object(
      'area', s.home_area,
      'areas', (select coalesce(jsonb_agg(a.area order by a.area), '[]'::jsonb)
                  from (select distinct c.area from public.cafes c where c.status = 'live') a),
      'switches', jsonb_build_object(
        'punches', coalesce(s.punches, true), 'rewards', coalesce(s.rewards, true),
        'challenges', coalesce(s.challenges, true), 'events', coalesce(s.events, true),
        'season', coalesce(s.season, false)))
      from (select v_user as id) u
      left join private.person_settings s on s.user_id = u.id);
end;
$$;

create function public.set_home_area(p_area text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if not exists (select 1 from public.cafes c where c.area = p_area and c.status = 'live') then
    raise exception 'no partner café in this neighbourhood' using errcode = '22023';
  end if;
  insert into private.person_settings (user_id, home_area) values (v_user, p_area)
  on conflict (user_id) do update set home_area = excluded.home_area;
end;
$$;

create function public.set_notice_switch(p_switch text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_on is null or p_switch is null
     or p_switch not in ('punches', 'rewards', 'challenges', 'events', 'season') then
    raise exception 'no such switch' using errcode = '22023';
  end if;
  insert into private.person_settings (user_id) values (v_user) on conflict (user_id) do nothing;
  update private.person_settings s
     set punches = case p_switch when 'punches' then p_on else s.punches end,
         rewards = case p_switch when 'rewards' then p_on else s.rewards end,
         challenges = case p_switch when 'challenges' then p_on else s.challenges end,
         events = case p_switch when 'events' then p_on else s.events end,
         season = case p_switch when 'season' then p_on else s.season end
   where s.user_id = v_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Asking for notifications (18.3) and the push token
-- ---------------------------------------------------------------------------

-- Whether to ask now: after the first punch or the first Going, once more after the first full card
-- since, then never. The phone knows whether it allows them already, and does not ask then.
create function public.notice_ask_due()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_first timestamptz;
  v_second timestamptz;
begin
  select s.asked_at, s.asked_again_at into v_first, v_second
    from private.person_settings s where s.user_id = v_user;
  if v_second is not null then
    return false;
  elsif v_first is not null then
    return exists (select 1 from public.rewards r
                    where r.user_id = v_user and r.voided_at is null and r.created_at > v_first);
  end if;
  return exists (select 1 from public.visits v
                  where v.user_id = v_user and v.undone_at is null and v.drinks > 0)
      or exists (select 1 from public.event_rsvps r where r.user_id = v_user and r.status = 'going');
end;
$$;

-- 18.3 is on the screen. It counts the first time and once more after that when it was due again; a
-- call repeated for the same showing changes nothing.
create function public.mark_notice_asked()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  insert into private.person_settings (user_id, asked_at) values (v_user, now())
  on conflict (user_id) do update
    set asked_at = coalesce(private.person_settings.asked_at, excluded.asked_at),
        asked_again_at = case when private.person_settings.asked_at is not null
                               and public.notice_ask_due() then now()
                              else private.person_settings.asked_again_at end;
end;
$$;

-- Stores the push token of one of the caller's phones, or removes it with null. A token is one
-- phone's: another device row that has it, from an earlier sign-in there, loses it.
create function public.set_push_token(p_device_id uuid, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_token constant text := nullif(btrim(p_token), '');
begin
  if char_length(v_token) > 4096 then
    raise exception 'this is not a push token' using errcode = '22023';
  end if;
  if not exists (select 1 from public.devices d
                  where d.id = p_device_id and d.user_id = v_user and d.revoked_at is null) then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;
  update public.devices d set push_token = null where d.push_token = v_token and d.id <> p_device_id;
  update public.devices d set push_token = v_token where d.id = p_device_id;
end;
$$;

-- As in 20261213120000_device_registration.sql. A phone signed out gets no more pushes.
create or replace function public.revoke_device(p_device_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Sign in to revoke a device' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.devices where id = p_device_id and user_id = caller
  ) then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;

  update public.devices
     set revoked_at = coalesce(revoked_at, now()), push_token = null
   where id = p_device_id;
  delete from private.device_secrets where device_id = p_device_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.tell(uuid, text, text, text, jsonb, text, timestamptz) from public, anon, authenticated;
revoke all on function private.when_text(timestamptz) from public, anon, authenticated;
revoke all on function private.punches_text(integer) from public, anon, authenticated;
revoke all on function private.reward_item(text) from public, anon, authenticated;
revoke all on function private.epoch(timestamptz) from public, anon, authenticated;
revoke all on function private.tell_visit() from public, anon, authenticated;
revoke all on function private.tell_undone() from public, anon, authenticated;
revoke all on function private.tell_reward_used() from public, anon, authenticated;
revoke all on function private.tell_challenge() from public, anon, authenticated;
revoke all on function private.tell_season() from public, anon, authenticated;
revoke all on function private.tell_reply() from public, anon, authenticated;
revoke all on function private.tell_report() from public, anon, authenticated;
revoke all on function private.tell_events() from public, anon, authenticated;
revoke all on function private.tell_rsvp() from public, anon, authenticated;
revoke all on function private.tell_announcement() from public, anon, authenticated;
revoke all on function private.tell_event_request() from public, anon, authenticated;
revoke all on function private.tell_event_answer() from public, anon, authenticated;

revoke all on function public.mark_notification_read(bigint) from public, anon, authenticated;
revoke all on function public.mark_all_notifications_read() from public, anon, authenticated;
revoke all on function public.delete_old_notifications() from public, anon, authenticated;
revoke all on function public.my_settings() from public, anon, authenticated;
revoke all on function public.set_home_area(text) from public, anon, authenticated;
revoke all on function public.set_notice_switch(text, boolean) from public, anon, authenticated;
revoke all on function public.notice_ask_due() from public, anon, authenticated;
revoke all on function public.mark_notice_asked() from public, anon, authenticated;
revoke all on function public.set_push_token(uuid, text) from public, anon, authenticated;

grant execute on function public.mark_notification_read(bigint) to authenticated, service_role;
grant execute on function public.mark_all_notifications_read() to authenticated, service_role;
grant execute on function public.delete_old_notifications() to service_role;
grant execute on function public.my_settings() to authenticated, service_role;
grant execute on function public.set_home_area(text) to authenticated, service_role;
grant execute on function public.set_notice_switch(text, boolean) to authenticated, service_role;
grant execute on function public.notice_ask_due() to authenticated, service_role;
grant execute on function public.mark_notice_asked() to authenticated, service_role;
grant execute on function public.set_push_token(uuid, text) to authenticated, service_role;
