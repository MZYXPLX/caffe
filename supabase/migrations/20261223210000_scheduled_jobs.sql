-- D110: the jobs the server still lacked. "The scheduled jobs" in supabase/README.md says what runs
-- when, how to see the runs, run one by hand and stop it.
--
-- The daily job gains three steps: old notifications go, and two notices of 7.9 are written, a reward
-- that ends in 7 days and a season that ends in 2. A second job, every 15 minutes, writes down the
-- event requests that lapsed and reminds the people going, 3 hours before an event.
--
-- The notices follow 20261223190000_notifications.sql: a source key each, so a second run tells
-- nobody twice, and the list says them whatever the switches are, which speak for the pushes. A run
-- that comes late still tells, with the days that are left then.
--
-- Rewards need no step to expire: every read compares expires_at with the time. A lapsed request
-- tells the organiser nothing, because 7.9 has no such push.
--
-- Replaced: private.daily_job. This file can be applied again.

-- The 15-minute job asks for these each time; there are only ever a few.
create index if not exists events_requested_idx on public.events (id) where status = 'requested';

create or replace function private.lahore_date(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone 'Asia/Karachi')::date
$$;

-- A reward in its last 7 days, once per reward. Rewards of a deleted account belong to nobody.
create or replace function private.tell_rewards_ending()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(r.user_id, 'reward_ending',
    'Your reward at ' || c.name || ' ends '
      || case d.days when 0 then 'today' when 1 then 'in 1 day' else 'in ' || d.days || ' days' end,
    private.reward_item(r.reward_text) || '. Redeem at the counter.',
    jsonb_build_object('screen', 'reward', 'cafeId', c.id), 'reward_ending:' || r.id)
    from public.rewards r
    join public.cafes c on c.id = r.cafe_id
    join auth.users a on a.id = r.user_id
    cross join lateral (select private.lahore_date(r.expires_at) - private.lahore_date(now()) as days) d
   where r.redeemed_at is null and r.voided_at is null and r.expires_at > now() and d.days <= 7
     and not coalesce(a.raw_app_meta_data, '{}') ? 'stands_in'
$$;

-- A season in its last 2 days, once per person with XP in it. It ends at midnight, so on the date
-- before ends_at it ends today.
create or replace function private.tell_season_ending(p_at timestamptz default now())
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(b.user_id, 'season',
    'The ' || to_char(s.starts_at at time zone 'Asia/Karachi', 'FMMonth') || ' season ends '
      || case private.lahore_date(s.ends_at) - private.lahore_date(p_at) when 1 then 'today' else 'in 2 days' end,
    case
      when b.rank = 1 then 'You are #1 with ' || to_char(b.xp, 'FM999,999,999') || ' XP.'
      when b.behind = 0 then 'You are level with #' || b.rank - 1 || '.'
      else 'You are ' || to_char(b.behind, 'FM999,999,999') || ' XP behind #' || b.rank - 1 || '.'
    end
    -- 10 XP a coffee, and a tie does not move anyone up. Only a number two days have room for.
    || case
      when b.rank = 1 or b.behind >= 100 then ''
      when b.behind < 10 then ' 1 coffee at a partner café would move you up.'
      else ' ' || b.behind / 10 + 1 || ' coffees at partner cafés would move you up.'
    end,
    jsonb_build_object('screen', 'leaderboard'), 'season_ending:' || s.id)
    from public.seasons s
    cross join lateral (
      select k.user_id, k.rank, k.xp, lag(k.xp) over (order by k.rank) - k.xp as behind
        from private.season_ranking(s.id) k
    ) b
   where s.closed_at is null and private.lahore_date(s.ends_at) - private.lahore_date(p_at) in (1, 2)
$$;

-- An event that starts within 3 hours, once per person. Who got a place in those 3 hours has just
-- read the time.
create or replace function private.tell_events_soon()
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(p.user_id, 'event',
    m.name || ' at ' || c.name || ', ' || split_part(private.when_text(e.starts_at), ', ', 2),
    'Show your code at the counter.',
    jsonb_build_object('screen', 'event', 'eventId', e.id), 'event_soon:' || e.id)
    from public.events e
    join public.communities m on m.id = e.community_id
    join public.cafes c on c.id = e.cafe_id
    join public.event_rsvps p on p.event_id = e.id and p.status = 'going'
   where e.status = 'confirmed' and e.starts_at > now() and e.starts_at <= now() + interval '3 hours'
     and p.updated_at <= e.starts_at - interval '3 hours'
     and not exists (select 1 from public.notifications n
                      where n.user_id = p.user_id and n.source_key = 'event_soon:' || e.id)
$$;

-- As in 20261223170000_daily_job.sql, with the last three steps new.
create or replace function private.daily_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_step text;
  v_error text;
begin
  foreach v_step in array array['close_seasons', 'open_month', 'cafe_scores', 'old_notifications',
                                'rewards_ending', 'season_ending'] loop
    v_error := null;
    begin
      case v_step
        when 'close_seasons' then
          perform public.close_ended_seasons();
        when 'open_month' then
          -- Closing opens the month too. This opens it when closing failed.
          perform private.season_for(k.city, now())
             from (select distinct c.city from public.cafes c where c.status = 'live') k;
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
      raise warning 'daily job, step %: %', v_step, v_error;
    end;
    return query
      insert into private.daily_job_log as l (step, error) values (v_step, v_error) returning l.*;
  end loop;
end;
$$;

-- The same for the 15-minute job, but only a step that failed gets a row, in the same log: 96 runs a
-- day would bury the daily ones. It returns those rows, so none when all went well.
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
  foreach v_step in array array['lapse_requests', 'events_soon'] loop
    begin
      case v_step
        when 'lapse_requests' then
          perform public.lapse_event_requests();
        when 'events_soon' then
          perform private.tell_events_soon();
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

revoke all on function private.lahore_date(timestamptz) from public, anon, authenticated;
revoke all on function private.tell_rewards_ending() from public, anon, authenticated;
revoke all on function private.tell_season_ending(timestamptz) from public, anon, authenticated;
revoke all on function private.tell_events_soon() from public, anon, authenticated;
revoke all on function private.daily_job() from public, anon, authenticated;
revoke all on function private.quarter_hour_job() from public, anon, authenticated;

-- Scheduling under a name that exists changes that job. The daily job keeps its own schedule.
select cron.schedule('commotion-quarter-hour', '*/15 * * * *', 'select private.quarter_hour_job()');
