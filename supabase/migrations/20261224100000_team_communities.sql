-- B5: what the admin's communities page needs from the server. The team already writes
-- communities and community_roles under row security, which is enough to create and edit a
-- community and to change a role. The two functions below are for the writes that need more than
-- one row looked at or written: an organiser is also a member, and the last one does not leave
-- by accident.
--
-- Refusals raise. DETAIL holds the word the admin turns into copy. By SQLSTATE:
--   42501  not the Commotion team
--   P0002  not_found      no such community, or this person does not run it
--          no_account     nobody has signed in with this number
--   23505  already_runs   this person is already an organiser or co-host here
--   23514  three_already  the community has three organisers and co-hosts
--          last_one       nobody would be left, and p_last_ok is not true

-- ---------------------------------------------------------------------------
-- Adds the person with this +92 number (E.164) as an organiser or co-host, and as a member if they
-- had not joined.
-- ---------------------------------------------------------------------------
create function public.team_add_organiser(
  p_community_id uuid,
  p_phone text,
  p_role public.community_role,
  p_display_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  perform private.require_team();
  -- The same lock as the at most three trigger takes.
  perform 1 from public.communities c where c.id = p_community_id for update;
  if not found then
    raise exception 'no such community' using errcode = 'P0002', detail = 'not_found';
  end if;
  select u.id into v_user from public.users u where u.phone = p_phone;
  if not found then
    raise exception 'nobody has signed in with this number' using errcode = 'P0002', detail = 'no_account';
  end if;
  if exists (select 1 from public.community_roles r
              where r.community_id = p_community_id and r.user_id = v_user) then
    raise exception 'already runs this community' using errcode = '23505', detail = 'already_runs';
  end if;
  if (select count(*) from public.community_roles r where r.community_id = p_community_id) >= 3 then
    raise exception 'a community has at most three organisers and co-hosts'
      using errcode = '23514', detail = 'three_already';
  end if;

  insert into public.community_roles (community_id, user_id, role, display_name)
  values (p_community_id, v_user, p_role, btrim(p_display_name));
  insert into public.community_members (community_id, user_id)
  values (p_community_id, v_user)
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Takes the role away. The person stays a member and can then leave by themselves. p_last_ok says
-- the team has seen that nobody will be left to run the community.
-- ---------------------------------------------------------------------------
create function public.team_remove_organiser(p_community_id uuid, p_user_id uuid, p_last_ok boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  -- Two people removed at once are counted one after the other.
  perform 1 from public.communities c where c.id = p_community_id for update;
  if not exists (select 1 from public.community_roles r
                  where r.community_id = p_community_id and r.user_id = p_user_id) then
    raise exception 'does not run this community' using errcode = 'P0002', detail = 'not_found';
  end if;
  if p_last_ok is not true
     and (select count(*) from public.community_roles r where r.community_id = p_community_id) = 1 then
    raise exception 'nobody would be left to run this community'
      using errcode = '23514', detail = 'last_one';
  end if;

  delete from public.community_roles r
   where r.community_id = p_community_id and r.user_id = p_user_id;
end;
$$;

revoke all on function
  public.team_add_organiser(uuid, text, public.community_role, text),
  public.team_remove_organiser(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.team_add_organiser(uuid, text, public.community_role, text),
  public.team_remove_organiser(uuid, uuid, boolean)
  to authenticated, service_role;
