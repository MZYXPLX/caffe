-- M11b, first part: reporting a person or a photo (7.20, 21.19), and what the Commotion team does about
-- it. The contract is docs/contracts/people.md.
--
-- For the app:   report_person, report_page_photo
-- For the team:  team_people_reports, team_dismiss_people_reports, team_remove_page_photo,
--                team_clear_page_prompt, team_suspend_person, team_lift_suspension
-- For the hangouts job:  private.write_people_report and private.answer_people_reports take the kinds
--                hangout and message too
--
-- A report keeps the thing as it was, so it can be judged after it changed. Nobody is told who sent
-- one, and the person it is about hears nothing until the team acts. Removing hides and keeps the row.

-- Writes a report, or gives the one the caller has already: {id, status, answer_by}. One open report
-- per person and thing. A photo or a message cannot change, so an answered one is not asked again.
create function private.write_people_report(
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
  v_report private.people_reports;
begin
  if p_person = v_user then
    perform private.refuse_event('22023', 'yourself', 'this is you');
  end if;
  if p_reason is null or p_reason <> all (private.people_report_reasons()) then
    perform private.refuse_event('22023', 'reason', 'no such reason');
  end if;
  perform private.check_event_text(v_note, 300, 'note');

  if p_kind in ('photo', 'message') then
    select r.* into v_report from private.people_reports r
     where r.reporter_id = v_user and r.kind = p_kind and r.thing = p_thing
     order by r.created_at desc limit 1;
  end if;
  if v_report.id is null then
    insert into private.people_reports (kind, thing, person_id, reporter_id, reason, note, snapshot)
    values (p_kind, p_thing, p_person, v_user, p_reason, v_note, p_snapshot)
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

-- Allowed for whoever met them in a hangout, or blocked or hid them, also when they blocked the caller:
-- a block must not be a way to keep somebody from reporting.
create function public.report_person(p_person_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_other_person(p_person_id);
begin
  if private.hangout_tie(v_user, p_person_id) is null
     and not exists (select 1 from private.person_blocks k where k.user_id = v_user and k.blocked_user_id = p_person_id)
     and not exists (select 1 from public.hidden_people h where h.user_id = v_user and h.hidden_user_id = p_person_id) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  return private.write_people_report('person', p_person_id::text, p_person_id, p_reason, p_note, jsonb_build_object(
    'name', private.customer_name(p_person_id), 'photos', private.shown_photos(p_person_id, true),
    'prompts', private.shown_prompts(p_person_id)));
end;
$$;

create function public.report_page_photo(p_photo_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_photo private.page_photos;
begin
  select p.* into v_photo from private.page_photos p where p.id = p_photo_id and p.removed_at is null;
  if not found or not private.may_open_page(v_user, v_photo.user_id) then
    perform private.refuse_event('P0002', 'not_found', 'no such photo');
  end if;
  return private.write_people_report('photo', v_photo.id::text, v_photo.user_id, p_reason, p_note, jsonb_build_object(
    'name', private.customer_name(v_photo.user_id), 'id', v_photo.id, 'path', v_photo.path));
end;
$$;

-- ---------------------------------------------------------------------------
-- The team
-- ---------------------------------------------------------------------------

-- {open, answered, suspended}. Who reported is not given, as in team_review_reports.
create function public.team_people_reports()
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
                 count(*) as n, bool_or(r.reason = 'Makes me feel unsafe') as unsafe,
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
                 'name', a.snapshot ->> 'name', 'answered_at', a.answered_at,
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

-- Answers the reports given and every open one on the thing, which can be null. How many it answered.
create function private.answer_people_reports(p_ids uuid[], p_kind text, p_thing text, p_status text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update private.people_reports r
     set status = p_status, answered_at = now(), answered_by = (select auth.uid())
   where r.status = 'open'
     and (r.id = any (coalesce(p_ids, '{}')) or (r.kind = p_kind and r.thing = p_thing));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- A reason, tidied. The person reads it.
create function private.team_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_reason text := btrim(replace(coalesce(p_reason, ''), E'\r\n', E'\n'), E' \t\n');
begin
  if char_length(v_reason) not between 1 and 300 then
    perform private.refuse_event('22023', 'reason', 'a reason has 1 to 300 characters');
  end if;
  return v_reason;
end;
$$;

-- Nothing is wrong, or nothing needs doing. It takes the reports that were on screen, so one that came
-- in meanwhile stays open. A photo that was held back shows again.
create function public.team_dismiss_people_reports(p_report_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  if coalesce(cardinality(p_report_ids), 0) = 0 then
    perform private.refuse_event('22023', 'reports', 'give at least one report');
  end if;
  if not exists (select 1 from private.people_reports r where r.id = any (p_report_ids)) then
    perform private.refuse_event('P0002', 'not_found', 'no such report');
  end if;
  return private.answer_people_reports(p_report_ids, null, null, 'dismissed');
end;
$$;

-- Notices have no target yet: the app's page screen adds one when it is there.
create function public.team_remove_page_photo(p_photo_id uuid, p_reason text, p_report_ids uuid[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_photo private.page_photos;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  select p.* into v_photo from private.page_photos p where p.id = p_photo_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such photo');
  end if;
  if v_photo.removed_by_team then
    perform private.refuse_event('55000', 'removed', 'the team removed this photo before');
  end if;
  -- Also one the person took off already, so that it cannot come back.
  update private.page_photos p
     set removed_at = coalesce(p.removed_at, now()), removed_by_team = true, removed_reason = v_reason,
         removed_by = (select auth.uid())
   where p.id = p_photo_id;
  perform private.answer_people_reports(p_report_ids, 'photo', p_photo_id::text, 'photo_removed');
  perform private.tell(v_photo.user_id, 'community', 'The Commotion team removed a photo from your page', v_reason,
    null, 'page_photo:' || p_photo_id);
end;
$$;

create function public.team_clear_page_prompt(
  p_person_id uuid, p_prompt text, p_reason text, p_report_ids uuid[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_id uuid;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  update private.page_prompts p
     set removed_at = now(), removed_by_team = true, removed_reason = v_reason, removed_by = (select auth.uid())
   where p.user_id = p_person_id and p.prompt = p_prompt and p.removed_at is null
  returning p.id into v_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such answer on this page');
  end if;
  perform private.answer_people_reports(p_report_ids, null, null, 'prompt_cleared');
  perform private.tell(p_person_id, 'community', 'The Commotion team removed an answer from your page', v_reason,
    null, 'page_prompt:' || v_id);
end;
$$;

create function public.team_suspend_person(p_person_id uuid, p_reason text, p_report_ids uuid[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_id uuid;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  if not private.is_person(p_person_id) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  insert into private.people_suspensions (user_id, reason, suspended_by)
  values (p_person_id, v_reason, (select auth.uid()))
  on conflict (user_id) where lifted_at is null do nothing
  returning id into v_id;
  if not found then
    perform private.refuse_event('55000', 'already_suspended', 'this person is suspended already');
  end if;
  perform private.answer_people_reports(p_report_ids, null, null, 'suspended');
  perform private.tell(p_person_id, 'community', 'You cannot use hangouts, photos and messages for now', v_reason,
    null, 'suspended:' || v_id);
end;
$$;

create function public.team_lift_suspension(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_team();
  update private.people_suspensions s set lifted_at = now(), lifted_by = (select auth.uid())
   where s.user_id = p_person_id and s.lifted_at is null
  returning s.id into v_id;
  if not found then
    perform private.refuse_event('55000', 'not_suspended', 'this person is not suspended');
  end if;
  perform private.tell(p_person_id, 'community', 'You can use hangouts, photos and messages again',
    'The Commotion team lifted your suspension.', null, 'suspension_lifted:' || v_id);
end;
$$;

revoke all on function
  private.write_people_report(text, text, uuid, text, text, jsonb),
  private.answer_people_reports(uuid[], text, text, text), private.team_reason(text)
  from public, anon, authenticated;
revoke all on function
  public.report_person(uuid, text, text), public.report_page_photo(uuid, text, text), public.team_people_reports(),
  public.team_dismiss_people_reports(uuid[]), public.team_remove_page_photo(uuid, text, uuid[]),
  public.team_clear_page_prompt(uuid, text, text, uuid[]), public.team_suspend_person(uuid, text, uuid[]),
  public.team_lift_suspension(uuid)
  from public, anon, authenticated;
grant execute on function
  public.report_person(uuid, text, text), public.report_page_photo(uuid, text, text), public.team_people_reports(),
  public.team_dismiss_people_reports(uuid[]), public.team_remove_page_photo(uuid, text, uuid[]),
  public.team_clear_page_prompt(uuid, text, text, uuid[]), public.team_suspend_person(uuid, text, uuid[]),
  public.team_lift_suspension(uuid)
  to authenticated, service_role;
