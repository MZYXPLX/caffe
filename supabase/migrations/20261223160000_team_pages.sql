-- D3 and D4 (D110): what the admin's review reports and challenges pages need from the server.
-- Removing a review stays public.team_remove_review, which already answers every open report on it
-- in one transaction; creating and switching challenges stay as they are.
--
-- Errors, by SQLSTATE:
--   42501  not the Commotion team
--   P0002  none of these reports exist any more
--   22023  no report given

-- ---------------------------------------------------------------------------
-- The team's queue of reports: {open, answered}.
--   open      one entry per review with open reports, the one due soonest first: {review_id,
--             answer_by, cafe, area, writer, stars, body, created_at, edited_at, reports}, where
--             reports is {id, source, reason, note, created_at, answer_by}
--   answered  the last 50 reports answered, the newest first: {id, status, source, reason, cafe,
--             writer, stars, body, resolved_at, resolved_by}
-- writer is the name customers see. Who reported is given only as a customer or the café.
-- ---------------------------------------------------------------------------
create function public.team_review_reports()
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
      select coalesce(jsonb_agg(g.item order by g.answer_by, g.review_id), '[]'::jsonb)
        from (
          select r.id as review_id, min(x.answer_by) as answer_by,
                 jsonb_build_object(
                   'review_id', r.id, 'answer_by', min(x.answer_by),
                   'cafe', c.name, 'area', c.area, 'writer', private.customer_name(r.user_id),
                   'stars', r.stars, 'body', r.body,
                   'created_at', r.created_at, 'edited_at', r.edited_at,
                   'reports', jsonb_agg(
                     jsonb_build_object('id', x.id, 'source', x.source, 'reason', x.reason,
                       'note', x.note, 'created_at', x.created_at, 'answer_by', x.answer_by)
                     order by x.answer_by, x.id)) as item
            from public.review_reports x
            join public.reviews r on r.id = x.review_id
            join public.cafes c on c.id = r.cafe_id
           where x.status = 'open'
           group by r.id, c.id
        ) g),
    'answered', (
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', a.id, 'status', a.status, 'source', a.source, 'reason', a.reason,
                 'cafe', c.name, 'writer', private.customer_name(r.user_id),
                 'stars', r.stars, 'body', r.body, 'resolved_at', a.resolved_at,
                 'resolved_by', (select u.display_name from public.users u where u.id = a.resolved_by))
               order by a.resolved_at desc, a.id), '[]'::jsonb)
        from (
          select * from public.review_reports x
           where x.status <> 'open'
           order by x.resolved_at desc, x.id
           limit 50
        ) a
        join public.reviews r on r.id = a.review_id
        join public.cafes c on c.id = r.cafe_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Keeps the review and answers the reports given, together. It takes the reports the team member
-- had on screen, not the review, so one that came in meanwhile stays open. A report already
-- answered keeps its first answer. Returns how many it answered.
-- ---------------------------------------------------------------------------
create function public.team_dismiss_reports(p_report_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_team();
  if coalesce(cardinality(p_report_ids), 0) = 0 then
    raise exception 'give at least one report' using errcode = '22023';
  end if;
  if not exists (select 1 from public.review_reports x where x.id = any (p_report_ids)) then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  update public.review_reports x
     set status = 'dismissed', resolved_at = now(), resolved_by = (select auth.uid())
   where x.id = any (p_report_ids) and x.status = 'open';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- The challenges of this month and the months to come, on or off, with how many people finished
-- each. A client reads only its own challenge_progress, so the count has to come from here.
-- ---------------------------------------------------------------------------
create function public.team_challenges()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'id', h.id, 'city', s.city, 'kind', h.kind, 'goal', h.goal,
               'before_minutes', (h.params ->> 'before_minutes')::integer,
               'title', h.title, 'short_title', h.short_title, 'xp', h.xp,
               'starts_at', h.starts_at, 'ends_at', h.ends_at, 'active', h.active,
               'finished', (select count(*) from public.challenge_progress p
                             where p.challenge_id = h.id and p.completed_at is not null))
             order by s.starts_at, s.city, h.starts_at, h.title, h.id), '[]'::jsonb)
      from public.challenges h
      join public.seasons s on s.id = h.season_id
     where s.ends_at > now());
end;
$$;

revoke all on function public.team_review_reports(), public.team_dismiss_reports(uuid[]),
  public.team_challenges() from public, anon;
grant execute on function public.team_review_reports(), public.team_dismiss_reports(uuid[]),
  public.team_challenges() to authenticated, service_role;
