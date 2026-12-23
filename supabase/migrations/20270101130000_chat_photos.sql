-- The chat, fourth part: photos.
--
-- The bucket is private and has no policy to add a file: the one way in is the edge function
-- supabase/functions/chat-photo, which takes the hidden details out of a photo (where and when it was
-- taken, the phone) and only then stores it, with the service role. So it does not depend on the app.
--
--   start_chat_photo    for the function, as the person who sends: may they, and where does it go
--   finish_chat_photo   for the function, service role: the file is there
--
-- A file is <person id>/<photo id>.jpg, so that the erase finds it (docs/contracts/erase-and-ban.md).
-- Reading goes through a policy, as for photos on a page: the app makes a link for a minute, and the
-- policy is asked each time one is made.

create function public.start_chat_photo()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_id uuid := gen_random_uuid();
  v_path text := v_user || '/' || v_id || '.jpg';
begin
  perform private.require_meeting(v_user);
  perform private.chat_limit(v_user, 'photos_day', 60, interval '1 day', 'photos');
  insert into private.chat_photos (id, user_id, path) values (v_id, v_user, v_path);
  return jsonb_build_object('id', v_id, 'path', v_path);
end;
$$;

-- Whether there was a photo waiting for its file.
create function public.finish_chat_photo(p_photo_id uuid, p_width integer, p_height integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update private.chat_photos p set ready_at = now(), width = p_width, height = p_height
   where p.id = p_photo_id and p.ready_at is null and p.user_id is not null;
  return found;
end;
$$;

-- Whoever can see the message now, unless the photo is held back, which its sender does not notice. And whoever of the team opened a
-- report with this photo in its copy, which is in the log; the team has no other way to a photo here.
create function private.may_read_chat_photo(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_photo private.chat_photos;
  v_message private.chat_messages;
begin
  if v_viewer is null or not private.is_person(v_viewer) or private.is_banned(v_viewer) then
    return false;
  end if;
  -- The storage service says what it is doing. Nobody lists a folder: paths come with the messages.
  if coalesce(current_setting('storage.operation', true), '') like '%list%' then
    return false;
  end if;
  select p.* into v_photo from private.chat_photos p where p.path = p_path;
  if not found then
    return false;
  end if;
  if public.is_admin() and exists (
    select 1 from private.chat_report_messages c
      join private.chat_report_openings o on o.report_id = c.report_id
     where c.photo_id = v_photo.id and o.opened_by = v_viewer) then
    return true;
  end if;
  select m.* into v_message from private.chat_messages m where m.photo_id = v_photo.id and m.deleted_at is null;
  if not found or v_photo.user_id is null
     or (v_photo.user_id <> v_viewer and private.chat_photo_held(v_message.id)) then
    return false;
  end if;
  return exists (select 1 from private.chats_of(v_viewer, v_message.chat_id) me where private.chat_sees(me, v_message));
end;
$$;

revoke all on function private.may_read_chat_photo(text) from public, anon, authenticated;
grant execute on function private.may_read_chat_photo(text) to authenticated;
revoke all on function public.start_chat_photo(), public.finish_chat_photo(uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.start_chat_photo() to authenticated;
grant execute on function public.finish_chat_photo(uuid, integer, integer) to service_role;

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'no storage here: the bucket chat-photos and its policy are left out';
    return;
  end if;
  execute $sql$
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('chat-photos', 'chat-photos', false, 5 * 1024 * 1024, array['image/jpeg'])
    on conflict (id) do update
      set public = excluded.public, file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types
  $sql$;
  execute $sql$
    create policy "chat-photos: read what the chat shows" on storage.objects for select to authenticated
      using (bucket_id = 'chat-photos' and private.may_read_chat_photo(name))
  $sql$;
end;
$$;
