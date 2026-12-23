-- The chat, fifth part: reporting a message, and the only thing of a chat that the team can see.
--
--   report_chat_message        for the app
--   team_open_chat_report      for the team: the copy a report made, and nothing else
--   team_remove_chat_message   for the team
--
-- The rule, which test 123 holds to: the team can open what was reported and no other message. A report
-- copies the message and up to 5 before and after it, once, at that moment. team_open_chat_report reads
-- the copy and never the chat, and writes down who opened it. Do not add a function, a view or a page
-- that opens a chat for the team.

create function public.report_chat_message(p_message_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_around constant integer := 5;
  v_user uuid := private.chat_me();
  v_message private.chat_messages;
  v_me private.chat_members;
  v_writer uuid;
  v_report jsonb;
begin
  -- Whoever was in the chat when it was written: also after leaving, and after a block, which must not
  -- be a way to keep somebody from reporting. A message that was deleted still has its text for 7 days.
  select m.* into v_message from private.chat_messages m where m.id = p_message_id;
  select e.* into v_me from private.chat_members e
   where e.chat_id = v_message.chat_id and e.user_id = v_user and v_message.seq > e.from_rev
     and (e.left_at is null or v_message.created_at <= e.left_at);
  if v_me.id is null or v_message.removed_by_team or v_message.deleted_at <= now() - interval '7 days' then
    perform private.refuse_event('P0002', 'not_found', 'no such message');
  end if;
  if v_message.member_id = v_me.id then
    perform private.refuse_event('22023', 'yourself', 'this is your own message');
  end if;
  select w.user_id into v_writer from private.chat_members w where w.id = v_message.member_id;

  v_report := private.write_people_report('message', p_message_id::text, v_writer, p_reason, p_note, jsonb_build_object(
    'name', case when v_writer is null then 'Deleted account' else private.customer_name(v_writer) end,
    'chat', (select c.kind from private.chats c where c.id = v_message.chat_id),
    'photo', v_message.photo_id is not null));

  -- Once: the same report again adds nothing to it.
  if v_report ->> 'status' = 'open'
     and not exists (select 1 from private.chat_report_messages c where c.report_id = (v_report ->> 'id')::uuid) then
    insert into private.chat_report_messages (report_id, place, reported, message_id, text, photo_id, state, at)
    select (v_report ->> 'id')::uuid, row_number() over (order by x.seq), x.id = p_message_id, x.id,
           -- What was deleted stays deleted, but for the message the report is about.
           case when x.deleted_at is null or x.id = p_message_id then x.text else '' end,
           case when x.deleted_at is null or x.id = p_message_id then x.photo_id end,
           case when x.deleted_at is null then 'ok' when x.removed_by_team then 'removed' else 'deleted' end,
           x.created_at
      from (
        (select m.* from private.chat_messages m
          where m.chat_id = v_message.chat_id and m.seq <= v_message.seq and m.seq > v_me.from_rev
          order by m.seq desc limit c_around + 1)
        union all
        (select m.* from private.chat_messages m
          where m.chat_id = v_message.chat_id and m.seq > v_message.seq
            and (v_me.left_at is null or m.created_at <= v_me.left_at)
          order by m.seq limit c_around)) x;
  end if;
  return v_report;
end;
$$;

-- A reported photo goes from every phone at once, and comes back only when the team dismisses the report
-- (private.chat_photo_held), so no other answer says anything here. Everybody is told to look again but
-- the person who sent it, and the numbers of the chat stay as they are, so nothing on their phone
-- changes until the team removes it. Only for a photo: that a message was reported is nobody's to know.
create function private.chat_report_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message private.chat_messages;
  v_writer private.chat_members;
begin
  if tg_op = 'UPDATE' and (new.status <> 'dismissed' or old.status = 'dismissed') then
    return null;
  end if;
  select m.* into v_message from private.chat_messages m
   where m.id = case when new.thing ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then new.thing::uuid end
     and m.photo_id is not null and m.deleted_at is null;
  if found then
    select w.* into v_writer from private.chat_members w where w.id = v_message.member_id;
    perform private.chat_ping_all(v_message.chat_id, v_writer, 'messages',
      jsonb_build_object('rev', (select c.rev from private.chats c where c.id = v_message.chat_id)));
  end if;
  return null;
end;
$$;
create trigger people_reports_hold_chat_photo
  after insert or update of status on private.people_reports
  for each row when (new.kind = 'message')
  execute function private.chat_report_changed();

-- ---------------------------------------------------------------------------
-- The team
-- ---------------------------------------------------------------------------

-- The copy of one report. A person of the team only, never a key: the log says who.
create function public.team_open_chat_report(p_report_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_report private.people_reports;
begin
  if (select auth.uid()) is null or not public.is_admin() then
    raise exception 'only the Commotion team can do this' using errcode = '42501';
  end if;
  select r.* into v_report from private.people_reports r
   where r.id = p_report_id and r.kind = 'message'
     and exists (select 1 from private.chat_report_messages c where c.report_id = r.id);
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such report, or its copy is gone');
  end if;
  insert into private.chat_report_openings (report_id, opened_by) values (p_report_id, (select auth.uid()));
  return jsonb_build_object(
    'id', v_report.id, 'reason', v_report.reason, 'note', v_report.note, 'status', v_report.status,
    'messages', (
      select jsonb_agg(jsonb_build_object('reported', c.reported, 'at', c.at, 'text', c.text, 'state', c.state,
               'from', case when w.user_id is not null then
                 jsonb_build_object('id', w.user_id, 'name', private.customer_name(w.user_id)) end,
               'photo', (select jsonb_build_object('path', p.path, 'width', p.width, 'height', p.height)
                           from private.chat_photos p where p.id = c.photo_id)) order by c.place)
        from private.chat_report_messages c
        join private.chat_messages m on m.id = c.message_id
        join private.chat_members w on w.id = m.member_id
       where c.report_id = p_report_id),
    'opened', (
      select jsonb_agg(jsonb_build_object('at', o.opened_at,
               'by', (select u.display_name from public.users u where u.id = o.opened_by)) order by o.opened_at desc, o.id desc)
        from private.chat_report_openings o where o.report_id = p_report_id));
end;
$$;

-- Only a message that somebody reported. Its writer reads the reason.
create function public.team_remove_chat_message(p_message_id uuid, p_reason text, p_report_ids uuid[] default '{}')
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_message private.chat_messages;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  select m.* into v_message from private.chat_messages m
   where m.id = p_message_id
     and exists (select 1 from private.people_reports r where r.kind = 'message' and r.thing = p_message_id::text);
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such message was reported');
  end if;
  perform 1 from private.chats c where c.id = v_message.chat_id for update;
  if (select m.removed_by_team from private.chat_messages m where m.id = p_message_id) then
    perform private.refuse_event('55000', 'removed', 'the team removed this message before');
  end if;
  v_message := private.take_message_away(p_message_id);
  update private.chat_messages m set removed_by_team = true, removed_reason = v_reason, removed_by = (select auth.uid())
   where m.id = p_message_id;
  perform private.answer_people_reports(p_report_ids, 'message', p_message_id::text, 'message_removed');
  perform private.chat_ping_all(v_message.chat_id, null, 'messages', jsonb_build_object('rev', v_message.rev));
  perform private.tell((select w.user_id from private.chat_members w where w.id = v_message.member_id), 'community',
    'The Commotion team removed a message you sent', v_reason, null, 'chat_message:' || p_message_id);
end;
$$;

insert into private.push_words (key_start, push_title, push_body) values
  ('chat_message', 'A message from the Commotion team', 'Open the app to read it.');

revoke all on function private.chat_report_changed() from public, anon, authenticated;
revoke all on function
  public.report_chat_message(uuid, text, text), public.team_open_chat_report(uuid),
  public.team_remove_chat_message(uuid, text, uuid[])
  from public, anon, authenticated, service_role;
grant execute on function
  public.report_chat_message(uuid, text, text), public.team_open_chat_report(uuid),
  public.team_remove_chat_message(uuid, text, uuid[])
  to authenticated;
