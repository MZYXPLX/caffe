-- Verified and unverified people for tests and for the sample world. Every function refuses unless
-- private.test_database has its row, and a trigger on private.verification_tries refuses such rows as
-- well, so nobody can be verified this way in production. supabase/README.md says how to use them.
--
--   private.sample_set_verification   any person, from the SQL editor
--   private.sample_verification       the sample people, two in three of them
--   test_set_my_verification          the signed-in person, from the app

-- A clean start in this state, with no picture and no video. Nobody is told.
create function private.sample_set_verification(p_user uuid, p_state text, p_woman boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sample_guard();
  if p_state is null or p_state not in ('not_started', 'waiting', 'approved', 'declined') then
    perform private.refuse_event('22023', 'state', 'no such state');
  end if;
  if not private.is_person(p_user) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  delete from private.verification_tries t where t.user_id = p_user;
  if p_state = 'not_started' then
    return;
  end if;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, checker,
                                          decided_at, woman, reason)
  values (p_user, array['straight', 'left', 'right'], now(), p_state, coalesce(p_woman, false), 8, now(), 'sample',
          case when p_state <> 'waiting' then now() end,
          case when p_state = 'approved' then coalesce(p_woman, false) end,
          case when p_state = 'declined' then 'turns' end);
end;
$$;

-- Two in three sample people verified, half of those as women. Not a real account. How many are verified.
create function private.sample_verification(p_seed integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_verified boolean;
  r record;
begin
  perform private.sample_guard();
  for r in select x.id from private.sample_rows x join public.users u on u.id = x.id where x.kind = 'user' order by x.id loop
    v_verified := private.sample_rand(p_seed, 'verified ' || r.id) < 2.0 / 3;
    perform private.sample_set_verification(r.id, case when v_verified then 'approved' else 'not_started' end,
      private.sample_rand(p_seed, 'woman ' || r.id) < 0.5);
    v_count := v_count + v_verified::integer;
  end loop;
  return v_count;
end;
$$;

create function public.test_set_my_verification(p_state text, p_woman boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  perform private.sample_set_verification(v_user, p_state, p_woman);
  return public.my_verification();
end;
$$;

revoke all on function
  private.sample_set_verification(uuid, text, boolean), private.sample_verification(integer)
  from public, anon, authenticated;
revoke all on function public.test_set_my_verification(text, boolean) from public, anon, authenticated;
grant execute on function public.test_set_my_verification(text, boolean) to authenticated, service_role;
