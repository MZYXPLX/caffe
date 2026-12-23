-- The chat, second part: the live line, the ends of a chat, and what the hangouts job calls.
--
-- The live line is Supabase Realtime, broadcast from the database. Each person has one private topic,
-- chat:<their id>, and private.chat_line sends to it. Only that person can listen: the policy at the end
-- of the first section. Who gets something is looked up at every message, here, so somebody who was
-- removed, blocked or banned stops getting anything at once. With a topic for each chat they would go
-- on listening until their token is renewed, because Realtime asks its policy only when a phone joins.
--
-- What goes over the line never has a word of a message in it: Supabase keeps it for three days, and a
-- deleted message would live on there. The app asks chat_changes for the text, which checks who asks.
--
-- For the hangouts job: private.open_group_chat, set_group_chat, join_group_chat, leave_group_chat.

-- Puts something on one person's line. It never stops what it is called from: a message is saved
-- whether Realtime is there or not, and the app catches up at its next call.
create function private.chat_line(p_to uuid, p_payload jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is not null then
    perform realtime.send(p_payload, 'chat', 'chat:' || p_to, true);
  end if;
exception when others then
  raise warning 'the live line of a chat: % %', sqlstate, sqlerrm;
end;
$$;

-- One thing that happened, to one person.
create function private.chat_ping(p_to uuid, p_what text, p_chat_id uuid, p_more jsonb default '{}')
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_to is null or private.is_banned(p_to)
     or current_setting('commotion.tell_nobody', true) is not distinct from 'on' then
    return;
  end if;
  perform private.chat_line(p_to, jsonb_build_object('what', p_what, 'chat_id', p_chat_id) || p_more);
end;
$$;

-- Everybody in the chat now, without the membership given and whoever that person blocked or was
-- blocked by. No membership: everybody.
create function private.chat_ping_all(p_chat_id uuid, p_from private.chat_members, p_what text, p_more jsonb default '{}')
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select private.chat_ping(o.user_id, p_what, p_chat_id, p_more)
    from private.chat_members o
   where o.chat_id = p_chat_id and o.left_at is null and o.user_id is not null
     and (p_from.id is null or (o.id <> p_from.id and not private.blocked_between(p_from.user_id, o.user_id)))
$$;

-- For the policy: your own line, and nobody else's.
create function private.may_hear_chat(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.uid()) is not null
     and p_topic = 'chat:' || (select auth.uid())
     and private.is_person((select auth.uid()))
     and not private.is_banned((select auth.uid())), false)
$$;

revoke all on function
  private.chat_line(uuid, jsonb), private.chat_ping(uuid, text, uuid, jsonb), private.chat_ping_all(uuid, private.chat_members, text, jsonb),
  private.may_hear_chat(text)
  from public, anon, authenticated;
-- The policy calls it as the person who listens. The private schema itself stays closed to them.
grant execute on function private.may_hear_chat(text) to authenticated;

-- There is no policy to insert: a phone listens, and only the database speaks.
do $$
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'no Realtime here: the policy for the live line is left out, and nobody can listen';
    return;
  end if;
  execute $sql$
    create policy "chat: only your own line" on realtime.messages for select to authenticated
      using (extension = 'broadcast' and private.may_hear_chat((select realtime.topic())))
  $sql$;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pushes
-- ---------------------------------------------------------------------------

-- No switch of its own: a chat is muted by itself. Not in the list of 7.8 (private.push_only).
insert into private.notice_kinds (kind, switch, channel, urgent, lasts) values
  ('message', null, 'messages', true, '12 hours');

-- What waits for this chat and person, when there is nothing left to say.
create function private.drop_chat_push(p_user uuid, p_chat_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update private.push_outbox o set status = 'dropped', error = 'read already'
   where o.user_id = p_user and o.collapse = 'chat:' || p_chat_id and o.status = 'waiting'
$$;

-- One line per chat on the phone, with how many are new and never what they say. At most one in 30
-- seconds: the next waits for its time and says the newest count.
create function private.push_chat(p_to private.chat_members, p_from uuid, p_chat private.chats)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_apart constant interval := interval '30 seconds';
  v_collapse constant text := 'chat:' || p_chat.id;
  v_unread integer;
  v_last timestamptz;
begin
  if p_to.muted or p_to.open_until > now() then
    return;
  end if;
  v_unread := private.chat_unread(p_to);
  if v_unread = 0 then
    return;
  end if;
  select max(o.created_at) into v_last from private.push_outbox o
   where o.user_id = p_to.user_id and o.collapse = v_collapse and o.status in ('sending', 'sent', 'accepted');
  perform private.push_only(p_to.user_id, 'message',
    coalesce(p_chat.title, private.first_name(p_from)),
    case when v_unread = 1 then '1 new message' when v_unread >= 100 then '99+ new messages'
         else v_unread || ' new messages' end,
    jsonb_build_object('screen', 'chat', 'chatId', p_chat.id), v_collapse, p_from);
  if v_last > now() - c_apart then
    update private.push_outbox o set next_at = v_last + c_apart
     where o.user_id = p_to.user_id and o.collapse = v_collapse and o.status = 'waiting';
  end if;
exception when others then
  -- A push never stops a message.
  raise warning 'a push for a chat was not queued: % %', sqlstate, sqlerrm;
end;
$$;

revoke all on function private.drop_chat_push(uuid, uuid), private.push_chat(private.chat_members, uuid, private.chats)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- When a chat opens or closes by itself
-- ---------------------------------------------------------------------------

-- A friendship that ends, for any reason, or begins again: both are told to load the chat.
create function private.friendship_changed_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f private.friends;
begin
  if tg_op = 'DELETE' then f := old; else f := new; end if;
  perform private.chat_ping_all(c.id, null, 'chat') from private.friends_chat(f.person_a, f.person_b) c(id)
    where c.id is not null;
  return null;
end;
$$;
create trigger friends_change_chat
  after insert or delete on private.friends
  for each row execute function private.friendship_changed_chat();

-- A block, or its end, changes what the two see in every chat they are both in.
create function private.block_changed_chats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b private.person_blocks;
begin
  if tg_op = 'DELETE' then b := old; else b := new; end if;
  perform private.chat_ping(p.person, 'chat', x.chat_id)
     from private.chat_members x
     join private.chat_members y on y.chat_id = x.chat_id and y.user_id = b.blocked_user_id and y.left_at is null
    cross join (values (b.user_id), (b.blocked_user_id)) p(person)
    where x.user_id = b.user_id and x.left_at is null;
  return null;
end;
$$;
create trigger person_blocks_change_chats
  after insert or delete on private.person_blocks
  for each row execute function private.block_changed_chats();

-- Somebody deleted their account, or got it back: the others see their name go, or come back.
create function private.chat_person_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.chat_ping_all(new.chat_id, null, 'chat');
  return null;
end;
$$;
create trigger chat_members_person_changed
  after update of user_id on private.chat_members
  for each row when (old.user_id is distinct from new.user_id)
  execute function private.chat_person_changed();

revoke all on function
  private.friendship_changed_chat(), private.block_changed_chats(), private.chat_person_changed()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Groups, for the hangouts job. They check nothing about who asks.
-- ---------------------------------------------------------------------------

create function private.group_chat_title(p_title text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
begin
  if char_length(v_title) not between 1 and 80 then
    perform private.refuse_event('22023', 'title', 'a title has 1 to 80 characters');
  end if;
  return v_title;
end;
$$;

-- With nobody in it. The same hangout again gives the same chat, as it is.
create function private.open_group_chat(p_hangout_id uuid, p_title text, p_closes_at timestamptz)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_title text := private.group_chat_title(p_title);
  v_id uuid;
begin
  if p_hangout_id is null or p_closes_at is null then
    perform private.refuse_event('22023', 'closes_at', 'a group has a hangout and a time when it closes');
  end if;
  insert into private.chats (kind, hangout_id, title, closes_at) values ('group', p_hangout_id, v_title, p_closes_at)
  on conflict (hangout_id) do nothing returning id into v_id;
  if v_id is null then
    select c.id into v_id from private.chats c where c.hangout_id = p_hangout_id;
  end if;
  return v_id;
end;
$$;

create function private.lock_group_chat(p_chat_id uuid)
returns private.chats
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_chat private.chats;
begin
  select c.* into v_chat from private.chats c where c.id = p_chat_id and c.kind = 'group' for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such group');
  end if;
  return v_chat;
end;
$$;

create function private.set_group_chat(p_chat_id uuid, p_title text, p_closes_at timestamptz)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_title text := private.group_chat_title(p_title);
  v_chat private.chats := private.lock_group_chat(p_chat_id);
begin
  if p_closes_at is null then
    perform private.refuse_event('22023', 'closes_at', 'a group has a time when it closes');
  end if;
  if (v_chat.title, v_chat.closes_at) is distinct from (v_title, p_closes_at) then
    update private.chats c set title = v_title, closes_at = p_closes_at where c.id = p_chat_id;
    perform private.chat_ping_all(p_chat_id, null, 'chat');
  end if;
end;
$$;

-- They read what is written from now on, also when they were in it before.
create function private.join_group_chat(p_chat_id uuid, p_person uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_chat private.chats := private.lock_group_chat(p_chat_id);
begin
  if p_person is null or not private.is_person(p_person) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  insert into private.chat_members as m (chat_id, user_id, from_rev, delivered, read)
  values (p_chat_id, p_person, v_chat.rev, v_chat.rev, v_chat.rev)
  on conflict (chat_id, user_id) do update
    set left_at = null, joined_at = now(), from_rev = excluded.from_rev, delivered = excluded.delivered,
        read = excluded.read, muted = false
    where m.left_at is not null;
  if found then
    perform private.chat_ping_all(p_chat_id, null, 'chat');
  end if;
end;
$$;

create function private.leave_group_chat(p_chat_id uuid, p_person uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.lock_group_chat(p_chat_id);
  update private.chat_members m set left_at = now(), open_until = null, typed_at = null
   where m.chat_id = p_chat_id and m.user_id = p_person and m.left_at is null;
  if found then
    perform private.drop_chat_push(p_person, p_chat_id);
    perform private.chat_ping(p_person, 'chat', p_chat_id);
    perform private.chat_ping_all(p_chat_id, null, 'chat');
  end if;
end;
$$;

revoke all on function
  private.group_chat_title(text), private.open_group_chat(uuid, text, timestamptz), private.lock_group_chat(uuid),
  private.set_group_chat(uuid, text, timestamptz), private.join_group_chat(uuid, uuid),
  private.leave_group_chat(uuid, uuid)
  from public, anon, authenticated;
