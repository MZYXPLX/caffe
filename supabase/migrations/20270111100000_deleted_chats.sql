-- A deleted account is out of everyone's sight at once (D121), first part: the chat. Hidden and not erased:
-- private.restore_account puts the person back on their memberships, and with that everything here is as it
-- was. The erase after 30 days stays as it is (private.erase_chat_person).
--
-- The one place that says whose messages somebody does not see is private.chat_blocked. A membership without
-- a person is now in it, so their messages, photos, reactions and quotes go from every answer, from the last
-- message in the list and from the unread count. The team still reads the copy in a report.
--
-- Replaced, from their newest versions: private.chat_blocked (20270101100000), public.chat_changes
-- (20270101120000).

-- A phone that has nothing since before this rev loads the page again: what it keeps may have to go, or
-- something older came back.
alter table private.chats add column whole_rev bigint not null default 0;

-- The memberships in this chat whose messages this person does not see: people who blocked them, or whom they
-- blocked, and everybody who deleted their account. In a group the first two both stay, and neither sees
-- anything of the other.

create or replace function private.chat_blocked(p_me private.chat_members)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(o.id), '{}')
    from private.chat_members o
   where o.chat_id = p_me.chat_id and o.id <> p_me.id
     and (o.user_id is null or private.blocked_between(p_me.user_id, o.user_id))
$$;

create or replace function public.chat_changes(p_chat_id uuid, p_since bigint)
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
  v_reload := p_since is null or jsonb_array_length(v_messages) > c_max
    or p_since < (select c.whole_rev from private.chats c where c.id = p_chat_id);
  return jsonb_build_object('chat', v_chat, 'messages', case when v_reload then '[]' else v_messages end, 'reload', v_reload);
end;
$$;

-- Every chat this person is or was in has to be loaded again, also by a phone that was off meanwhile.
create function private.reload_chats(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from private.chats c
    where c.id in (select m.chat_id from private.chat_members m where m.user_id = p_user)
    order by c.id for update;
  update private.chats c set rev = c.rev + 1, whole_rev = c.rev + 1
   where c.id in (select m.chat_id from private.chat_members m where m.user_id = p_user);
end;
$$;
revoke all on function private.reload_chats(uuid) from public, anon, authenticated;

-- Accounts that were deleted before this.
update private.chats c set rev = c.rev + 1, whole_rev = c.rev + 1
 where exists (select 1 from private.chat_members m where m.chat_id = c.id and m.user_id is null);
