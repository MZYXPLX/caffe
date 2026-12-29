-- Whether any owner of a café has a PIN, for the page in Manage café where its counter code is made. An
-- owner's PIN is what turns a counter phone off on the phone itself (20270118100000), so an owner with one
-- phone and no PIN is told before they use the code on it.
--
-- True or false and nothing else: not whose PIN it is, nor who has none. 42501 for anybody but a current
-- owner of that café, as in the rest of Manage café. Only the Commotion team sets PINs, as before.
create function public.owner_has_pin(p_cafe_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.cafe_owner_staff_id(p_cafe_id);
  return exists (
    select 1
      from public.cafe_staff s
      join private.staff_pins p on p.cafe_staff_id = s.id
     where s.cafe_id = p_cafe_id and s.role = 'owner' and s.removed_at is null
  );
end;
$$;

revoke all on function public.owner_has_pin(uuid) from public, anon;
grant execute on function public.owner_has_pin(uuid) to authenticated, service_role;
