-- The app is called Commotion (D1, 16 Dec 2026). The counter's name for a customer who has not
-- given one changes with it. The app looks for this exact text (isUnnamed in
-- app/src/lib/staffCopy.ts), so change the two together.
create or replace function private.customer_name(p_user_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((select u.display_name from public.users u where u.id = p_user_id), 'Commotion member')
$$;
