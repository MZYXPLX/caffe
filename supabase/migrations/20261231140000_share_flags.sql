-- Two patterns in shared punches for the team's queue (D117; 20261225100000_flag_queue.sql). A flag
-- never refuses anything and nobody but the team sees one. The third kind, share_kept, is written by
-- the undo itself (20261231130000_undo_shared.sql).
--
--   share_ring      somebody gave punches to and got punches from the same 1 to 3 people, on 5 or more
--                   of the last 7 days. One flag for the ring, on one of its people
--   share_receiver  somebody got 10 or more punches in the last 30 days, and at least 3 times the
--                   drinks they bought
--
-- Both are looked for once a night, over days that are over, by a job of its own: the daily job's
-- functions are not touched. Its row is in private.daily_job_log, as find_share_flags.

-- One open flag of a kind for a person, also when two runs meet.
create unique index flags_share_open_idx on public.flags (kind, user_id)
  where kind in ('share_ring', 'share_receiver') and status = 'open';

create function private.find_share_flags(p_at timestamptz default now())
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_today constant timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
begin
  -- After an answer only shares since then count, so the same ones are not flagged twice. Shares that a
  -- barista's undo took back count for nothing.
  insert into public.flags (kind, user_id, detail)
  with sides as (
    select s.from_user as person, s.to_user as other, true as gave, s.punches, s.created_at from private.punch_shares s
     where s.created_at >= v_today - interval '7 days' and s.created_at < v_today
       and s.taken_back is null and s.from_user is not null and s.to_user is not null
    union all
    select s.to_user, s.from_user, false, s.punches, s.created_at from private.punch_shares s
     where s.created_at >= v_today - interval '7 days' and s.created_at < v_today
       and s.taken_back is null and s.from_user is not null and s.to_user is not null
  ), rings as (
    select d.person, array_agg(distinct d.other) as others, sum(d.punches) as punches,
           count(distinct private.lahore_date(d.created_at)) as days
      from sides d
     where not exists (select 1 from public.flags f
                        where f.kind = 'share_ring' and f.user_id = d.person
                          and (f.status = 'open' or f.resolved_at > d.created_at))
     group by d.person
    having bool_or(d.gave) and bool_or(not d.gave)
       and count(distinct d.other) <= 3 and count(distinct private.lahore_date(d.created_at)) >= 5
  )
  select 'share_ring', r.person, jsonb_build_object('days', r.days, 'people', cardinality(r.others), 'punches', r.punches)
    from rings r
   where not exists (select 1 from rings o where o.person = any (r.others) and o.person < r.person)
     and not exists (select 1 from public.flags f
                      where f.kind = 'share_ring' and f.user_id = any (r.others)
                        and (f.status = 'open' or f.resolved_at > v_today - interval '7 days'))
  on conflict do nothing;

  insert into public.flags (kind, user_id, detail)
  select 'share_receiver', g.person, jsonb_build_object('received', g.received, 'bought', b.bought, 'people', g.people)
    from (
      select s.to_user as person, sum(s.punches) as received, count(distinct s.from_user) as people
        from private.punch_shares s
       where s.created_at >= v_today - interval '30 days' and s.created_at < v_today
         and s.taken_back is null and s.to_user is not null
         and not exists (select 1 from public.flags f
                          where f.kind = 'share_receiver' and f.user_id = s.to_user
                            and (f.status = 'open' or f.resolved_at > s.created_at))
       group by s.to_user
    ) g
    cross join lateral (
      select coalesce(sum(v.drinks), 0) as bought
        from public.visits v
       where v.user_id = g.person and v.undone_at is null
         and v.created_at >= v_today - interval '30 days' and v.created_at < v_today
    ) b
   where g.received >= 10 and g.received >= 3 * b.bought
  on conflict do nothing;
end;
$$;

-- As private.daily_step: a run that fails is undone on its own and leaves its error in the log.
create function private.share_flags_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    perform private.find_share_flags();
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'share flags: %', v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values ('find_share_flags', v_error) returning l.*;
end;
$$;

revoke all on function private.find_share_flags(timestamptz), private.share_flags_job()
  from public, anon, authenticated;

select cron.schedule('commotion-share-flags', '42 19 * * *', 'select private.share_flags_job()');

-- ---------------------------------------------------------------------------
-- The data export (7.3). private.my_people_data does not call this yet: that function is another job's.
-- ---------------------------------------------------------------------------
create function private.my_friends_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('name', private.first_name(f.friend_id), 'since', f.since)
                                          order by f.since, f.friend_id), '[]')
                  from private.friends_of(p_user) f),
    'shared_punches', (select coalesce(jsonb_agg(jsonb_build_object('at', s.created_at, 'cafe', c.name,
                          'punches', s.punches, 'taken_back', coalesce(s.taken_back, 0),
                          'way', case when s.from_user = p_user then 'given' else 'received' end)
                          order by s.created_at, s.id), '[]')
                         from private.punch_shares s join public.cafes c on c.id = s.cafe_id
                        where p_user in (s.from_user, s.to_user)))
$$;
revoke all on function private.my_friends_data(uuid) from public, anon, authenticated;
