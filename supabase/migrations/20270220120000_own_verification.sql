-- Nobody answers their own request to be verified while somebody else can (docs/contracts/verification.md).
--
--   private.another_reviewer   whether a reviewer besides this one can answer such a request
--
-- Replaced, with only these additions:
--   private.waiting_verification, public.verification_queue   one's own request is there only for the only reviewer
--                                                             (from 20261229120000_verification_review.sql)
--   public.decide_verification                                and only with the answer they gave about themselves, once there
--                                                             is another reviewer at all (from the same)
--   private.verification_sent                                 nobody is told about their own (from
--                                                             20261229110000_verification_app.sql)
--   private.verification_changes_of, public.verification_request, public.verification_people
--                                                             own: the answer was given by the person themselves (from
--                                                             20261230150000_verification_changes.sql)
--
-- A new refusal: CF241 `own`.

create function private.another_reviewer(p_reviewer uuid, p_says_woman boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.verification_reviewers r
                  where r.user_id <> p_reviewer and not private.is_banned(r.user_id) and private.may_review(r.user_id, p_says_woman))
$$;
revoke all on function private.another_reviewer(uuid, boolean) from public, anon, authenticated;

create or replace function private.waiting_verification(p_reviewer uuid, p_try uuid)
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
  if t.user_id = p_reviewer and private.another_reviewer(p_reviewer, t.says_woman) then
    perform private.refuse_event('CF241', 'own', 'this is your own request, so another reviewer answers it');
  end if;
  if t.state <> 'waiting' then
    perform private.refuse_event('55000', 'answered', 'this request was answered in the meantime');
  end if;
  return t;
end;
$$;

create or replace function public.verification_queue(p_woman boolean default null)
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
         and not (t.user_id = v_user and private.another_reviewer(v_user, t.says_woman))
         and (p_woman is null or t.says_woman = p_woman)));
end;
$$;

create or replace function public.decide_verification(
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
  -- Nobody else can answer this one, but there is somebody who could answer the other kind.
  if t.user_id = v_user and p_approve and p_woman is distinct from t.says_woman
     and private.another_reviewer(v_user, p_woman) then
    perform private.refuse_event('CF241', 'own', 'this is your own request, so another reviewer answers it');
  end if;
  v_state := private.record_verification(t.id, p_approve, p_woman, p_reason, p_note, 'team', v_user);
  return jsonb_build_object('state', v_state, 'delete', (
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'bucket', d.bucket, 'path', d.path) order by d.id), '[]'::jsonb)
      from private.verification_deletions d where split_part(d.path, '/', 1) = t.user_id::text));
end;
$$;

create or replace function private.verification_sent(p_try uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.verification_tries;
  v_new_picture boolean;
begin
  select x.* into strict t from private.verification_tries x where x.id = p_try;
  v_new_picture := private.is_verified(t.user_id);
  perform private.tell(r.user_id, 'community',
      case when v_new_picture then 'A new picture to check' else 'Somebody new to verify' end,
      'The picture and the video are under Verification on the admin page.',
      null, 'verification_sent:' || t.id)
     from private.verification_reviewers r
    where private.may_review(r.user_id, t.says_woman)
      and not (r.user_id = t.user_id and private.another_reviewer(r.user_id, t.says_woman));
end;
$$;

create or replace function private.verification_changes_of(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('change', c.change, 'note', c.note, 'at', c.changed_at,
           'by', (select u.display_name from public.users u where u.id = c.changed_by),
           'approved_at', c.approved_at,
           'approved_by', (select u.display_name from public.users u where u.id = c.approved_by),
           'own', coalesce(c.approved_by = c.user_id, false))
           order by c.changed_at desc, c.id desc), '[]'::jsonb)
    from private.verification_changes c where c.user_id = p_user
$$;

create or replace function public.verification_request(p_try_id uuid)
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
               'own', coalesce(e.decided_by = e.user_id, false),
               'views', private.verification_views_of(e.id)) order by e.sent_at desc, e.id), '[]'::jsonb)
        from private.verification_tries e
        left join private.verification_reasons r on r.key = e.reason
       where e.user_id = t.user_id and e.sent_at is not null and e.id <> t.id),
    'changes', private.verification_changes_of(t.user_id),
    'reasons', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'text', r.text) order by r.position, r.key), '[]'::jsonb)
                  from private.verification_reasons r where r.active));
end;
$$;

create or replace function public.verification_people(p_search text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_all boolean;
  v_search text := private.plain_words(p_search);
begin
  perform private.require_reviewer_or_team();
  v_all := public.is_admin() or coalesce((select auth.role()), '') = 'service_role';
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'person_id', p.user_id, 'name', p.name, 'approved_at', p.decided_at,
             'approved_by', (select u.display_name from public.users u where u.id = p.decided_by),
             'own', coalesce(p.decided_by = p.user_id, false),
             'woman', p.woman, 'says_woman', p.says_woman,
             'picture', case when p.checker <> 'sample' then p.picture_path end,
             'changes', private.verification_changes_of(p.user_id)) order by p.decided_at desc, p.id)
      from (
        select t.*, private.customer_name(t.user_id) as name
          from private.verification_tries t
         where t.state = 'approved' and private.is_person(t.user_id) and t.user_id is distinct from v_me
           and (v_all or private.may_review(v_me, t.says_woman))
           and position(v_search in private.plain_words(private.customer_name(t.user_id))) > 0
         order by t.decided_at desc, t.id limit 50
      ) p
  ), '[]'::jsonb);
end;
$$;
