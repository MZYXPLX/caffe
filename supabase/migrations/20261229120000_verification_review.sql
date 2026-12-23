-- Verifying people, for the reviewers. The page is admin/src/app/(review)/verification.
--
--   is_verification_reviewer   whether the caller is one
--   verification_numbers       counts by day, how many wait, files that are not deleted: also for admins
--   verification_queue, verification_request
--   open_verification_video    writes down who looked, and only then storage makes a link
--   decide_verification        approves or declines
--
-- private.record_verification is the one place where a request becomes approved or declined. An outside
-- provider answers through it as well.

create function private.require_reviewer()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if not private.is_person(v_user)
     or not exists (select 1 from private.verification_reviewers r where r.user_id = v_user) then
    raise exception 'only a reviewer can do this' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

-- For what has no people in it: a reviewer, an admin or the server itself.
create function private.require_reviewer_or_team()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from private.verification_reviewers r where r.user_id = (select auth.uid())) then
    perform private.require_team();
  end if;
end;
$$;

-- A request that waits, for this reviewer. One outside their scope does not exist for them.
create function private.waiting_verification(p_reviewer uuid, p_try uuid)
returns private.verification_tries
language plpgsql
stable
set search_path = ''
as $$
declare
  t private.verification_tries;
begin
  select x.* into t from private.verification_tries x where x.id = p_try and x.sent_at is not null;
  if not found or not private.may_review(p_reviewer, t.says_woman) then
    perform private.refuse_event('P0002', 'not_found', 'no such request');
  end if;
  if t.state <> 'waiting' then
    perform private.refuse_event('55000', 'answered', 'this request was answered in the meantime');
  end if;
  return t;
end;
$$;

create function private.verification_views_of(p_try uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('by', u.display_name, 'at', w.viewed_at) order by w.viewed_at, w.id), '[]'::jsonb)
    from private.verification_views w
    left join public.users u on u.id = w.viewer_id
   where w.try_id = p_try
$$;

create function public.is_verification_reviewer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_person((select auth.uid()))
     and exists (select 1 from private.verification_reviewers r where r.user_id = (select auth.uid()))
$$;

create function public.verification_numbers()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_reviewer_or_team();
  return jsonb_build_object(
    'waiting', (select count(*) from private.verification_tries t where t.state = 'waiting'),
    'oldest_at', (select min(t.sent_at) from private.verification_tries t where t.state = 'waiting'),
    'days', (
      select jsonb_agg(jsonb_build_object('day', d.day,
               'seen', coalesce(c.seen, 0), 'started', coalesce(c.started, 0),
               'finished', coalesce(c.finished, 0), 'not_now', coalesce(c.not_now, 0)) order by d.day desc)
        from (select private.lahore_date(now()) - n as day from generate_series(0, 13) n) d
        left join lateral (
          select sum(k.n) filter (where k.step = 'seen') as seen, sum(k.n) filter (where k.step = 'started') as started,
                 sum(k.n) filter (where k.step = 'finished') as finished, sum(k.n) filter (where k.step = 'not_now') as not_now
            from private.verification_counts k where k.day = d.day) c on true),
    'not_deleted', (
      select coalesce(jsonb_agg(jsonb_build_object('id', d.id,
               'kind', case d.bucket when 'verification-videos' then 'video' else 'picture' end,
               'since', d.queued_at, 'tries', d.tries, 'last_error', d.last_error,
               'late', d.queued_at < now() - interval '1 hour') order by d.queued_at, d.id), '[]'::jsonb)
        from private.verification_deletions d
       where private.verification_file_there(d.bucket, d.path)));
end;
$$;

create function public.verification_queue(p_woman boolean default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_reviewer();
begin
  return jsonb_build_object(
    'scope', (select r.scope from private.verification_reviewers r where r.user_id = v_user),
    'waiting', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', private.customer_name(t.user_id), 'sent_at', t.sent_at, 'says_woman', t.says_woman,
               'new_picture', private.is_verified(t.user_id),
               'earlier', (select count(*) from private.verification_tries e
                            where e.user_id = t.user_id and e.sent_at is not null and e.id <> t.id),
               'video_there', private.verification_file_there('verification-videos', t.video_path))
               order by t.sent_at, t.id), '[]'::jsonb)
        from private.verification_tries t
       where t.state = 'waiting' and private.may_review(v_user, t.says_woman)
         and (p_woman is null or t.says_woman = p_woman)));
end;
$$;

create function public.verification_request(p_try_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_reviewer();
  t private.verification_tries := private.waiting_verification(v_user, p_try_id);
  v_name text := private.customer_name(t.user_id);
begin
  return jsonb_build_object(
    'id', t.id,
    'person', (select jsonb_build_object('id', u.id, 'name', v_name, 'initials', private.initials(v_name),
                 'since', u.created_at, 'suspended', private.is_suspended(u.id)) from public.users u where u.id = t.user_id),
    'sent_at', t.sent_at,
    'says_woman', t.says_woman,
    'turns', to_jsonb(t.turns),
    'seconds', t.seconds,
    'video', jsonb_build_object('there', private.verification_file_there('verification-videos', t.video_path)),
    'picture', jsonb_build_object('path', t.picture_path,
      'there', private.verification_file_there('verification-pictures', t.picture_path)),
    'picture_in_use', (select a.picture_path from private.verification_tries a
                        where a.user_id = t.user_id and a.state = 'approved' and a.checker <> 'sample'),
    'views', private.verification_views_of(t.id),
    'earlier', (
      select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'sent_at', e.sent_at, 'state', e.state,
               'turns', to_jsonb(e.turns), 'says_woman', e.says_woman, 'woman', e.woman,
               'reason', r.text, 'note', e.note, 'decided_at', e.decided_at,
               'decided_by', (select u.display_name from public.users u where u.id = e.decided_by),
               'views', private.verification_views_of(e.id)) order by e.sent_at desc, e.id), '[]'::jsonb)
        from private.verification_tries e
        left join private.verification_reasons r on r.key = e.reason
       where e.user_id = t.user_id and e.sent_at is not null and e.id <> t.id),
    'reasons', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'text', r.text) order by r.position, r.key), '[]'::jsonb)
                  from private.verification_reasons r where r.active));
end;
$$;

create function public.open_verification_video(p_try_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_reviewer();
  t private.verification_tries := private.waiting_verification(v_user, p_try_id);
begin
  if not private.verification_file_there('verification-videos', t.video_path) then
    perform private.refuse_event('55000', 'no_video', 'the video of this request is missing');
  end if;
  insert into private.verification_views (try_id, viewer_id) values (t.id, v_user);
  return jsonb_build_object('bucket', 'verification-videos', 'path', t.video_path);
end;
$$;

-- The state it ends in. p_checker says who judged: team, or a provider's name.
create function private.record_verification(
  p_try uuid, p_approve boolean, p_woman boolean, p_reason text, p_note text, p_checker text, p_by uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_verified boolean;
  v_note text := btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n');
  v_reason text;
  t private.verification_tries;
begin
  -- The person first, as everything the person does here.
  select x.user_id into v_user from private.verification_tries x where x.id = p_try;
  perform 1 from public.users u where u.id = v_user for update;
  select x.* into t from private.verification_tries x where x.id = p_try for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such request');
  end if;
  if t.state <> 'waiting' then
    perform private.refuse_event('55000', 'answered', 'this request was answered in the meantime');
  end if;
  v_verified := private.is_verified(v_user);

  if coalesce(p_approve, false) then
    if p_woman is null then
      perform private.refuse_event('22023', 'woman', 'confirm whether this person is a woman');
    end if;
    if not private.verification_file_there('verification-videos', t.video_path)
       or not private.verification_file_there('verification-pictures', t.picture_path) then
      perform private.refuse_event('55000', 'no_video', 'without a video and a picture there is nothing to approve');
    end if;
    update private.verification_tries x set state = 'replaced' where x.user_id = v_user and x.state = 'approved';
    update private.verification_tries x
       set state = 'approved', woman = p_woman, checker = p_checker, decided_at = now(), decided_by = p_by
     where x.id = t.id;
    perform private.tell(v_user, 'community',
      case when v_verified then 'Your new picture is approved' else 'You are verified' end,
      case when v_verified then 'People see it from now on.' else 'You can join and start events and hangouts now.' end,
      '{"screen": "verification"}', 'verification:' || t.id);
    return 'approved';
  end if;

  select r.text into v_reason from private.verification_reasons r where r.key = p_reason and r.active;
  if v_reason is null then
    perform private.refuse_event('22023', 'reason', 'choose a reason from the list');
  end if;
  perform private.check_event_text(v_note, 300, 'note');
  if p_reason = 'other' and v_note = '' then
    perform private.refuse_event('22023', 'note', 'say what the reason is');
  end if;
  update private.verification_tries x
     set state = 'declined', reason = p_reason, note = v_note, decided_at = now(), decided_by = p_by,
         checker = case when x.checker = 'sample' then x.checker else p_checker end
   where x.id = t.id;
  perform private.tell(v_user, 'community',
    case when v_verified then 'Your new picture was not approved' else 'We could not verify you yet' end,
    case when v_verified then 'Your picture stays as it was.' else 'You can try again.' end || ' The reason: '
      || case when p_reason = 'other' then v_note else concat_ws('. ', v_reason, nullif(v_note, '')) end,
    '{"screen": "verification"}', 'verification:' || t.id);
  return 'declined';
end;
$$;

create function public.decide_verification(
  p_try_id uuid, p_approve boolean, p_woman boolean default null, p_reason text default null, p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_reviewer();
  t private.verification_tries := private.waiting_verification(v_user, p_try_id);
  v_state text;
begin
  v_state := private.record_verification(t.id, p_approve, p_woman, p_reason, p_note, 'team', v_user);
  return jsonb_build_object('state', v_state, 'delete', (
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'bucket', d.bucket, 'path', d.path) order by d.id), '[]'::jsonb)
      from private.verification_deletions d where split_part(d.path, '/', 1) = t.user_id::text));
end;
$$;

revoke all on function
  private.require_reviewer(), private.require_reviewer_or_team(), private.waiting_verification(uuid, uuid),
  private.verification_views_of(uuid),
  private.record_verification(uuid, boolean, boolean, text, text, text, uuid)
  from public, anon, authenticated;
revoke all on function
  public.is_verification_reviewer(), public.verification_numbers(), public.verification_queue(boolean),
  public.verification_request(uuid), public.open_verification_video(uuid),
  public.decide_verification(uuid, boolean, boolean, text, text)
  from public, anon, authenticated;
grant execute on function
  public.is_verification_reviewer(), public.verification_numbers(), public.verification_queue(boolean),
  public.verification_request(uuid), public.open_verification_video(uuid),
  public.decide_verification(uuid, boolean, boolean, text, text)
  to authenticated, service_role;
