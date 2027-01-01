-- A photo for a page comes with a plain upload of one's own and in no other way (docs/contracts/people.md), as the files of
-- a verification do since 20261229100000. The day's limit then counts every file, and a file stays what it was when sent.
create or replace function private.may_add_photo(p_path text) returns boolean
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null
     or coalesce(current_setting('storage.operation', true), '') like any (array['%sign%', '%copy%', '%move%'])
     or private.photo_owner(p_path) is distinct from v_user or not private.is_person(v_user)
     or private.is_suspended(v_user) or not private.meeting_terms_accepted(v_user) then
    return false;
  end if;
  return (select count(*) from storage.objects o
           where o.bucket_id = 'person-photos' and o.name like v_user::text || '/%'
             and o.created_at > now() - interval '1 day') < 30;
end;
$$;
