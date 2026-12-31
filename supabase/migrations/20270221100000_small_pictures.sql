-- A small copy of each profile picture, for the circles in rows, chats and on the map (docs/contracts/verification.md,
-- "The small copy"). The phone makes it with the picture and sends both.
--
--   <person>/<try>/picture   1,080 pixels, what the reviewer compares with the video
--   <person>/<try>/small     216 pixels, the same picture. Not there for a picture from before, or when it did not arrive
--
-- It has no life of its own. Every question about a small copy is answered for its picture: who may add it, who may read
-- it, when it goes. And because the phone makes it, the reviewer is shown it beside the picture.
--
-- private.verification_tries.shown_picture is the path that answers give: the small copy where there is one. The app
-- goes from there to the full one where it shows a picture large.
--
-- Replaced, with only these additions: private.queue_verification_file, private.may_add_verification_file,
-- private.may_read_verification_file, private.find_loose_verification_files, public.start_verification,
-- public.send_verification, public.verification_request, private.profile_picture, private.person_tag_of.

create function private.small_picture(p_path text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_path, '/picture$', '/small')
$$;

-- The picture that a small copy is of. Any other path as it is.
create function private.picture_of_small(p_path text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_path, '/small$', '/picture')
$$;

-- Null counts as no: a request that comes back with an account archived before this migration has it null.
alter table private.verification_tries add column small boolean default false;
alter table private.verification_tries add column shown_picture text
  generated always as (user_id::text || '/' || id::text || case when small then '/small' else '/picture' end) stored;

-- Both go together, also when one of them is gone already.
create or replace function private.queue_verification_file(p_bucket text, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_error text;
begin
  if p_bucket = 'verification-pictures' and p_path <> private.small_picture(p_path) then
    perform private.queue_verification_file(p_bucket, private.small_picture(p_path));
  end if;
  if not private.verification_file_there(p_bucket, p_path) then
    return;
  end if;
  insert into private.verification_deletions (bucket, path) values (p_bucket, p_path)
  on conflict (bucket, path) do nothing
  returning id into v_id;
  if v_id is null then
    return;
  end if;
  v_error := private.ask_to_delete_verification_file(p_bucket, p_path);
  update private.verification_deletions d
     set tries = (v_error is null)::integer, last_try_at = now(), last_error = v_error
   where d.id = v_id;
end;
$$;

create or replace function private.may_add_verification_file(p_bucket text, p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null
     or coalesce(current_setting('storage.operation', true), '') like any (array['%sign%', '%copy%', '%move%'])
     or not private.may_have_verification(v_user) or private.is_suspended(v_user) then
    return false;
  end if;
  return exists (
    select 1 from private.verification_tries t
     where t.user_id = v_user and t.state = 'open' and t.expires_at > now()
       and case p_bucket when 'verification-videos' then p_path = t.video_path
                         when 'verification-pictures' then p_path in (t.picture_path, private.small_picture(t.picture_path)) end);
end;
$$;

-- A small copy is asked about as its picture, so nobody reads it who may not read that.
create or replace function private.may_read_verification_file(p_bucket text, p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_doing text := coalesce(current_setting('storage.operation', true), '');
  v_path text := case p_bucket when 'verification-pictures' then private.picture_of_small(p_path) else p_path end;
  t private.verification_tries;
begin
  if v_viewer is null or v_doing like '%list%' or not private.is_person(v_viewer) then
    return false;
  end if;
  -- The storage service has to find a file before it deletes it.
  if v_doing like '%delete%' then
    return private.may_delete_verification_file(p_bucket, p_path);
  end if;

  select x.* into t from private.verification_tries x
   where x.id = private.verification_try_of(v_path)
     and v_path = case p_bucket when 'verification-videos' then x.video_path
                                when 'verification-pictures' then x.picture_path end;
  if not found or not private.is_person(t.user_id) then
    return false;
  end if;

  -- A video: a reviewer who has just opened it, which is written down.
  if p_bucket = 'verification-videos' then
    return t.state = 'waiting' and private.may_review(v_viewer, t.says_woman)
       and exists (select 1 from private.verification_views w
                    where w.try_id = t.id and w.viewer_id = v_viewer and w.viewed_at > now() - interval '2 minutes');
  end if;

  if v_viewer = t.user_id then
    return t.state in ('open', 'waiting', 'approved');
  end if;
  return (t.state = 'approved' and private.may_see_picture(v_viewer, t.user_id))
      or (t.state in ('waiting', 'approved') and private.may_review(v_viewer, t.says_woman));
end;
$$;

create or replace function private.find_loose_verification_files()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;
  perform private.queue_verification_file(o.bucket_id, o.name)
    from storage.objects o
    cross join lateral (select case o.bucket_id when 'verification-pictures' then private.picture_of_small(o.name) else o.name end as path) f
    left join private.verification_tries t
      on t.id = private.verification_try_of(f.path)
     and f.path = case o.bucket_id when 'verification-videos' then t.video_path else t.picture_path end
   where o.bucket_id in ('verification-videos', 'verification-pictures')
     and not coalesce(t.state in ('open', 'waiting')
                      or (t.state = 'approved' and o.bucket_id = 'verification-pictures'), false)
     and not (o.bucket_id = 'verification-pictures' and exists (
           select 1 from private.archived_accounts a
            where a.user_id::text = split_part(o.name, '/', 1) and a.restored_at is null
              and a.data -> 'private.verification_tries'
                  @> jsonb_build_array(jsonb_build_object('id', split_part(o.name, '/', 2), 'state', 'approved'))));
end;
$$;

revoke all on function private.small_picture(text), private.picture_of_small(text) from public, anon, authenticated;

-- One line in each of the others. A text that is not there exactly once stops the migration.
do $$
declare
  c record;
  v_body text;
begin
  for c in
    select * from (values
      ('public.start_verification()',
       $m$'path', t.picture_path,$m$,
       $m$'path', t.picture_path, 'small', private.small_picture(t.picture_path),$m$),
      -- What arrives after this is never shown.
      ('public.send_verification(uuid, boolean, numeric)',
       $m$set state = 'waiting', says_woman = p_woman,$m$,
       $m$set state = 'waiting', small = private.verification_file_there('verification-pictures', private.small_picture(x.picture_path)), says_woman = p_woman,$m$),
      ('public.verification_request(uuid)',
       $m$'picture', jsonb_build_object('path', t.picture_path,$m$,
       $m$'picture', jsonb_build_object('path', t.picture_path, 'small', case when t.small then private.small_picture(t.picture_path) end,$m$),
      ('private.profile_picture(uuid, uuid)', 'select t.picture_path', 'select t.shown_picture'),
      ('private.person_tag_of(private.hangout_viewer, uuid, boolean)', 'select t.picture_path', 'select t.shown_picture')
    ) as x (what, old_text, new_text)
  loop
    v_body := pg_get_functiondef(c.what::regprocedure);
    if array_length(string_to_array(v_body, c.old_text), 1) <> 2 then
      raise exception '% does not have "%" exactly once', c.what, c.old_text;
    end if;
    execute replace(v_body, c.old_text, c.new_text);
  end loop;
end $$;
