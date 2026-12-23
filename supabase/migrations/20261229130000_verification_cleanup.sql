-- Verifying people: files that have to go, and that they really go.
--
-- Only the storage service can delete a file, so a row in private.verification_deletions says what has
-- to go, and leaves the list only once storage no longer has the file. The admin page deletes at once
-- with each decision. What is left is for the job verification-cleanup below: every 10 minutes it ends
-- tries that ran out, finds files that belong to nothing, and calls the edge function of the same name,
-- which deletes what is on the list. supabase/README.md says what has to be set up once.
--
--   verification_files_to_delete, verification_files_checked   for the admin page and the edge function
--   private.erase_verification_files                           for the job that erases accounts

-- Calls out of the database. A bare Postgres does not have it, and then only the admin page deletes.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions e where e.name = 'pg_net') then
    execute 'create extension if not exists pg_net with schema extensions';
  end if;
end;
$$;

-- What has to go and is still there, the oldest first. Gone ones leave the list here.
create function public.verification_files_to_delete()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_reviewer_or_team();
  delete from private.verification_deletions d where not private.verification_file_there(d.bucket, d.path);
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'bucket', d.bucket, 'path', d.path) order by d.id), '[]'::jsonb)
      from (select * from private.verification_deletions x order by x.tries, x.id limit 200) d);
end;
$$;

-- After trying: the server looks for itself. How many of these files are still there.
create function public.verification_files_checked(p_ids bigint[], p_error text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_left integer;
begin
  perform private.require_reviewer_or_team();
  delete from private.verification_deletions d
   where d.id = any (p_ids) and not private.verification_file_there(d.bucket, d.path);
  update private.verification_deletions d
     set tries = d.tries + 1, last_try_at = now(),
         last_error = left(coalesce(nullif(btrim(p_error), ''), 'the file is still there'), 300)
   where d.id = any (p_ids);
  get diagnostics v_left = row_count;
  return v_left;
end;
$$;

-- Everything storage still has of a person who is erased for good. How many files were added to the
-- list. Not for somebody who has an account: it would take the picture they use.
create function private.erase_verification_files(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if private.is_person(p_user) then
    perform private.refuse_event('55000', 'still_here', 'this person has an account');
  end if;
  if to_regclass('storage.objects') is null then
    return 0;
  end if;
  insert into private.verification_deletions (bucket, path)
  select o.bucket_id, o.name from storage.objects o
   where o.bucket_id in ('verification-videos', 'verification-pictures') and o.name like p_user::text || '/%'
  on conflict (bucket, path) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Files in the two buckets that nothing needs: not of an open or a waiting try, not a picture in use, and
-- not the picture of an archived account that can still be put back. This finds what everything else
-- missed, such as an upload that arrived after its try was over.
create function private.find_loose_verification_files()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;
  insert into private.verification_deletions (bucket, path)
  select o.bucket_id, o.name
    from storage.objects o
    left join private.verification_tries t
      on t.id = private.verification_try_of(o.name)
     and o.name = case o.bucket_id when 'verification-videos' then t.video_path else t.picture_path end
   where o.bucket_id in ('verification-videos', 'verification-pictures')
     and not coalesce(t.state in ('open', 'waiting')
                      or (t.state = 'approved' and o.bucket_id = 'verification-pictures'), false)
     and not (o.bucket_id = 'verification-pictures' and exists (
           select 1 from private.archived_accounts a
            where a.user_id::text = split_part(o.name, '/', 1) and a.restored_at is null
              and a.data -> 'private.verification_tries'
                  @> jsonb_build_array(jsonb_build_object('id', split_part(o.name, '/', 2), 'state', 'approved'))))
  on conflict (bucket, path) do nothing;
end;
$$;

-- Asks the edge function to delete. It takes nothing and tells nothing, so there is no secret to keep:
-- calling it only deletes sooner what has to go anyway. False when it is not set up.
create function private.call_verification_cleanup()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
begin
  if to_regclass('vault.decrypted_secrets') is null
     or not exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                     where n.nspname = 'net' and p.proname = 'http_post') then
    return false;
  end if;
  execute $q$ select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'project_url' $q$ into v_url;
  if v_url is null then
    return false;
  end if;
  execute 'select net.http_post(url := $1)' using rtrim(v_url, '/') || '/functions/v1/verification-cleanup';
  return true;
end;
$$;

create function private.verification_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The trigger on the table puts the files of these on the list.
  update private.verification_tries t set state = 'expired' where t.state = 'open' and t.expires_at <= now();
  perform private.find_loose_verification_files();
  delete from private.verification_deletions d where not private.verification_file_there(d.bucket, d.path);
  if not exists (select 1 from private.verification_deletions) then
    return;
  end if;

  -- What was written so far stays when one of these fails.
  begin
    -- At most one notice a day.
    perform private.tell(r.user_id, 'community', 'A video or picture is not deleted yet',
        'It should have gone more than an hour ago. See Verification on the admin page.',
        null, 'verification_not_deleted:' || private.lahore_date(now()))
       from private.verification_reviewers r
      where exists (select 1 from private.verification_deletions d where d.queued_at < now() - interval '1 hour');
    perform private.call_verification_cleanup();
  exception when others then
    raise warning 'verification clean-up: % %', sqlstate, sqlerrm;
  end;
end;
$$;

revoke all on function
  private.erase_verification_files(uuid), private.find_loose_verification_files(),
  private.call_verification_cleanup(), private.verification_cleanup()
  from public, anon, authenticated;
revoke all on function
  public.verification_files_to_delete(), public.verification_files_checked(bigint[], text)
  from public, anon, authenticated;
grant execute on function
  public.verification_files_to_delete(), public.verification_files_checked(bigint[], text)
  to authenticated, service_role;

select cron.schedule('verification-cleanup', '*/10 * * * *', 'select private.verification_cleanup()');
