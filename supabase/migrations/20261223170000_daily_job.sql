-- D110: one job a day, at 00:15 in Lahore, that closes ended seasons, opens the running month and
-- brings the café scores up to date. "The daily job" in supabase/README.md says how to see its last
-- runs, run it by hand and stop it.
--
-- A second run, or the first after days without one, ends in the same state. This file can be
-- applied again without making a second schedule.

create extension if not exists pg_cron;

-- One row per step per run, so that a step that failed can be found.
create table if not exists private.daily_job_log (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default clock_timestamp(),
  step text not null,
  -- What went wrong, as "SQLSTATE message". Null when the step went well.
  error text
);

alter table private.daily_job_log enable row level security;
revoke all on table private.daily_job_log from public, anon, authenticated;

-- Runs the steps one after another and returns their rows of the log. A step that fails is undone
-- on its own, and the others still run.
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
  foreach v_step in array array['close_seasons', 'open_month', 'cafe_scores'] loop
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

revoke all on function private.daily_job() from public, anon, authenticated;

-- pg_cron counts in UTC: 19:15 is 00:15 in Lahore, after the 10 minutes in which a visit of the last
-- evening can still be undone. Scheduling under a name that exists changes that job.
select cron.schedule('commotion-daily', '15 19 * * *', 'select private.daily_job()');
