-- The hidden test login, an account with an address and a password, never gets a role it should not
-- have, whoever tries to give it one and however: a link, the admin, or SQL by hand.
--   the team                            never, on any database
--   owner, barista, organiser, co-host  only where private.sign_in_settings.test_logins is 'staff'
-- CF101 test_login otherwise.

create function private.no_role_for_test_login()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and private.is_test_login(new.user_id)
     and (tg_table_name = 'admins' or private.test_logins() <> 'staff') then
    perform private.refuse_event('CF101', 'test_login', 'a test login may not have this role');
  end if;
  return new;
end;
$$;
revoke all on function private.no_role_for_test_login() from public, anon, authenticated;

create trigger no_role_for_test_login before insert or update of user_id on public.admins
  for each row execute function private.no_role_for_test_login();
create trigger no_role_for_test_login before insert or update of user_id, role on public.cafe_staff
  for each row execute function private.no_role_for_test_login();
create trigger no_role_for_test_login before insert or update of user_id, role on public.community_roles
  for each row execute function private.no_role_for_test_login();
