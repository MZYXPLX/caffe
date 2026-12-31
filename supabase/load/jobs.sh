#!/usr/bin/env bash
# Runs every scheduled job once on the full data, and writes when each began and ended (run.sh jobs).
set -euo pipefail
# Milliseconds since the machine started: its clock is set right now and then, which moves the time of day.
since() { awk '{ printf "%d", $1 * 1000 }' /proc/uptime; }
job() {
  local at from
  at=$(date +%s%3N)
  from=$(since)
  $SQL -c "$2" > /dev/null || echo "$1" >> "$OUT/jobs-failed.txt"
  echo "$1;$at;$(($(since) - from))" >> "$OUT/jobs-times.txt"
  sleep 3
}
month="load.month(now())"
# The job that erases files asks the storage of this machine: where that is, and the key for it.
$SQL -c "select vault.create_secret('http://supabase_kong_caffe:8000', 'project_url'), vault.create_secret('$SERVICE_ROLE_KEY', 'service_role_key')" > /dev/null

sleep 40
job 'nothing, for comparison' 'select pg_sleep(20)'
job 'pushes, every minute' 'select private.push_job()'
job 'paid events, every minute' 'select private.paid_events_job()'
job 'verification, every 10 minutes' 'select private.verification_cleanup()'
job 'waitlists and requests, every 15 minutes' 'select private.quarter_hour_job()'
job 'season ends in 2 days' "select private.tell_season_ending($month - interval '1 day')"
job 'season close' "select private.daily_step('close_seasons')"
job 'month opens' "select private.daily_step('open_month')"
job 'café scores' "select private.daily_step('cafe_scores')"
job 'rewards ending' "select private.daily_step('rewards_ending')"
job 'old notifications' "select private.daily_step('old_notifications')"
job 'flags' "select private.daily_step('find_flags')"
job 'flags of shared punches' 'select private.share_flags_job()'
job 'chats' 'select private.clean_chats_job()'
job 'hangouts' 'select private.clean_hangouts_job()'
job 'payments' 'select private.forget_payments()'
job 'community pictures' 'select private.clean_community_pictures_job()'
job 'one person deletes the account' 'select private.archive_account(id) from (select id from load.leaving order by id limit 1) l'
job 'nineteen more, one after the other' 'do $$ declare v uuid; begin for v in select id from load.leaving order by id offset 1 loop perform private.archive_account(v); commit; end loop; end $$'
$SQL -c "update private.archived_accounts set erase_after = now()" > /dev/null
job 'erasing 20 accounts' "select private.daily_step('erase_accounts')"
job 'files' "select private.daily_step('erase_files')"
$SQL -Atc "select 'job said: ' || step || ' ' || error from private.daily_job_log where error is not null" >> "$OUT/jobs-failed.txt"
