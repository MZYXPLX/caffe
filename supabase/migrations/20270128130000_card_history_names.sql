-- Who gave the punches, in the history of a card (10.3): "24 Oct, 8:40 am, by Bilal".
--
-- Nobody but the team and a café's owner reads public.cafe_staff, so a visit had a barista without a name. This says the
-- name on the badge, its first word, for the person's own visits and nobody else's: they stood in front of that barista.
-- Never which staff member it was, the role or anything of the account behind it.
--
--   public.my_visit_baristas   the newest 200 visits, as many as the app reads of a card's history

-- Null for somebody whose account is gone: public.cafe_staff keeps the row as "Former staff".
create function private.badge_name(p_staff_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(split_part(btrim(s.display_name), ' ', 1), '')
    from public.cafe_staff s where s.id = p_staff_id and s.display_name <> 'Former staff'
$$;

create function public.my_visit_baristas()
returns table (visit_id uuid, given_by text, undone_by text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := private.require_signed_in();
begin
  return query
    select v.id, private.badge_name(v.staff_id), private.badge_name(v.undone_staff_id)
      from public.visits v where v.user_id = v_user order by v.created_at desc limit 200;
end;
$$;

revoke all on function private.badge_name(uuid), public.my_visit_baristas() from public, anon, authenticated;
grant execute on function public.my_visit_baristas() to authenticated;
