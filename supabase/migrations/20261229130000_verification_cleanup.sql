-- Verifying people: files that have to go, and that they really go.
--
-- Only the storage service can delete a file, so a row in private.verification_deletions says what has
-- to go, and leaves the list only once storage no longer has the file. The database asks for each file
-- in the same transaction (private.queue_verification_file), and the admin page deletes as well, right
-- after a decision. The job verification-cleanup below, every 10 minutes, ends tries that ran out, finds
-- files that belong to nothing, and asks again for what is still there.
--
--   verification_files_to_delete, verification_files_checked   for the admin page
--
-- Accounts that are erased for good need nothing here: private.erase_archive takes every file in the
-- person's folder, in every bucket (docs/contracts/erase-and-ban.md).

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
  perform private.queue_verification_file(o.bucket_id, o.name)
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
                  @> jsonb_build_array(jsonb_build_object('id', split_part(o.name, '/', 2), 'state', 'approved'))));
end;
$$;

create function private.verification_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text;
  d record;
begin
  -- The trigger on the table puts the files of these on the list.
  update private.verification_tries t set state = 'expired' where t.state = 'open' and t.expires_at <= now();
  perform private.find_loose_verification_files();
  delete from private.verification_deletions x where not private.verification_file_there(x.bucket, x.path);

  -- Again for what was asked before and is still there. Not in the first minutes: it may be on its way.
  for d in select x.id, x.bucket, x.path from private.verification_deletions x
            where x.last_try_at is null or x.last_try_at < now() - interval '5 minutes' order by x.id limit 500 loop
    v_error := private.ask_to_delete_verification_file(d.bucket, d.path);
    update private.verification_deletions x
       set tries = x.tries + (v_error is null)::integer, last_try_at = now(),
           last_error = coalesce(v_error, 'storage was asked before, and the file is still there')
     where x.id = d.id;
  end loop;

  -- At most one notice a day.
  perform private.tell(r.user_id, 'community', 'A video or picture is not deleted yet',
      'It should have gone more than an hour ago. See Verification on the admin page.',
      null, 'verification_not_deleted:' || private.lahore_date(now()))
     from private.verification_reviewers r
    where exists (select 1 from private.verification_deletions x where x.queued_at < now() - interval '1 hour');
end;
$$;

revoke all on function private.find_loose_verification_files(), private.verification_cleanup()
  from public, anon, authenticated;
revoke all on function
  public.verification_files_to_delete(), public.verification_files_checked(bigint[], text)
  from public, anon, authenticated;
grant execute on function
  public.verification_files_to_delete(), public.verification_files_checked(bigint[], text)
  to authenticated, service_role;

select cron.schedule('verification-cleanup', '*/10 * * * *', 'select private.verification_cleanup()');
