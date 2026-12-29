-- Whether the owner who asks has a PIN at this café, for the page in Manage café where its counter code is
-- made. An owner's PIN is what turns a counter phone off on the phone itself (20270118100000), so an owner
-- with one phone and no PIN is told before they use the code on it. Another owner's PIN is no help to them.
--
-- True or false, and only about the caller: nothing about anybody else's PIN. 42501 for anybody but a
-- current owner of that café, as in the rest of Manage café. Only the Commotion team sets PINs, as before.
create function public.my_owner_pin_is_set(p_cafe_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Their own place on this café's staff. A PIN belongs to one of these, so one at another café is not it.
  v_staff constant uuid := private.cafe_owner_staff_id(p_cafe_id);
begin
  return exists (select 1 from private.staff_pins p where p.cafe_staff_id = v_staff);
end;
$$;

revoke all on function public.my_owner_pin_is_set(uuid) from public, anon;
grant execute on function public.my_owner_pin_is_set(uuid) to authenticated, service_role;
