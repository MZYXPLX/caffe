-- "Start a hangout", last part: the notices (docs/contracts/hangouts.md, "Notices"; docs/contracts/pushes.md).
--
--   friend_hangout    "Ayesha started a hangout", with the café, to the starter's friends
--   hangout_soon      "Your hangout is in 2 hours", to the starter and who is going, for planned ones
--   hangout_message   new messages in the chat of a hangout, which were of the kind "message"
--   two switches      hangouts, for hangout, hangout_soon and hangout_message; friend_hangouts
--
-- friend_hangout is the one notice with a place in it. So it is in somebody's list only while private.hangout_place gives
-- them the place as a friend: private.friend_notice_stands is asked by the list, the number on the icon, the export and the
-- sender. Nothing has to be taken away in time: when the hangout ends, the friendship ends, or one blocks or hides the
-- other, it is gone at the next look. The rows go when the hangout is ended, and else within a quarter of an hour.
--
-- Replaced: private.badge_count (20270117110000_quiet_xp.sql) and private.quarter_hour_job (20261223210000_scheduled_jobs.sql).

insert into private.notice_switches (switch, starts_on) values ('hangouts', true), ('friend_hangouts', true);
insert into private.notice_kinds (kind, switch, channel, urgent, lasts) values
  -- A phone without a connection gets it when it is back: by then she can be gone.
  ('friend_hangout', 'friend_hangouts', 'events', true, '30 minutes'),
  ('hangout_soon', 'hangouts', 'events', false, '90 minutes'),
  ('hangout_message', 'hangouts', 'messages', true, '12 hours');
update private.notice_kinds set switch = 'hangouts' where kind = 'hangout';
insert into private.push_words (key_start, push_title, push_body) values
  ('hangout_over', 'A hangout is over', 'Open the app to see which one.'),
  ('hangout_soon', null, 'Open the app to see where it is.');

-- ---------------------------------------------------------------------------
-- "Ayesha started a hangout"
-- ---------------------------------------------------------------------------

create function private.friend_notice_stands(p_user uuid, p_target jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from private.hangouts h
     where h.id = (p_target ->> 'hangoutId')::uuid and private.hangout_is_now(h)
       and private.are_friends(p_user, h.starter_id) and private.hangout_place(p_user, h) is not null);
end;
$$;

-- The same for the policy below, which asks it as the person who reads: about nobody else.
create function private.my_friend_notice_stands(p_target jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.friend_notice_stands((select auth.uid()), p_target);
end;
$$;

-- Every friend who may see where it is hears of it, at most three a day from one person. What is counted is what this friend
-- could have been told: a friend who may not see women-only ones does not miss a notice because of one, and wonder.
create function private.tell_friends_of_hangout(h private.hangouts)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_a_day constant integer := 3;
  v_name constant text := private.first_name(h.starter_id);
  v_friend uuid;
  v_place jsonb;
begin
  for v_friend in select f.friend_id from private.friends_of(h.starter_id) f order by f.friend_id loop
    v_place := private.hangout_place(v_friend, h);
    continue when v_place is null or c_a_day <= (
      select count(*) from private.hangouts x
       where x.starter_id = h.starter_id and x.id <> h.id and x.ends_at is not null and x.starts_at > now() - interval '24 hours'
         and (not x.women_only or private.is_verified_woman(v_friend)));
    perform private.tell(v_friend, 'friend_hangout', v_name || ' started a hangout',
      h.title || ', now at ' || (v_place #>> '{cafe,name}'), jsonb_build_object('screen', 'hangout', 'hangoutId', h.id),
      'friend_hangout:' || h.id, p_about => h.starter_id);
  end loop;
end;
$$;

alter policy "notifications: read own, for 30 days"
  on public.notifications
  using (user_id = (select auth.uid()) and created_at > now() - interval '30 days'
         and (kind not in ('challenge', 'season') or (select private.leaderboard_shown()))
         and (kind <> 'friend_hangout' or private.my_friend_notice_stands(target)));

create or replace function private.badge_count(p_user_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer + private.chats_unread(p_user_id) from public.notifications n
   where n.user_id = p_user_id and n.read_at is null and n.created_at > now() - interval '30 days'
     and (n.kind not in ('challenge', 'season') or private.leaderboard_shown())
     and (n.kind <> 'friend_hangout' or private.friend_notice_stands(n.user_id, n.target))
$$;

-- ---------------------------------------------------------------------------
-- "Your hangout is in 2 hours"
-- ---------------------------------------------------------------------------

-- Planned ones only, to the starter and who is going. Not to somebody who read the time less than two hours before: it was
-- planned, moved or answered since. Once for each day it stands on: moved to another day it is said again, moved by an hour
-- it is not. Run too late to be true, it says nothing. Where it is is not in it.
create function private.tell_hangouts_soon()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(p.user_id, 'hangout_soon', 'Your hangout is in 2 hours', h.title || ', ' || private.when_text(h.starts_at) || '.',
    jsonb_build_object('screen', 'hangout', 'hangoutId', h.id), 'hangout_soon:' || h.id || ':' || private.lahore_date(h.starts_at))
    from private.hangouts h
    cross join lateral (
      select h.starter_id as user_id, h.time_set_at as since
      union all
      select q.user_id, greatest(q.accepted_at, h.time_set_at)
        from private.hangout_people q where q.hangout_id = h.id and q.state = 'accepted') p
   where h.cancelled_at is null and h.ends_at is null
     and h.starts_at > now() + interval '90 minutes' and h.starts_at <= now() + interval '2 hours'
     and p.since <= h.starts_at - interval '2 hours'
     and private.hangout_access(p.user_id, h) in ('starter', 'going')
$$;

-- What a friend was told of a hangout that is over by itself, which nobody can read any more.
create function private.drop_friend_notices()
returns void
language sql
volatile
set search_path = ''
as $$
  delete from public.notifications n
   where n.kind = 'friend_hangout'
     and not exists (select 1 from private.hangouts h where h.id = (n.target ->> 'hangoutId')::uuid and private.hangout_is_now(h))
$$;

-- As in 20261223210000_scheduled_jobs.sql, with the last two steps new.
create or replace function private.quarter_hour_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_step text;
  v_error text;
begin
  foreach v_step in array array['lapse_requests', 'events_soon', 'hangouts_soon', 'friend_notices'] loop
    begin
      case v_step
        when 'lapse_requests' then
          perform public.lapse_event_requests();
        when 'events_soon' then
          perform private.tell_events_soon();
        when 'hangouts_soon' then
          perform private.tell_hangouts_soon();
        when 'friend_notices' then
          perform private.drop_friend_notices();
      end case;
    exception when others then
      v_error := sqlstate || ' ' || sqlerrm;
      raise warning '15-minute job, step %: %', v_step, v_error;
      return query
        insert into private.daily_job_log as l (step, error) values (v_step, v_error) returning l.*;
    end;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions with a few words more each, otherwise as they were. A text that is not there exactly once stops the migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      -- A push that waits does not go once its notice does not stand.
      (1, 'public.claim_pushes', '                   when n.read_at is not null then ''read already''',
        '                   when q.kind = ''friend_hangout'' and not private.friend_notice_stands(q.user_id, q.target) then ''taken back'''
          || E'\n                   when n.read_at is not null then ''read already'''),
      (2, 'private.push_chat', 'private.push_only(p_to.user_id, ''message'',',
        'private.push_only(p_to.user_id, case p_chat.kind when ''group'' then ''hangout_message'' else ''message'' end,'),
      (3, 'public.my_data', 'where n.user_id = v_user and n.created_at > now() - interval ''30 days''',
        'where n.user_id = v_user and n.created_at > now() - interval ''30 days'''
          || E'\n                           and (n.kind <> ''friend_hangout'' or private.friend_notice_stands(v_user, n.target))'),
      -- Where a friend was goes into nobody's archive.
      (4, 'private.archive_account', '  insert into private.archived_accounts (user_id, phone, data, links)',
        '  delete from public.notifications n where n.user_id = p_user_id and n.kind = ''friend_hangout'';'
          || E'\n\n  insert into private.archived_accounts (user_id, phone, data, links)'),
      -- The title a deleted person wrote, in the two new notices, and beside "now" where there is no day.
      (5, 'private.hide_notices', '[0-9]{1,2} [A-Z][a-z]{2}, )'';', '[0-9]{1,2} [A-Z][a-z]{2}, |now\.( |$))'';'),
      (6, 'private.hide_notices', 'then ''A hangout is cancelled''',
        'then ''A hangout is cancelled'''
          || E'\n                when f.what = ''hangout_over'' and f.thing = any (v_hangouts) then ''A hangout is over'''),
      (7, 'private.hide_notices', 'when f.what in (''hangout_no'', ''hangout_moved'') and',
        'when f.what in (''hangout_no'', ''hangout_moved'', ''hangout_soon'') and'),
      (8, 'private.hide_notices', 'where f.what in (''hangout_ask'', ''hangout_left'',',
        'where f.what in (''hangout_over'', ''hangout_soon'', ''hangout_ask'', ''hangout_left'',')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

revoke all on function
  private.friend_notice_stands(uuid, jsonb), private.my_friend_notice_stands(jsonb), private.tell_friends_of_hangout(private.hangouts),
  private.tell_hangouts_soon(), private.drop_friend_notices()
  from public, anon, authenticated;
-- The policy calls it as the person who reads. The private schema itself stays closed to them.
grant execute on function private.my_friend_notice_stands(jsonb) to authenticated;
