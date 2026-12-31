#!/usr/bin/env bash
# Plays the scenes against the local stack, one after the other: run.sh rush tonight races open chat friday jobs
# friday2 is a Friday with twice as many of everything, friday4 with four times.
# What it measured goes to load-out/. The addresses are those of a local stack and nothing else.
set -uo pipefail
cd "$(dirname "$0")"
export OUT=${OUT:-$PWD/../../load-out}
export SQL='psql postgresql://supabase_admin:postgres@127.0.0.1:54322/postgres -qX -v ON_ERROR_STOP=1'
export WORLD=$OUT/world.json K6_CSV_TIME_FORMAT=unix_milli
eval "$(cd ../.. && supabase status -o env | grep -E '^(API_URL|ANON_KEY|JWT_SECRET|SERVICE_ROLE_KEY)=' | sed 's/^/export /')"
case $API_URL in http://127.0.0.1:*) ;; *) echo "not a local stack: $API_URL"; exit 1 ;; esac
mkdir -p "$OUT"
[ -s "$WORLD" ] || $SQL -At -f world.sql > "$WORLD" || exit 1

bad=0
# How hard each part of the server worked: processor seconds since it started, from the machine itself.
work() {
  docker ps --no-trunc --format '{{.Names}} {{.ID}}' | while read -r name id; do
    echo "$name $(awk '/^usage_usec/ { print $2 }' "/sys/fs/cgroup/system.slice/docker-$id.scope/cpu.stat") $(cat "/sys/fs/cgroup/system.slice/docker-$id.scope/memory.current")"
  done
  echo "wal $($SQL -Atc "select pg_wal_lsn_diff(pg_current_wal_lsn(), '0/0')") 0"
  echo "clock $(date +%s%6N) 0"
}
# Every two seconds: connections, those at work, and those that wait for a lock.
watch() {
  while sleep 2; do
    $SQL -Atc "select count(*), count(*) filter (where state = 'active'), count(*) filter (where wait_event_type = 'Lock') from pg_stat_activity where backend_type = 'client backend' and pid <> pg_backend_pid()"
  done > "$OUT/$1-connections.txt" 2> /dev/null
}
play() {
  k6 run --quiet --summary-mode disabled --out "csv=$OUT/$1.csv" scenes.js 2> "$OUT/$1.log" || bad=1
  grep -v 'level=info' "$OUT/$1.log" | cut -c1-400 | head -20
}
for scene in "$@"; do
  echo "== $scene"
  $SQL -c 'select extensions.pg_stat_statements_reset()' > /dev/null
  [ "$scene" = tonight ] && $SQL -f tonight.sql
  if [ "$scene" = jobs ]; then
    rm -f "$OUT"/jobs*
    bash jobs.sh &
    # Who waits for a lock, looked at five times a second.
    for _ in $(seq 2400); do
      $SQL -Atc "select (extract(epoch from now()) * 1000)::bigint || ';' || left(regexp_replace(a.query, '\s+', ' ', 'g'), 90)
                   || ' waits for ' || left(regexp_replace(b.query, '\s+', ' ', 'g'), 90)
                   from pg_stat_activity a, unnest(pg_blocking_pids(a.pid)) p join pg_stat_activity b on b.pid = p"
      sleep 0.2
    done > "$OUT/jobs-waits.txt" 2> /dev/null &
    waits=$!
    SCENE=rush FROM=20 MINUTES=${JOB_MINUTES:-6} play jobs
    kill $waits
    wait
    [ -s "$OUT/jobs-failed.txt" ] && bad=1
  else
    [[ $scene = friday* ]] && export TIMES=${scene#friday} && TIMES=${TIMES:-1} && $SQL -v times="$TIMES" -f friday.sql
    work > "$OUT/$scene-before.txt"
    watch "$scene" &
    watching=$!
    SCENE=${scene%%[0-9]*} play "$scene"
    kill $watching
    work > "$OUT/$scene-after.txt"
  fi
  node read.mjs "$OUT" "$scene" | tee -a "$OUT/result.md" "${GITHUB_STEP_SUMMARY:-/dev/null}"
  $SQL -f look.sql > "$OUT/$scene-statements.txt"
  $SQL -f agree.sql > "$OUT/$scene-agree.txt" || { bad=1; cat "$OUT/$scene-agree.txt"; }
done
exit $bad
