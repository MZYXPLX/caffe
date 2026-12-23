-- M12: the team's queue of flags, and three more patterns the server looks for (D117). A flag never
-- refuses anything and nobody but the team sees one.
--
--   same_customer    one barista recorded visits for one customer on 5 or more of the last 7 days
--   late_scans       one barista checked in 5 or more people in the last 10 minutes of an event
--   organiser_staff  3 or more people checked in at an event work where one of its community's
--                    organisers works
--
-- The last two are the attendance patterns looked for, because attendance is all that moves the
-- community board: people added at the end who were never there, and an organiser's own colleagues.
--
-- All three are looked for once a night, over days and events that are over, by a step of the daily
-- job. Recording a visit is not touched, so a scan is as fast as before.
--
-- Replaced, from their definitions in 20261224140000_review_followups.sql: private.daily_step and
-- private.daily_job, with the step find_flags.
--
-- Refusals raise. DETAIL holds the word. By SQLSTATE:
--   42501  not the Commotion team
--   22023  answer or note: not dismissed or actioned, or a note over 300 characters
--   P0002  not_found      no such flag
--   55000  flag_answered  somebody answered it in the meantime

alter table public.flags
  -- The event of late_scans and organiser_staff.
  add column event_id uuid references public.events (id) on delete set null,
  -- What the team wrote when it answered.
  add column note text check (char_length(note) between 1 and 300);

alter table public.flags drop constraint flags_kind_check;
alter table public.flags add constraint flags_kind_check
  check (kind in ('large_order', 'review_burst', 'same_customer', 'late_scans', 'organiser_staff'));

-- One open flag for a barista and a customer, and one ever for an event, also when two runs meet.
create unique index flags_same_customer_open_idx on public.flags (staff_id, user_id)
  where kind = 'same_customer' and status = 'open';
create unique index flags_event_idx on public.flags (kind, event_id, staff_id) nulls not distinct
  where event_id is not null;

-- ---------------------------------------------------------------------------
-- Looks for the three patterns. A second run on the same day adds nothing.
-- ---------------------------------------------------------------------------
create function private.find_flags(p_at timestamptz default now())
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_today constant timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
begin
  -- The last 7 full days. After an answer only visits since then count, so the same days are not
  -- flagged twice. The empty account that holds a deleted person's visits is nobody.
  insert into public.flags (kind, cafe_id, user_id, staff_id, detail)
  select 'same_customer', v.cafe_id, v.user_id, v.staff_id,
         jsonb_build_object('days', count(distinct private.lahore_date(v.created_at)), 'visits', count(*),
                            'drinks', sum(v.drinks))
    from public.visits v
   where v.created_at >= v_today - interval '7 days' and v.created_at < v_today
     and v.undone_at is null
     and not exists (select 1 from public.flags f
                      where f.kind = 'same_customer' and f.staff_id = v.staff_id and f.user_id = v.user_id
                        and (f.status = 'open' or f.resolved_at > v.created_at))
     and not exists (select 1 from auth.users a where a.id = v.user_id and a.raw_app_meta_data ? 'stands_in')
   group by v.cafe_id, v.user_id, v.staff_id
  having count(distinct private.lahore_date(v.created_at)) >= 5
  on conflict do nothing;

  -- Events that ended in the last 2 days, so a night without a run loses none.
  insert into public.flags (kind, cafe_id, staff_id, event_id, detail)
  select 'late_scans', e.cafe_id, v.staff_id, e.id,
         jsonb_build_object('people', count(*), 'minutes', 10)
    from public.events e
    join public.event_attendance a on a.event_id = e.id
    join public.visits v on v.id = a.visit_id
   where e.ends_at > p_at - interval '2 days' and e.ends_at <= p_at
     and v.undone_at is null
     and a.created_at >= e.ends_at - interval '10 minutes'
   group by e.id, v.staff_id
  having count(*) >= 5
  on conflict do nothing;

  insert into public.flags (kind, cafe_id, event_id, detail)
  select 'organiser_staff', e.cafe_id, e.id, jsonb_build_object('people', t.colleagues, 'of', t.everyone)
    from public.events e
    cross join lateral (
      select count(*) as everyone, count(*) filter (where exists (
               select 1
                 from public.community_roles r
                 join public.cafe_staff o on o.user_id = r.user_id and o.removed_at is null
                 join public.cafe_staff s on s.cafe_id = o.cafe_id and s.removed_at is null
                where r.community_id = e.community_id and s.user_id = a.user_id and s.user_id <> r.user_id
             )) as colleagues
        from public.event_attendance a
        join public.visits v on v.id = a.visit_id
       where a.event_id = e.id and v.undone_at is null
    ) t
   where e.ends_at > p_at - interval '2 days' and e.ends_at <= p_at and t.colleagues >= 3
  on conflict do nothing;
end;
$$;

revoke all on function private.find_flags(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The daily job, with find_flags as its last step
-- ---------------------------------------------------------------------------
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
                                'rewards_ending', 'season_ending', 'find_flags'] loop
    return query select * from private.daily_step(v_step);
  end loop;
end;
$$;

select cron.schedule('commotion-daily-find-flags', '33 19 * * *', $$select private.daily_step('find_flags')$$);

-- ---------------------------------------------------------------------------
-- The team's queue: {open, answered}, the newest first. open has at most 200, answered the last 50.
--   {id, kind, status, created_at, detail, cafe {id, name}, barista, customer,
--    event {title, starts_at, community_id, community}, undone, note, resolved_at, resolved_by}
-- barista is the name on the counter phone, customer the first name. Either is null when the flag has
-- none, or the account is gone. undone: the visit was taken back at the counter since.
-- ---------------------------------------------------------------------------
create function private.flag_item(p_flag public.flags)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_flag.id, 'kind', p_flag.kind, 'status', p_flag.status, 'created_at', p_flag.created_at,
    'detail', p_flag.detail,
    'cafe', (select jsonb_build_object('id', c.id, 'name', c.name) from public.cafes c where c.id = p_flag.cafe_id),
    'barista', (select s.display_name from public.cafe_staff s where s.id = p_flag.staff_id),
    'customer', (select nullif(split_part(btrim(u.display_name), ' ', 1), '')
                   from public.users u where u.id = p_flag.user_id),
    'event', (select jsonb_build_object('title', e.title, 'starts_at', e.starts_at,
                                        'community_id', m.id, 'community', m.name)
                from public.events e join public.communities m on m.id = e.community_id
               where e.id = p_flag.event_id),
    'undone', exists (select 1 from public.visits v where v.id = p_flag.visit_id and v.undone_at is not null),
    'note', p_flag.note, 'resolved_at', p_flag.resolved_at,
    'resolved_by', (select t.display_name from public.users t where t.id = p_flag.resolved_by))
$$;

revoke all on function private.flag_item(public.flags) from public, anon, authenticated;

create function public.team_flags()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return jsonb_build_object(
    'open', (
      select coalesce(jsonb_agg(private.flag_item(f) order by f.created_at desc, f.id), '[]'::jsonb)
        from (select * from public.flags x where x.status = 'open'
               order by x.created_at desc, x.id limit 200) f),
    'answered', (
      select coalesce(jsonb_agg(private.flag_item(f) order by f.resolved_at desc, f.id), '[]'::jsonb)
        from (select * from public.flags x where x.status <> 'open'
               order by x.resolved_at desc nulls last, x.id limit 50) f));
end;
$$;

-- Answers an open flag: 'dismissed', nothing was wrong, or 'actioned', the team dealt with it. The
-- note is optional and is kept with the flag.
create function public.team_answer_flag(p_flag_id uuid, p_answer text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n'), '');
  v_status text;
begin
  perform private.require_team();
  if p_answer is null or p_answer not in ('dismissed', 'actioned') then
    perform private.refuse_event('22023', 'answer', 'an answer is dismissed or actioned');
  end if;
  if char_length(v_note) > 300 then
    perform private.refuse_event('22023', 'note', 'a note has at most 300 characters');
  end if;
  select f.status into v_status from public.flags f where f.id = p_flag_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such flag');
  elsif v_status <> 'open' then
    perform private.refuse_event('55000', 'flag_answered', 'somebody answered this flag in the meantime');
  end if;
  update public.flags f
     set status = p_answer, note = v_note, resolved_at = now(), resolved_by = (select auth.uid())
   where f.id = p_flag_id;
end;
$$;

revoke all on function public.team_flags(), public.team_answer_flag(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.team_flags(), public.team_answer_flag(uuid, text, text)
  to authenticated, service_role;
