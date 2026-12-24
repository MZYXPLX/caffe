-- What the database spent its time on in a scene, statements inside functions too.
\pset format unaligned
select round(total_exec_time) as total_ms, calls, round(mean_exec_time::numeric, 1) as mean_ms, round(max_exec_time) as slowest_ms,
       (shared_blks_hit + shared_blks_read) / calls as pages, rows / calls as rows, toplevel as top,
       left(regexp_replace(query, '\s+', ' ', 'g'), 260) as statement
  from extensions.pg_stat_statements where total_exec_time > 200 order by total_exec_time desc limit 60;
