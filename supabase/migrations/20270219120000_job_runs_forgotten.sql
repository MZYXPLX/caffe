-- cron writes a line for every run of every job and never takes one away. The jobs of every minute and every ten minutes make
-- about 1,850 lines a day, 675,000 a year (docs/LOAD.md): only commotion-pushes cleared its own. Two weeks are kept now, long
-- enough to see that a job of the night failed.
create function private.forget_job_runs()
returns void
language sql
set search_path = ''
as $$
  delete from cron.job_run_details d where coalesce(d.end_time, d.start_time) < now() - interval '14 days';
$$;
revoke all on function private.forget_job_runs() from public, anon, authenticated;

select cron.schedule('job-runs-forgotten', '3 20 * * *', 'select private.forget_job_runs()');
