-- The list of what cron ran keeps two weeks (20270219120000).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
delete from cron.job_run_details;
insert into cron.job_run_details (jobid, runid, status, start_time, end_time)
values (1, 36201, 'succeeded', now() - interval '13 days', now() - interval '13 days'), (1, 36202, 'succeeded', now() - interval '15 days', now() - interval '15 days'),
       (2, 36203, 'failed', now() - interval '13 days', now() - interval '13 days'), (2, 36204, 'running', now() - interval '15 days', null), (2, 36205, 'starting', null, null);
select private.forget_job_runs();
select is((select string_agg(d.runid::text, ' ' order by d.runid) from cron.job_run_details d), '36201 36203 36205', 'older than two weeks is gone, whatever came of it');
select is((select schedule || ' ' || command from cron.job where jobname = 'job-runs-forgotten'), '3 20 * * * select private.forget_job_runs()', 'every night');
select is(has_function_privilege('authenticated', 'private.forget_job_runs()', 'execute'), false, 'nobody runs it from outside');
select * from finish();
rollback;
