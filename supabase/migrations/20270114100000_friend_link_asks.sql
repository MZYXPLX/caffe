-- A friend link asks first: the app shows whose code it is, and add_friend runs when the person says so
-- (docs/contracts/friends.md). The scanner goes on calling add_friend by itself.

-- It changes nothing about the code. One answer for every code that adds nobody: it ran out, was never one,
-- is a friend's already, or the other person cannot be added. A try that finds nobody counts as in add_friend
-- (20261231100000_friends.sql), towards the same limit: keep the two numbers here the same as there.
create function public.look_at_friend_code(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_wrong_max constant integer := 10;
  c_wrong_in constant interval := interval '15 minutes';
  v_user uuid := private.require_signed_in();
  v_code text := (regexp_match(lower(btrim(coalesce(p_code, ''))),
                               '^(?:https://thecommotion\.app/f/)?([0-9a-f]{32})/?$'))[1];
  v_owner uuid;
  -- Without the id: nothing here leads to the person's page.
  v_person jsonb;
  v_again timestamptz;
begin
  if not private.is_person(v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  -- The same lock as add_friend: the limit holds for the two together, also at the same moment.
  perform pg_advisory_xact_lock(hashtext('commotion.friend_tries'), hashtext(v_user::text));
  select t.tried_at + c_wrong_in into v_again from private.friend_tries t
   where t.user_id = v_user and t.kind = 'wrong' and t.tried_at > now() - c_wrong_in
   order by t.tried_at desc, t.id desc offset c_wrong_max - 1 limit 1;
  if found then
    return jsonb_build_object('status', 'wait', 'try_again_at', v_again);
  end if;

  select k.user_id into v_owner from private.friend_codes k where k.code = v_code and k.expires_at > now();
  if v_owner = v_user then
    return jsonb_build_object('status', 'yourself');
  end if;
  v_person := private.person_tag(v_user, v_owner) - 'id';
  if v_person is not null and exists (
       select 1 from private.person_blocks b where b.user_id = v_user and b.blocked_user_id = v_owner) then
    return jsonb_build_object('status', 'you_blocked', 'person', v_person);
  end if;
  if v_person is null or private.blocked_between(v_user, v_owner) or private.are_friends(v_user, v_owner) then
    insert into private.friend_tries (user_id, kind) values (v_user, 'wrong');
    return jsonb_build_object('status', 'wrong_code');
  end if;
  return jsonb_build_object('status', 'person', 'person', v_person);
end;
$$;

revoke all on function public.look_at_friend_code(text) from public, anon, authenticated;
grant execute on function public.look_at_friend_code(text) to authenticated, service_role;
