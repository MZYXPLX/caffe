-- M2c: the admin site needs to show which staff have a PIN, so the Caffe team can see who still
-- needs one before a café goes live. private.staff_pins stays unreadable by every client role;
-- this returns only which staff rows have a PIN and when it was last set, never the hash.

create or replace function public.staff_pin_status(p_cafe_id uuid)
returns table (cafe_staff_id uuid, pin_set_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'only the Caffe team can see which staff have a PIN' using errcode = '42501';
  end if;

  return query
    select p.cafe_staff_id, p.updated_at
      from private.staff_pins p
      join public.cafe_staff s on s.id = p.cafe_staff_id
     where s.cafe_id = p_cafe_id;
end;
$$;

revoke all on function public.staff_pin_status(uuid) from public, anon;
grant execute on function public.staff_pin_status(uuid) to authenticated, service_role;
