-- Check-ins go after 30 days, and many in a short time make a flag for the team (docs/LAUNCH-FLOWS.md, flow 7).
--
--   private.find_check_in_flags     the new step find_check_in_flags, 00:51 in Lahore: on its own, so that if it fails
--                                   the other flags of that night stay
--   private.delete_old_check_ins    the new step old_check_ins, 00:48 in Lahore
--
-- A flag never refuses anything. It says who and how many, over days that are over: never which cafés, and never
-- where somebody is now. No function gives the team that.
--
-- Replaced, from 20261226110000_erase_accounts.sql, with only these two steps more: private.daily_step and
-- private.daily_job.

alter table public.flags
  drop constraint flags_kind_check,
  add constraint flags_kind_check check (kind in ('check_in_burst', 'large_order', 'late_scans', 'organiser_staff',
    'review_burst', 'same_customer', 'share_kept', 'share_receiver', 'share_ring'));
-- One open flag for a person, also when two runs meet.
create unique index flags_check_in_open_idx on public.flags (user_id)
  where kind = 'check_in_burst' and status = 'open';

-- check_in_burst: 5 cafés within 2 hours, or 5 cafés a day on 3 of the last 7 full days. detail: {cafes, hours, days},
-- the most cafés within 2 hours and the days with 5. After an answer only check-ins since then count.
create function private.find_check_in_flags(p_at timestamptz default now())
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_today constant timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
begin
  insert into public.flags (kind, user_id, detail)
  with week as materialized (
    select k.user_id, k.cafe_id, k.created_at, private.lahore_date(k.created_at) as day
      from private.check_ins k
     where k.created_at >= v_today - interval '7 days' and k.created_at < v_today
       and k.user_id is not null
       and not exists (select 1 from public.flags f
                        where f.kind = 'check_in_burst' and f.user_id = k.user_id
                          and (f.status = 'open' or f.resolved_at > k.created_at))
  ), people as (
    select d.user_id, count(*) filter (where d.cafes >= 5) as days
      from (select w.user_id, w.day, count(distinct w.cafe_id) as cafes from week w group by w.user_id, w.day) d
     group by d.user_id
    having sum(d.cafes) >= 5
  )
  select 'check_in_burst', p.user_id, jsonb_build_object('cafes', q.cafes, 'hours', 2, 'days', p.days)
    from people p
    cross join lateral (
      select max((select count(distinct b.cafe_id) from week b
                   where b.user_id = p.user_id and b.created_at between a.created_at and a.created_at + interval '2 hours')) as cafes
        from week a where a.user_id = p.user_id
    ) q
   where q.cafes >= 5 or p.days >= 3
  on conflict do nothing;
end;
$$;

create function private.delete_old_check_ins()
returns void
language sql
volatile
set search_path = ''
as $$
  delete from private.check_ins k where k.created_at < now() - interval '30 days'
$$;

revoke all on function private.find_check_in_flags(timestamptz), private.delete_old_check_ins()
  from public, anon, authenticated;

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
      when 'find_flags' then
        perform private.find_flags();
      when 'erase_accounts' then
        -- These two go on past a failure, and give it back for the log.
        v_error := private.erase_accounts();
      when 'erase_files' then
        v_error := private.erase_files();
      when 'old_check_ins' then
        perform private.delete_old_check_ins();
      when 'find_check_in_flags' then
        perform private.find_check_in_flags();
    end case;
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'daily job, step %: %', p_step, v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values (p_step, v_error) returning l.*;
end;
$$;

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
                                'rewards_ending', 'season_ending', 'find_flags',
                                'erase_accounts', 'erase_files', 'old_check_ins', 'find_check_in_flags'] loop
    return query select * from private.daily_step(v_step);
  end loop;
end;
$$;

select cron.schedule('commotion-daily-old-check-ins', '48 19 * * *', $$select private.daily_step('old_check_ins')$$);
select cron.schedule('commotion-daily-find-check-in-flags', '51 19 * * *', $$select private.daily_step('find_check_in_flags')$$);
