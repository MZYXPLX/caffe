-- Verifying people, for the app. docs/contracts/verification.md has every answer and refusal.
--
--   my_verification           what a person may know about themselves
--   start_verification        the turns, in an order picked here, and where the two files go
--   send_verification         sends the request, once
--   count_verification_step   seen and not_now; started and finished are counted here
--
-- To replace when an outside provider judges the video: private.verification_sent.

create function private.count_verification(p_step text)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into private.verification_counts as c (day, step, n) values (private.lahore_date(now()), p_step, 1)
  on conflict (day, step) do update set n = c.n + 1
$$;

-- What keeps a person from starting now: waiting, limit or suspended, and until when. Nulls when nothing
-- does. 3 requests and 10 starts in 24 hours.
create function private.verification_limits(p_user uuid, out blocked_by text, out again_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.is_suspended(p_user) or not private.may_have_verification(p_user) then
    blocked_by := 'suspended';
    return;
  end if;
  if exists (select 1 from private.verification_tries t where t.user_id = p_user and t.state = 'waiting') then
    blocked_by := 'waiting';
    return;
  end if;
  select greatest(
    (select t.sent_at from private.verification_tries t
      where t.user_id = p_user and t.sent_at > now() - interval '1 day' order by t.sent_at desc offset 2 limit 1),
    (select t.started_at from private.verification_tries t
      where t.user_id = p_user and t.started_at > now() - interval '1 day' order by t.started_at desc offset 9 limit 1)
  ) + interval '1 day' into again_at;
  if again_at is not null then
    blocked_by := 'limit';
  end if;
end;
$$;

create function private.require_may_verify(p_user uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.may_have_verification(p_user) then
    raise exception 'this account cannot be verified' using errcode = '42501';
  end if;
  perform private.require_not_suspended(p_user);
end;
$$;

create function public.my_verification()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_limit record;
  t private.verification_tries;
begin
  -- The last one that was sent. replaced is never the last: a newer one took its place.
  select x.* into t from private.verification_tries x
   where x.user_id = v_user and x.sent_at is not null
   order by x.sent_at desc, x.state = 'replaced', x.id limit 1;
  select * into v_limit from private.verification_limits(v_user);

  return jsonb_build_object(
    'verified', private.is_verified(v_user),
    'woman', private.is_verified_woman(v_user),
    'state', case when t.id is null then 'not_started' when t.state = 'replaced' then 'approved' else t.state end,
    'says_woman', t.says_woman,
    'sent_at', t.sent_at,
    'declined', case when t.state = 'declined' then jsonb_build_object('reason', t.reason,
      'text', (select r.text from private.verification_reasons r where r.key = t.reason),
      'note', t.note, 'at', t.decided_at) end,
    'picture', private.profile_picture(v_user, v_user),
    'new_picture', case when t.state = 'waiting' and t.checker <> 'sample' then t.picture_path end,
    'can_start', v_limit.blocked_by is null,
    'blocked_by', v_limit.blocked_by,
    'again_at', v_limit.again_at,
    'answer_hours', jsonb_build_object('from', '12:00', 'to', '22:00'));
end;
$$;

create function public.start_verification()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_open_for constant interval := interval '15 minutes';
  v_user uuid := private.lock_me();
  v_limit record;
  v_first boolean;
  t private.verification_tries;
begin
  perform private.require_may_verify(v_user);
  select * into v_limit from private.verification_limits(v_user);
  if v_limit.blocked_by = 'waiting' then
    perform private.refuse_event('CF160', 'waiting', 'the last request is not answered yet');
  elsif v_limit.blocked_by is not null then
    perform private.refuse_event('CF161', 'limit', 'too many tries, wait until ' || v_limit.again_at);
  end if;

  v_first := not exists (select 1 from private.verification_tries x
                          where x.user_id = v_user and private.lahore_date(x.started_at) = private.lahore_date(now()));
  update private.verification_tries x set state = 'expired' where x.user_id = v_user and x.state = 'open';
  -- The first byte of a random uuid is a fair coin, and one that nobody can work out beforehand.
  insert into private.verification_tries (user_id, turns, expires_at)
  values (v_user,
          case when get_byte(uuid_send(gen_random_uuid()), 0) < 128 then array['straight', 'left', 'right']
               else array['straight', 'right', 'left'] end,
          now() + c_open_for)
  returning * into t;
  if v_first then
    perform private.count_verification('started');
  end if;

  return jsonb_build_object(
    'id', t.id,
    'turns', to_jsonb(t.turns),
    'expires_at', t.expires_at,
    'video', jsonb_build_object('bucket', 'verification-videos', 'path', t.video_path,
      'max_bytes', 20 * 1024 * 1024, 'types', jsonb_build_array('video/mp4', 'video/quicktime'),
      'min_seconds', 2, 'max_seconds', 20),
    'picture', jsonb_build_object('bucket', 'verification-pictures', 'path', t.picture_path,
      'max_bytes', 5 * 1024 * 1024, 'types', jsonb_build_array('image/jpeg', 'image/png', 'image/webp')));
end;
$$;

-- What happens with a request that was just sent, in the same transaction. Now a person looks at it, so
-- the reviewers are told. A provider's job replaces this one function to hand the request on, and answers
-- through private.record_verification.
create function private.verification_sent(p_try uuid)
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
     from private.verification_reviewers r where private.may_review(r.user_id, t.says_woman);
end;
$$;

create function public.send_verification(p_try_id uuid, p_woman boolean, p_seconds numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
  v_first boolean;
  t private.verification_tries;
begin
  perform private.require_may_verify(v_user);
  select x.* into t from private.verification_tries x where x.id = p_try_id and x.user_id = v_user for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such try');
  end if;
  -- The same try again, after an answer that got lost.
  if t.sent_at is not null then
    return public.my_verification();
  end if;
  if t.state <> 'open' or t.expires_at <= now() then
    perform private.refuse_event('CF162', 'expired', 'these turns no longer count');
  end if;
  if p_woman is null then
    perform private.refuse_event('22023', 'woman', 'say whether you are a woman');
  end if;
  if p_seconds is null or p_seconds not between 2 and 20 then
    perform private.refuse_event('22023', 'seconds', 'a video is 2 to 20 seconds long');
  end if;
  if not private.verification_file_there('verification-videos', t.video_path) then
    perform private.refuse_event('CF163', 'no_video', 'the video was not uploaded');
  end if;
  if not private.verification_file_there('verification-pictures', t.picture_path) then
    perform private.refuse_event('CF163', 'no_picture', 'the picture was not uploaded');
  end if;

  v_first := not exists (select 1 from private.verification_tries x
                          where x.user_id = v_user and private.lahore_date(x.sent_at) = private.lahore_date(now()));
  update private.verification_tries x
     set state = 'waiting', says_woman = p_woman, seconds = p_seconds, sent_at = now()
   where x.id = t.id;
  if v_first then
    perform private.count_verification('finished');
  end if;
  perform private.verification_sent(t.id);
  return public.my_verification();
end;
$$;

create function public.count_verification_step(p_step text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_signed_in();
  if p_step is null or p_step not in ('seen', 'not_now') then
    perform private.refuse_event('22023', 'step', 'no such step');
  end if;
  perform private.count_verification(p_step);
end;
$$;

-- For my_data(): the person's requests, without the files and without who decided.
create function private.verification_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('state', t.state, 'started_at', t.started_at, 'sent_at', t.sent_at,
           'turns', to_jsonb(t.turns), 'says_woman', t.says_woman, 'decided_at', t.decided_at, 'woman', t.woman,
           'reason', r.text, 'note', t.note) order by t.started_at, t.id), '[]'::jsonb)
    from private.verification_tries t
    left join private.verification_reasons r on r.key = t.reason
   where t.user_id = p_user
$$;

revoke all on function
  private.count_verification(text), private.verification_limits(uuid), private.require_may_verify(uuid),
  private.verification_sent(uuid), private.verification_data(uuid)
  from public, anon, authenticated;
revoke all on function
  public.my_verification(), public.start_verification(), public.send_verification(uuid, boolean, numeric),
  public.count_verification_step(text)
  from public, anon, authenticated;
grant execute on function
  public.my_verification(), public.start_verification(), public.send_verification(uuid, boolean, numeric),
  public.count_verification_step(text)
  to authenticated, service_role;
