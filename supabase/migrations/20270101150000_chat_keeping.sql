-- The chat, last part: how long things are kept, what the erase of an account takes, and the export.
--
-- Files are deleted by the storage service, asked by private.erase_files each night: here their paths
-- only go on its list, private.files_to_erase.

create function private.clean_chats()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_deleted constant interval := interval '7 days';
  c_group constant interval := interval '30 days';
  c_copy constant interval := interval '30 days';
  c_unsent constant interval := interval '1 day';
begin
  -- The copies of reports that were answered. Until then a copy keeps its messages in place below.
  delete from private.chat_report_messages c using private.people_reports r
   where r.id = c.report_id and r.answered_at <= now() - c_copy;

  -- Groups of hangouts that are long over.
  delete from private.chats c
   where c.kind = 'group' and c.closes_at <= now() - c_group
     and not exists (select 1 from private.chat_messages m
                       join private.chat_report_messages x on x.message_id = m.id where m.chat_id = c.id);

  -- What everybody deleted for themselves. Somebody whose account is in the archive has not, until the
  -- erase: they may come back.
  delete from private.chat_messages m
   where (exists (select 1 from private.chat_deleted d where d.message_id = m.id)
          or exists (select 1 from private.chat_members e where e.chat_id = m.chat_id and e.cleared >= m.seq))
     and not exists (select 1 from private.chat_members e
                      where e.chat_id = m.chat_id and e.left_at is null and m.seq > greatest(e.from_rev, e.cleared)
                        and not exists (select 1 from private.chat_deleted d where d.member_id = e.id and d.message_id = m.id))
     and not exists (select 1 from private.chat_report_messages x where x.message_id = m.id);

  -- Chats with nobody and nothing in them.
  delete from private.chats c
   where not exists (select 1 from private.chat_members e where e.chat_id = c.id and e.user_id is not null)
     and not exists (select 1 from private.chat_messages m where m.chat_id = c.id)
     and c.created_at <= now() - interval '1 day';

  -- What was deleted for everyone. The line "Message deleted" stays.
  update private.chat_messages m set text = '', photo_id = null
   where m.deleted_at <= now() - c_deleted and (m.text <> '' or m.photo_id is not null);

  -- Photos that no message and no copy has.
  with gone as (
    delete from private.chat_photos p
     where p.created_at <= now() - c_unsent
       and not exists (select 1 from private.chat_messages m where m.photo_id = p.id)
       and not exists (select 1 from private.chat_report_messages x where x.photo_id = p.id)
    returning p.path)
  insert into private.files_to_erase (bucket_id, path) select 'chat-photos', g.path from gone g on conflict do nothing;
end;
$$;

-- As private.share_flags_job: a run that fails is undone on its own and leaves its error in the log.
create function private.clean_chats_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    perform private.clean_chats();
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'cleaning the chats: %', v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values ('clean_chats', v_error) returning l.*;
end;
$$;

-- After the accounts are erased (19:36) and before their files are asked for (19:39).
select cron.schedule('commotion-chat-clean', '38 19 * * *', 'select private.clean_chats_job()');

-- ---------------------------------------------------------------------------
-- The erase, 30 days after an account was deleted (private.erase_archive). A trigger on the archive and
-- not a change of that function: the archive's links say which memberships and photos were theirs, and
-- the erase empties them in the same update.
--
-- Their messages go for good, from every chat and every copy in a report. The files go with everything
-- else in the folder with their id.
-- ---------------------------------------------------------------------------
create function private.erase_chat_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_members uuid[];
begin
  -- An account that was put back lives, and only the old copy of it goes.
  if old.restored_at is not null or exists (select 1 from auth.users u where u.id = old.user_id) then
    return null;
  end if;
  select coalesce(array_agg((l.value -> 'key' ->> 'id')::uuid), '{}') into v_members
    from jsonb_array_elements(old.links) l
   where l.value ->> 'table' = 'private.chat_members' and l.value ->> 'column' = 'user_id';
  delete from private.chat_messages m where m.member_id = any (v_members);
  delete from private.chat_reactions x where x.member_id = any (v_members);
  delete from private.chat_deleted d where d.member_id = any (v_members);
  -- As if they had deleted what the others wrote too, so that it can go once the others did.
  update private.chat_members e set cleared = 9223372036854775807 where e.id = any (v_members);
  delete from private.chat_photos p using jsonb_array_elements(old.links) l
   where l.value ->> 'table' = 'private.chat_photos' and l.value ->> 'column' = 'user_id'
     and p.id::text = l.value -> 'key' ->> 'id';
  return null;
end;
$$;
create trigger archived_accounts_erase_chat
  after update of erased_at on private.archived_accounts
  for each row when (old.erased_at is null and new.erased_at is not null)
  execute function private.erase_chat_person();

-- ---------------------------------------------------------------------------
-- The data export (7.3): what the person wrote, and nothing that others wrote. public.my_data does not
-- call this yet: that function is another job's.
-- ---------------------------------------------------------------------------
create function private.my_chat_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'show_read', private.shows_read(p_user),
    'chats', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'kind', c.kind, 'since', e.joined_at, 'muted', e.muted,
               'with', case c.kind when 'group' then c.title else (
                 select private.first_name(o.user_id) from private.chat_members o where o.chat_id = c.id and o.id <> e.id) end,
               'messages', (
                 select coalesce(jsonb_agg(jsonb_build_object('at', m.created_at, 'text', m.text,
                          'photo', (select p.path from private.chat_photos p where p.id = m.photo_id)) order by m.seq), '[]')
                   from private.chat_messages m where m.member_id = e.id and m.deleted_at is null))
               order by e.joined_at, e.id), '[]')
        from private.chat_members e join private.chats c on c.id = e.chat_id
       where e.user_id = p_user),
    'reactions', (
      select coalesce(jsonb_agg(jsonb_build_object('at', x.created_at, 'reaction', x.reaction)
                                order by x.created_at, x.message_id), '[]')
        from private.chat_reactions x join private.chat_members e on e.id = x.member_id
       where e.user_id = p_user))
$$;

revoke all on function
  private.clean_chats(), private.clean_chats_job(), private.erase_chat_person(), private.my_chat_data(uuid)
  from public, anon, authenticated;
