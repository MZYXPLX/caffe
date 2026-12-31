-- Reporting a community or an event (12.11), beside the reports of people, photos, hangouts, messages and
-- payments: the same table, so the same limit a day, the same rules when an account is deleted and the same
-- list for the team. The contract is docs/contracts/people.md.
--
--   report_community, report_event     for the app
--   team_answer_community_reports      for the team: dismissed or dealt with, with a note
--
-- Replaced: private.write_people_report (reasons and time to answer by kind) and public.team_people_reports
-- (the new "unsafe" reason, and the note on an answered one). Nothing is hidden by a report, however many
-- there are, and the organisers are told nothing.

-- The app's five, safety first.
create function private.community_report_reasons()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['Someone made me feel unsafe', 'Rude, hateful or threatening', 'Not what it says it is',
    'Selling or spam', 'Something else']
$$;

-- What may be there by now stays, with the new kinds and the new answer beside it.
do $$
declare
  v_kinds text;
  v_answers text;
begin
  select pg_get_expr(c.conbin, c.conrelid) into strict v_kinds from pg_constraint c
   where c.conrelid = 'private.people_reports'::regclass and c.conname = 'people_reports_kind_check';
  select pg_get_expr(c.conbin, c.conrelid) into strict v_answers from pg_constraint c
   where c.conrelid = 'private.people_reports'::regclass and c.conname = 'people_reports_status_check';
  alter table private.people_reports
    drop constraint people_reports_kind_check, drop constraint people_reports_status_check;
  execute format('alter table private.people_reports add constraint people_reports_kind_check
    check (kind in (''community'', ''event'') or %s)', v_kinds);
  -- actioned: dealt with, as for a flag.
  execute format('alter table private.people_reports add constraint people_reports_status_check
    check (status = ''actioned'' or %s)', v_answers);
end;
$$;

alter table private.people_reports
  drop constraint people_reports_reason_check,
  add constraint people_reports_reason_check check (reason = any (
    case when kind in ('community', 'event') then private.community_report_reasons()
         else private.people_report_reasons() end)),
  -- What the team wrote with its answer. Only the team reads it.
  add column answer_note text not null default ''
    constraint people_reports_answer_note_max check (char_length(answer_note) <= 300);

-- As in 20261225220000_people_reports.sql, with the reasons and the time to answer of the kind: 24 hours, and
-- 3 days for a community or an event, which is about no person (p_person is null).
create or replace function private.write_people_report(
  p_kind text, p_thing text, p_person uuid, p_reason text, p_note text, p_snapshot jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_note text := btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n');
  v_community boolean := p_kind in ('community', 'event');
  v_report private.people_reports;
begin
  if p_person = v_user then
    perform private.refuse_event('22023', 'yourself', 'this is you');
  end if;
  if p_reason is null or p_reason <> all (
       case when v_community then private.community_report_reasons() else private.people_report_reasons() end) then
    perform private.refuse_event('22023', 'reason', 'no such reason');
  end if;
  perform private.check_event_text(v_note, 300, 'note');

  if p_kind in ('photo', 'message') then
    select r.* into v_report from private.people_reports r
     where r.reporter_id = v_user and r.kind = p_kind and r.thing = p_thing
     order by r.created_at desc limit 1;
  end if;
  if v_report.id is null then
    insert into private.people_reports (kind, thing, person_id, reporter_id, reason, note, snapshot, answer_by)
    values (p_kind, p_thing, p_person, v_user, p_reason, v_note, p_snapshot,
            now() + case when v_community then interval '3 days' else interval '24 hours' end)
    on conflict (reporter_id, kind, thing) where status = 'open' do nothing
    returning * into v_report;
    if not found then
      select r.* into v_report from private.people_reports r
       where r.reporter_id = v_user and r.kind = p_kind and r.thing = p_thing and r.status = 'open';
    end if;
  end if;
  return jsonb_build_object('id', v_report.id, 'status', v_report.status, 'answer_by', v_report.answer_by);
end;
$$;

-- ---------------------------------------------------------------------------
-- For the app
-- ---------------------------------------------------------------------------

-- Anybody signed in. One the team has hidden is as if there were none.
create function public.report_community(p_community_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  m public.communities;
begin
  perform private.require_signed_in();
  select c.* into m from public.communities c where c.id = p_community_id and c.hidden_at is null;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such community');
  end if;
  return private.write_people_report('community', m.id::text, null, p_reason, p_note, jsonb_build_object(
    'name', m.name, 'community_id', m.id, 'about', m.about, 'whatsapp', m.whatsapp));
end;
$$;

-- Whoever event_page answers. For everybody else there is no such event, whatever the reason, so the answer
-- does not say that there is one for women only.
create function public.report_event(p_event_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  e public.events;
begin
  select x.* into e from public.events x
   where x.id = p_event_id and x.status in ('confirmed', 'cancelled', 'done');
  if not found or coalesce(private.event_access(v_user, e), 'none') = 'none' then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  return private.write_people_report('event', e.id::text, null, p_reason, p_note, jsonb_build_object(
    'name', e.title, 'community_id', e.community_id,
    'community', (select c.name from public.communities c where c.id = e.community_id),
    'cafe', (select c.name from public.cafes c where c.id = e.cafe_id),
    'about', e.description, 'starts_at', e.starts_at, 'women_only', e.audience = 'women'));
end;
$$;

-- ---------------------------------------------------------------------------
-- For the team
-- ---------------------------------------------------------------------------

-- As in 20261225220000_people_reports.sql, with the "unsafe" reason of a community and the note of an answer.
create or replace function public.team_people_reports()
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
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'kind', g.kind, 'thing', g.thing, 'name', g.name,
                 'person', case when g.person_id is not null then jsonb_build_object(
                   'id', g.person_id, 'name', private.customer_name(g.person_id),
                   'suspended', private.is_suspended(g.person_id)) end,
                 'answer_by', g.answer_by, 'overdue', g.answer_by < now(), 'unsafe', g.unsafe,
                 'held', g.kind = 'photo' and g.n >= 2, 'reports', g.reports,
                 'page', case when g.person_id is not null then jsonb_build_object(
                   'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path,
                                'held', private.photo_held(p.id)) order by p.position, p.id), '[]'::jsonb)
                                from private.page_photos p where p.user_id = g.person_id and p.removed_at is null),
                   'prompts', private.shown_prompts(g.person_id)) end)
               order by g.answer_by < now() desc, g.unsafe desc, g.answer_by, g.kind, g.thing), '[]'::jsonb)
        from (
          -- A thing belongs to one person. Null when they left.
          select r.kind, r.thing, min(r.person_id::text)::uuid as person_id, min(r.answer_by) as answer_by,
                 count(*) as n,
                 bool_or(r.reason in ('Makes me feel unsafe', 'Someone made me feel unsafe')) as unsafe,
                 (array_agg(r.snapshot ->> 'name' order by r.created_at desc, r.id))[1] as name,
                 jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'note', r.note,
                   'created_at', r.created_at, 'answer_by', r.answer_by, 'snapshot', r.snapshot)
                   order by r.created_at, r.id) as reports
            from private.people_reports r
           where r.status = 'open'
           group by r.kind, r.thing
        ) g),
    'answered', (
      select coalesce(jsonb_agg(
               jsonb_build_object('id', a.id, 'kind', a.kind, 'status', a.status, 'reason', a.reason,
                 'name', a.snapshot ->> 'name', 'note', a.answer_note, 'answered_at', a.answered_at,
                 'answered_by', (select u.display_name from public.users u where u.id = a.answered_by))
               order by a.answered_at desc, a.id), '[]'::jsonb)
        from (select * from private.people_reports r where r.status <> 'open'
               order by r.answered_at desc, r.id limit 50) a),
    'suspended', (
      select coalesce(jsonb_agg(
               jsonb_build_object('person_id', s.user_id, 'name', private.customer_name(s.user_id),
                 'reason', s.reason, 'since', s.created_at,
                 'by', (select u.display_name from public.users u where u.id = s.suspended_by))
               order by s.created_at desc, s.id), '[]'::jsonb)
        from private.people_suspensions s where s.lifted_at is null));
end;
$$;

-- Answers the reports that were on screen, so one that came in meanwhile stays open. How many it answered.
-- What there is to do, such as hiding the community, the team does by itself: nothing follows from this.
create function public.team_answer_community_reports(p_report_ids uuid[], p_answer text, p_note text default '')
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n');
  v_count integer;
begin
  perform private.require_team();
  if p_answer is null or p_answer not in ('dismissed', 'actioned') then
    perform private.refuse_event('22023', 'answer', 'the answer is dismissed or actioned');
  end if;
  perform private.check_event_text(v_note, 300, 'note');
  if not exists (select 1 from private.people_reports r
                  where r.id = any (coalesce(p_report_ids, '{}')) and r.kind in ('community', 'event')) then
    perform private.refuse_event('P0002', 'not_found', 'no such report');
  end if;
  update private.people_reports r
     set status = p_answer, answer_note = v_note, answered_at = now(), answered_by = (select auth.uid())
   where r.id = any (p_report_ids) and r.kind in ('community', 'event') and r.status = 'open';
  get diagnostics v_count = row_count;
  if v_count = 0 then
    perform private.refuse_event('55000', 'report_answered', 'somebody answered this already');
  end if;
  return v_count;
end;
$$;

revoke all on function private.community_report_reasons() from public, anon, authenticated;
revoke all on function
  public.report_community(uuid, text, text), public.report_event(uuid, text, text),
  public.team_answer_community_reports(uuid[], text, text)
  from public, anon, authenticated;
grant execute on function
  public.report_community(uuid, text, text), public.report_event(uuid, text, text),
  public.team_answer_community_reports(uuid[], text, text)
  to authenticated, service_role;
