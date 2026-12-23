-- The chat, third part: what the app calls. The contract is docs/contracts/chat.md.
--
--   my_chats, friend_chat, chat_page, chat_changes                       reading
--   send_chat_message, react_to_chat_message, delete_chat_message        writing
--   mark_chat_read, mute_chat, clear_chat, set_show_read,
--   set_chat_open, chat_typing                                           for oneself
--
-- Each starts with private.chat_me and private.my_chat_member or private.my_message. Nothing here has a
-- way in for the team: an admin is a person like any other.

-- ---------------------------------------------------------------------------
-- What an answer looks like
-- ---------------------------------------------------------------------------

-- Somebody reported the message: one report is enough (D129). It ends only when the team dismisses
-- every report, because nothing was wrong. Any other answer, such as suspending or banning the person
-- who sent it, holds the photo for good. It is hidden for everybody but the person who sent it, who
-- sees no difference: in a chat of two it would tell them who reported it (D117, as on the person
-- page). Whoever asks this looks at that.
create function private.chat_photo_held(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.people_reports r
                  where r.kind = 'message' and r.thing = p_message_id::text and r.status <> 'dismissed')
$$;

create function private.chat_message_view(p_me private.chat_members, p_message private.chat_messages)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_message.id,
    'client_id', case when p_message.member_id = p_me.id then p_message.client_id end,
    'seq', p_message.seq, 'rev', p_message.rev, 'at', p_message.created_at,
    'from', (select w.user_id from private.chat_members w where w.id = p_message.member_id),
    'mine', p_message.member_id = p_me.id,
    'state', case when p_message.deleted_at is null then 'ok' when p_message.removed_by_team then 'removed' else 'deleted' end,
    'text', case when p_message.deleted_at is null then p_message.text else '' end,
    'photo', case when p_message.deleted_at is null then (
      select jsonb_build_object('id', p.id, 'state', s.state, 'path', case s.state when 'ok' then p.path end,
               'width', p.width, 'height', p.height)
        from private.chat_photos p
       cross join lateral (select case when p.user_id is null then 'gone'
                                       when p_message.member_id <> p_me.id and private.chat_photo_held(p_message.id) then 'hidden'
                                       else 'ok' end) s(state)
       where p.id = p_message.photo_id) end,
    'reply', case when p_message.deleted_at is null then (
      select case when r.deleted_at is null and private.chat_sees(p_me, r)
                  then jsonb_build_object('id', r.id, 'state', 'ok', 'text', left(r.text, 120), 'photo', r.photo_id is not null,
                         'from', (select w.user_id from private.chat_members w where w.id = r.member_id))
                  else jsonb_build_object('id', r.id, 'state', 'unavailable') end
        from private.chat_messages r where r.id = p_message.reply_to) end,
    'reactions', (
      select coalesce(jsonb_agg(jsonb_build_object('reaction', g.reaction, 'count', g.n, 'mine', g.mine, 'people', g.people)
                                order by g.first_at, g.reaction), '[]')
        from (select x.reaction, count(*) as n, bool_or(x.member_id = p_me.id) as mine, min(x.created_at) as first_at,
                     coalesce(jsonb_agg(o.user_id order by x.created_at, x.member_id) filter (where o.user_id is not null), '[]') as people
                from private.chat_reactions x
                join private.chat_members o on o.id = x.member_id
               where x.message_id = p_message.id and p_message.deleted_at is null
                 and x.member_id <> all ((select private.chat_blocked(p_me))::uuid[])
               group by x.reaction) g))
$$;

create function private.chat_view(p_me private.chat_members, p_people boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', c.id, 'kind', c.kind, 'state', case when private.chat_is_open(c) then 'open' else 'closed' end,
           'title', c.title, 'hangout_id', c.hangout_id, 'closes_at', c.closes_at,
           'person', case c.kind when 'friends' then (
             select private.person_tag(p_me.user_id, o.user_id) from private.chat_members o
              where o.chat_id = c.id and o.id <> p_me.id) end,
           'count', (select count(*) from private.chat_members o
                      where o.chat_id = c.id and o.left_at is null and o.user_id is not null),
           'muted', p_me.muted, 'unread', private.chat_unread(p_me), 'rev', c.rev, 'at', c.active_at)
         || case when p_people then jsonb_build_object('people', (
              select coalesce(jsonb_agg(private.person_tag(p_me.user_id, o.user_id) || jsonb_build_object(
                       'here', o.left_at is null, 'from', o.from_rev, 'delivered', o.delivered,
                       'read', case when private.shows_read(p_me.user_id) and private.shows_read(o.user_id) then o.read end)
                       order by o.joined_at, o.id), '[]')
                from private.chat_members o
               where o.chat_id = c.id and private.is_person(o.user_id)
                 and o.id <> all ((select private.chat_blocked(p_me))::uuid[])))
            else '{}' end
    from private.chats c where c.id = p_me.chat_id
$$;

-- ---------------------------------------------------------------------------
-- Delivered and read
-- ---------------------------------------------------------------------------

-- Everything up to this place reached the person, or was read by them. Only those whose messages it is
-- about are told, and of reading only when both have "read" switched on: a line that says nothing would
-- still say when.
create function private.chat_seen(p_me private.chat_members, p_upto bigint, p_read boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_last bigint;
  v_new private.chat_members;
  v_shows boolean;
  o record;
begin
  select max(m.seq) into v_last from private.chat_messages m where m.chat_id = p_me.chat_id;
  if v_last is null then
    return;
  end if;
  v_last := least(v_last, p_upto);
  update private.chat_members m
     set delivered = greatest(m.delivered, v_last), read = case when p_read then greatest(m.read, v_last) else m.read end
   where m.id = p_me.id and (m.delivered < v_last or (p_read and m.read < v_last))
  returning m.* into v_new;
  if not found then
    return;
  end if;
  for o in
    select w.user_id, max(m.seq) as newest
      from private.chat_messages m
      join private.chat_members w on w.id = m.member_id
     where m.chat_id = p_me.chat_id and m.seq > least(p_me.delivered, p_me.read) and m.seq <= v_last
       and w.id <> p_me.id and w.left_at is null and w.user_id is not null
       and not private.blocked_between(p_me.user_id, w.user_id)
     group by w.user_id
  loop
    v_shows := private.shows_read(p_me.user_id) and private.shows_read(o.user_id);
    if o.newest > p_me.delivered or (p_read and v_shows and o.newest > p_me.read) then
      perform private.chat_ping(o.user_id, 'seen', p_me.chat_id, jsonb_build_object('person_id', p_me.user_id,
        'delivered', v_new.delivered, 'read', case when v_shows then v_new.read end));
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

create function public.my_chats()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
begin
  perform private.chat_seen(m, 9223372036854775807, false) from private.chats_of(v_user) m;
  return jsonb_build_object(
    'unread', private.chats_unread(v_user), 'show_read', private.shows_read(v_user),
    'chats', (
      select coalesce(jsonb_agg(v.chat || jsonb_build_object('last', v.last) order by (v.chat ->> 'at')::timestamptz desc, v.chat ->> 'id'), '[]')
        from (select private.chat_view(m, false) as chat,
                     (select private.chat_message_view(m, l) from private.chat_visible(m, null, null, 1) l) as last
                from private.chats_of(v_user) m) v
       where v.last is not null or v.chat ->> 'kind' = 'group'));
end;
$$;

-- The chat with a friend, made if there was none. Somebody who is no friend now gives the chat there
-- was, closed, and P0002 when there was none.
create function public.friend_chat(p_person_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_chat uuid;
begin
  perform private.require_other_person(p_person_id);
  v_chat := private.friends_chat(v_user, p_person_id);
  if v_chat is null and private.are_friends(v_user, p_person_id) then
    -- Both may tap at the same moment.
    perform pg_advisory_xact_lock(hashtext('commotion.friend_chat'),
      hashtext(least(v_user, p_person_id)::text || greatest(v_user, p_person_id)::text));
    v_chat := private.friends_chat(v_user, p_person_id);
    if v_chat is null then
      insert into private.chats (kind) values ('friends') returning id into v_chat;
      insert into private.chat_members (chat_id, user_id) values (v_chat, v_user), (v_chat, p_person_id);
    end if;
  end if;
  return private.chat_view(private.my_chat_member(v_user, v_chat), true);
end;
$$;

-- The chat first and the messages after it: a message that comes in between is then given twice, and
-- never missed.
create function public.chat_page(p_chat_id uuid, p_before bigint default null, p_limit integer default 50)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_limit constant integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
  v_chat jsonb;
  v_messages jsonb;
begin
  if p_before is null then
    perform private.chat_seen(v_me, 9223372036854775807, false);
    v_me := private.my_chat_member(v_user, p_chat_id);
  end if;
  v_chat := private.chat_view(v_me, true);
  select coalesce(jsonb_agg(private.chat_message_view(v_me, m) order by m.seq desc), '[]') into v_messages
    from private.chat_visible(v_me, p_before, null, v_limit + 1) m;
  return jsonb_build_object('chat', v_chat, 'more', jsonb_array_length(v_messages) > v_limit,
    'messages', case when jsonb_array_length(v_messages) > v_limit then v_messages - v_limit else v_messages end);
end;
$$;

create function public.chat_changes(p_chat_id uuid, p_since bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_max constant integer := 200;
  v_user uuid := private.chat_me();
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
  v_chat jsonb;
  v_messages jsonb;
  v_reload boolean;
begin
  perform private.chat_seen(v_me, 9223372036854775807, false);
  v_me := private.my_chat_member(v_user, p_chat_id);
  v_chat := private.chat_view(v_me, true);
  select coalesce(jsonb_agg(private.chat_message_view(v_me, m) order by m.seq), '[]') into v_messages
    from private.chat_visible(v_me, null, coalesce(p_since, 0), c_max + 1) m;
  v_reload := p_since is null or jsonb_array_length(v_messages) > c_max;
  return jsonb_build_object('chat', v_chat, 'messages', case when v_reload then '[]' else v_messages end, 'reload', v_reload);
end;
$$;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

create function public.send_chat_message(
  p_chat_id uuid, p_client_id uuid, p_text text default '', p_photo_id uuid default null, p_reply_to uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
  v_text text := btrim(replace(coalesce(p_text, ''), E'\r\n', E'\n'), E' \t\n');
  v_chat private.chats;
  v_message private.chat_messages;
  v_other private.chat_members;
begin
  if p_client_id is null then
    perform private.refuse_event('22023', 'client_id', 'a message needs its own number');
  end if;
  -- Sent before, and the answer was lost. Also when nobody can write here any more.
  select m.* into v_message from private.chat_messages m where m.member_id = v_me.id and m.client_id = p_client_id;
  if found then
    return private.chat_message_view(v_me, v_message);
  end if;

  perform private.require_meeting(v_user);
  if char_length(v_text) > 2000 or (v_text = '' and p_photo_id is null) then
    perform private.refuse_event('22023', 'text', 'a message has 1 to 2000 characters, or a photo');
  end if;
  perform private.check_words(v_text);
  perform private.chat_limit(v_user, 'messages_minute', 30, interval '1 minute', 'minute');
  perform private.chat_limit(v_user, 'messages_day', 1000, interval '1 day', 'day');

  -- From here on one at a time, in this chat. Look at everything again: the wait can have been long.
  v_chat := private.lock_open_chat(p_chat_id);
  v_me := private.my_chat_member(v_user, p_chat_id);
  select m.* into v_message from private.chat_messages m where m.member_id = v_me.id and m.client_id = p_client_id;
  if found then
    return private.chat_message_view(v_me, v_message);
  end if;
  if p_reply_to is not null then
    v_message := private.my_message(v_user, p_reply_to);
    if v_message.chat_id <> p_chat_id then
      perform private.refuse_event('22023', 'reply', 'this message is in another chat');
    elsif v_message.deleted_at is not null then
      perform private.refuse_event('CF123', 'deleted', 'this message was deleted');
    end if;
  end if;
  if p_photo_id is not null then
    perform 1 from private.chat_photos p
      where p.id = p_photo_id and p.user_id = v_user and p.ready_at is not null
        and not exists (select 1 from private.chat_messages m where m.photo_id = p.id)
        for update of p;
    if not found then
      perform private.refuse_event('22023', 'photo', 'no such photo, or it was sent before');
    end if;
  end if;

  v_chat.rev := private.next_chat_rev(p_chat_id);
  insert into private.chat_messages (chat_id, member_id, client_id, seq, rev, text, photo_id, reply_to)
  values (p_chat_id, v_me.id, p_client_id, v_chat.rev, v_chat.rev, v_text, p_photo_id, p_reply_to)
  returning * into v_message;
  update private.chats c set active_at = v_message.created_at where c.id = p_chat_id;

  perform private.chat_ping_all(p_chat_id, v_me, 'messages', jsonb_build_object('rev', v_chat.rev));
  for v_other in
    select o.* from private.chat_members o
     where o.chat_id = p_chat_id and o.id <> v_me.id and o.left_at is null and o.user_id is not null
       and not private.blocked_between(v_user, o.user_id)
     order by o.id
  loop
    perform private.push_chat(v_other, v_user, v_chat);
  end loop;
  return private.chat_message_view(v_me, v_message);
end;
$$;

create function public.react_to_chat_message(p_message_id uuid, p_reaction text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_message private.chat_messages := private.my_message(v_user, p_message_id);
  v_me private.chat_members;
begin
  if p_reaction is not null and p_reaction not in ('heart', 'like', 'laugh', 'wow', 'sad', 'thanks') then
    perform private.refuse_event('22023', 'reaction', 'no such reaction');
  end if;
  perform private.require_meeting(v_user);
  perform private.chat_limit(v_user, 'reactions_minute', 60, interval '1 minute', 'minute');
  perform private.lock_open_chat(v_message.chat_id);
  v_message := private.my_message(v_user, p_message_id);
  v_me := private.my_chat_member(v_user, v_message.chat_id);
  if v_message.deleted_at is not null then
    perform private.refuse_event('CF123', 'deleted', 'this message was deleted');
  end if;

  if p_reaction is null then
    delete from private.chat_reactions x where x.message_id = p_message_id and x.member_id = v_me.id;
  else
    insert into private.chat_reactions as x (message_id, member_id, reaction) values (p_message_id, v_me.id, p_reaction)
    on conflict (message_id, member_id) do update set reaction = excluded.reaction, created_at = excluded.created_at
      where x.reaction <> excluded.reaction;
  end if;
  if found then
    update private.chat_messages m set rev = private.next_chat_rev(m.chat_id) where m.id = p_message_id
    returning m.* into v_message;
    perform private.chat_ping_all(v_message.chat_id, v_me, 'messages', jsonb_build_object('rev', v_message.rev));
  end if;
  return private.chat_message_view(v_me, v_message);
end;
$$;

-- Takes a message away from everybody: the words go from every answer now, and from the table after 7
-- days (private.clean_chats). Messages that quote it change with it, or a phone would keep the quote.
create function private.take_message_away(p_message_id uuid)
returns private.chat_messages
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_message private.chat_messages;
  v_rev bigint;
begin
  select m.* into v_message from private.chat_messages m where m.id = p_message_id;
  v_rev := private.next_chat_rev(v_message.chat_id);
  update private.chat_messages m set rev = v_rev where m.reply_to = p_message_id;
  update private.chat_messages m set deleted_at = coalesce(m.deleted_at, now()), rev = v_rev where m.id = p_message_id
  returning m.* into v_message;
  delete from private.chat_reactions x where x.message_id = p_message_id;
  return v_message;
end;
$$;

create function public.delete_chat_message(p_message_id uuid, p_everyone boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_message private.chat_messages := private.my_message(v_user, p_message_id);
  v_me private.chat_members := private.my_chat_member(v_user, v_message.chat_id);
  v_other private.chat_members;
begin
  if p_everyone is not true then
    insert into private.chat_deleted (member_id, message_id) values (v_me.id, p_message_id) on conflict do nothing;
    if private.chat_unread(v_me) = 0 then
      perform private.drop_chat_push(v_user, v_me.chat_id);
    end if;
    return;
  end if;
  if v_message.member_id <> v_me.id then
    perform private.refuse_event('P0002', 'not_found', 'not a message of yours');
  end if;
  perform 1 from private.chats c where c.id = v_message.chat_id for update;
  if (select m.deleted_at from private.chat_messages m where m.id = p_message_id) is not null then
    return;
  end if;
  v_message := private.take_message_away(p_message_id);
  perform private.chat_ping_all(v_message.chat_id, v_me, 'messages', jsonb_build_object('rev', v_message.rev));
  for v_other in select o.* from private.chat_members o
                  where o.chat_id = v_message.chat_id and o.id <> v_me.id and o.user_id is not null loop
    if private.chat_unread(v_other) = 0 then
      perform private.drop_chat_push(v_other.user_id, v_message.chat_id);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- For oneself
-- ---------------------------------------------------------------------------

create function public.mark_chat_read(p_chat_id uuid, p_seq bigint)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
begin
  perform private.chat_seen(v_me, coalesce(p_seq, 0), true);
  if private.chat_unread(private.my_chat_member(v_user, p_chat_id)) = 0 then
    perform private.drop_chat_push(v_user, p_chat_id);
  end if;
  return private.chats_unread(v_user);
end;
$$;

create function public.mute_chat(p_chat_id uuid, p_muted boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
begin
  update private.chat_members m set muted = coalesce(p_muted, false) where m.id = v_me.id;
  if p_muted then
    perform private.drop_chat_push(v_user, p_chat_id);
  end if;
end;
$$;

-- Everything so far, for this person only.
create function public.clear_chat(p_chat_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
begin
  update private.chat_members m
     set cleared = greatest(m.cleared, (select coalesce(max(x.seq), 0) from private.chat_messages x where x.chat_id = p_chat_id))
   where m.id = v_me.id;
  delete from private.chat_deleted d where d.member_id = v_me.id;
  perform private.drop_chat_push(v_user, p_chat_id);
end;
$$;

create function public.set_show_read(p_on boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into private.chat_settings (user_id, show_read) values (private.chat_me(), coalesce(p_on, true))
  on conflict (user_id) do update set show_read = excluded.show_read;
end;
$$;

-- Counts for 45 seconds, and the app says it again every 30: a phone that dies gets pushes again. One
-- chat at a time is open.
create function public.set_chat_open(p_chat_id uuid, p_open boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
begin
  perform private.my_chat_member(v_user, p_chat_id);
  update private.chat_members m
     set open_until = case when m.chat_id = p_chat_id and p_open then now() + interval '45 seconds' end
   where m.user_id = v_user and (m.chat_id = p_chat_id or (p_open and m.open_until is not null));
  if p_open then
    perform private.drop_chat_push(v_user, p_chat_id);
  end if;
end;
$$;

-- Passed on at most every 3 seconds. Nothing is said about why it was not.
create function public.chat_typing(p_chat_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  v_me private.chat_members := private.my_chat_member(v_user, p_chat_id);
begin
  if private.is_suspended(v_user) or not private.meeting_terms_accepted(v_user)
     or not (select private.chat_is_open(c) from private.chats c where c.id = p_chat_id) then
    return;
  end if;
  update private.chat_members m set typed_at = now()
   where m.id = v_me.id and (m.typed_at is null or m.typed_at <= now() - interval '3 seconds');
  if found then
    perform private.chat_ping_all(p_chat_id, v_me, 'typing', jsonb_build_object('person_id', v_user));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what. Not even the service role: it is nobody, and is in no chat.
-- ---------------------------------------------------------------------------
revoke all on function
  private.chat_photo_held(uuid), private.chat_message_view(private.chat_members, private.chat_messages),
  private.chat_view(private.chat_members, boolean), private.chat_seen(private.chat_members, bigint, boolean),
  private.take_message_away(uuid)
  from public, anon, authenticated;
revoke all on function
  public.my_chats(), public.friend_chat(uuid), public.chat_page(uuid, bigint, integer), public.chat_changes(uuid, bigint),
  public.send_chat_message(uuid, uuid, text, uuid, uuid), public.react_to_chat_message(uuid, text),
  public.delete_chat_message(uuid, boolean), public.mark_chat_read(uuid, bigint), public.mute_chat(uuid, boolean),
  public.clear_chat(uuid), public.set_show_read(boolean), public.set_chat_open(uuid, boolean), public.chat_typing(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.my_chats(), public.friend_chat(uuid), public.chat_page(uuid, bigint, integer), public.chat_changes(uuid, bigint),
  public.send_chat_message(uuid, uuid, text, uuid, uuid), public.react_to_chat_message(uuid, text),
  public.delete_chat_message(uuid, boolean), public.mark_chat_read(uuid, bigint), public.mute_chat(uuid, boolean),
  public.clear_chat(uuid), public.set_show_read(boolean), public.set_chat_open(uuid, boolean), public.chat_typing(uuid)
  to authenticated;
