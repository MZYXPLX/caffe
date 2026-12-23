-- The chat (D129), first part: the tables, and the checks everything else asks. The contract is
-- docs/contracts/chat.md.
--
-- Two kinds: friends, one to one, and group, of one hangout. No client reads a table here, and no
-- function gives the messages of a chat to anybody who is not in it, the Commotion team included. What
-- the team sees is the copy that a report makes (20270101140000_chat_reports.sql).
--
-- Whether two friends can still write is never stored: private.lock_open_chat looks at the friendship
-- itself, each time, so an ended one closes the chat by itself.
--
-- A message belongs to a membership, not to a person. When an account is deleted the membership loses
-- the person (on delete set null), which takes the name off all their messages at once; the archive
-- keeps one link per chat, not one per message, and restoring puts the person back (D114, D121).
--
-- One counter for each chat, chats.rev, goes up with every message and every change, under the lock on
-- the chat. A message keeps its first number as seq, its place, and gets a new rev when it changes. So
-- the order is the same for everybody, and "what is new since 41" is one question.
--
-- Refusals raise. DETAIL holds the word. New, by SQLSTATE:
--   CF121  closed                 nobody can write here any more
--   CF122  minute, day, photos    too much at once; HINT says from when it works again
--   CF123  deleted                this message was deleted

create table private.chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('friends', 'group')),
  -- The hangout of a group. The hangouts job adds the foreign key.
  hangout_id uuid unique,
  title text check (char_length(title) between 1 and 80),
  closes_at timestamptz,
  rev bigint not null default 0,
  created_at timestamptz not null default now(),
  -- The last message, for the order of the list.
  active_at timestamptz not null default now(),
  constraint chats_group check (num_nonnulls(hangout_id, title, closes_at) = case kind when 'group' then 3 else 0 end)
);

create table private.chat_members (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references private.chats (id) on delete cascade,
  -- Null once they deleted their account. Their messages stay until the erase.
  user_id uuid references public.users (id) on delete set null,
  joined_at timestamptz not null default now(),
  -- They see what comes after this rev: whoever is let in later does not read what was said before.
  from_rev bigint not null default 0,
  -- Left a group, or was removed from it.
  left_at timestamptz,
  -- Everything up to this seq reached their phone, was read, was deleted by them for themselves.
  delivered bigint not null default 0,
  read bigint not null default 0,
  cleared bigint not null default 0,
  muted boolean not null default false,
  -- The chat is on their screen until then.
  open_until timestamptz,
  typed_at timestamptz
);
create unique index chat_members_once on private.chat_members (chat_id, user_id);
create index chat_members_user_idx on private.chat_members (user_id);

-- The files are in the bucket chat-photos (20270101130000_chat_photos.sql). A photo is there before its
-- message, and belongs to a person, not to a chat.
create table private.chat_photos (
  id uuid primary key default gen_random_uuid(),
  -- Null once they deleted their account: nobody opens the photo then.
  user_id uuid references public.users (id) on delete set null,
  path text not null unique check (char_length(path) <= 100),
  width integer check (width between 1 and 20000),
  height integer check (height between 1 and 20000),
  created_at timestamptz not null default now(),
  -- The file is in the bucket, without its hidden details.
  ready_at timestamptz
);
create index chat_photos_user_idx on private.chat_photos (user_id);

create table private.chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references private.chats (id) on delete cascade,
  member_id uuid not null references private.chat_members (id) on delete cascade,
  -- The phone's own number for it: the same one twice is one message.
  client_id uuid not null,
  seq bigint not null,
  rev bigint not null,
  text text not null default '' check (char_length(text) <= 2000),
  photo_id uuid unique references private.chat_photos (id) on delete set null,
  reply_to uuid references private.chat_messages (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  -- For everyone, by its writer or by the team. The text stays 7 days for a report, then goes.
  deleted_at timestamptz,
  removed_by_team boolean not null default false,
  removed_by uuid references public.users (id) on delete set null,
  removed_reason text check (char_length(removed_reason) between 1 and 300),
  constraint chat_messages_removed
    check (removed_by_team = (removed_reason is not null) and (deleted_at is not null or not removed_by_team)),
  unique (chat_id, seq),
  unique (member_id, client_id)
);
create index chat_messages_rev_idx on private.chat_messages (chat_id, rev);
create index chat_messages_reply_idx on private.chat_messages (reply_to) where reply_to is not null;
create index chat_messages_deleted_idx on private.chat_messages (deleted_at) where deleted_at is not null;
create index chat_messages_removed_by_idx on private.chat_messages (removed_by) where removed_by is not null;

-- "Delete for me". Clearing a whole chat is chat_members.cleared.
create table private.chat_deleted (
  member_id uuid not null references private.chat_members (id) on delete cascade,
  message_id uuid not null references private.chat_messages (id) on delete cascade,
  primary key (member_id, message_id)
);
create index chat_deleted_message_idx on private.chat_deleted (message_id);

create table private.chat_reactions (
  message_id uuid not null references private.chat_messages (id) on delete cascade,
  member_id uuid not null references private.chat_members (id) on delete cascade,
  -- Words, not emoji: the app draws them as icons.
  reaction text not null check (reaction in ('heart', 'like', 'laugh', 'wow', 'sad', 'thanks')),
  created_at timestamptz not null default clock_timestamp(),
  primary key (message_id, member_id)
);
create index chat_reactions_member_idx on private.chat_reactions (member_id);

-- No row: as the default here.
create table private.chat_settings (
  user_id uuid primary key references public.users (id) on delete cascade,
  show_read boolean not null default true
);

-- For the limits: how many of something since when.
create table private.chat_counts (
  user_id uuid not null references public.users (id) on delete cascade,
  what text not null,
  since timestamptz not null default now(),
  n integer not null default 1,
  primary key (user_id, what)
);

-- The copy that a report makes: the message and a few around it, as they were then.
create table private.chat_report_messages (
  report_id uuid not null references private.people_reports (id) on delete cascade,
  place integer not null,
  reported boolean not null,
  -- Whose it is comes from here. When the message is erased with its writer's account, so is the copy.
  message_id uuid not null references private.chat_messages (id) on delete cascade,
  text text not null,
  photo_id uuid references private.chat_photos (id) on delete set null,
  state text not null check (state in ('ok', 'deleted', 'removed')),
  at timestamptz not null,
  primary key (report_id, place)
);
create index chat_report_messages_message_idx on private.chat_report_messages (message_id);
create index chat_report_messages_photo_idx on private.chat_report_messages (photo_id) where photo_id is not null;

-- Who of the team opened a copy, and when. Only team_open_chat_report writes it.
create table private.chat_report_openings (
  id bigint generated always as identity primary key,
  report_id uuid not null references private.people_reports (id) on delete cascade,
  opened_by uuid references public.users (id) on delete set null,
  opened_at timestamptz not null default clock_timestamp()
);
create index chat_report_openings_report_idx on private.chat_report_openings (report_id);
create index chat_report_openings_by_idx on private.chat_report_openings (opened_by);

do $$
declare
  t text;
begin
  foreach t in array array['chats', 'chat_members', 'chat_photos', 'chat_messages', 'chat_deleted', 'chat_reactions',
    'chat_settings', 'chat_counts', 'chat_report_messages', 'chat_report_openings'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who
-- ---------------------------------------------------------------------------

-- Whoever asks: signed in, with an account, not banned. The API refuses a banned person before this
-- (public.check_request); here it holds for every other way in.
create function private.chat_me()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  perform public.check_request();
  if not private.is_person(v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

-- The memberships of the chats a person can open: not one they left, nor a chat with a friend when
-- either blocked the other. The one place that says who is in a chat.
create function private.chats_of(p_user uuid, p_chat_id uuid default null)
returns setof private.chat_members
language sql
stable
security definer
set search_path = ''
as $$
  select m.*
    from private.chat_members m
    join private.chats c on c.id = m.chat_id
   where m.user_id = p_user and m.left_at is null and (p_chat_id is null or m.chat_id = p_chat_id)
     and (c.kind = 'group' or not exists (
       select 1 from private.chat_members o
        where o.chat_id = m.chat_id and o.id <> m.id and private.blocked_between(p_user, o.user_id)))
$$;

create function private.my_chat_member(p_user uuid, p_chat_id uuid)
returns private.chat_members
language plpgsql
stable
set search_path = ''
as $$
declare
  v_me private.chat_members;
begin
  if p_chat_id is not null then
    select m.* into v_me from private.chats_of(p_user, p_chat_id) m;
  end if;
  if v_me.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such chat');
  end if;
  return v_me;
end;
$$;

-- The memberships in this chat of people who blocked this person, or whom they blocked. In a group both
-- stay, and neither sees anything of the other.
create function private.chat_blocked(p_me private.chat_members)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(o.id), '{}')
    from private.chat_members o
   where o.chat_id = p_me.chat_id and o.id <> p_me.id and private.blocked_between(p_me.user_id, o.user_id)
$$;

create function private.chat_sees(p_me private.chat_members, p_message private.chat_messages)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_message.chat_id = p_me.chat_id
     and p_message.seq > greatest(p_me.from_rev, p_me.cleared)
     and p_message.member_id <> all (private.chat_blocked(p_me))
     and not exists (select 1 from private.chat_deleted d where d.member_id = p_me.id and d.message_id = p_message.id)
$$;

-- Somebody reported this message, and no dismissal ended that, or one did in the last 7 days: whether its
-- photo shows may have changed since a phone last looked. The numbers of the chat do not move for it,
-- because the person who sent the photo could see that something happened.
create index people_reports_thing_idx on private.people_reports (kind, thing);
create function private.chat_photo_reported(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.people_reports r
                  where r.kind = 'message' and r.thing = p_message_id::text
                    and (r.status <> 'dismissed' or r.answered_at > now() - interval '7 days'))
$$;

-- The last messages this person can see, the newest first: before a place, or changed since a rev. As
-- private.chat_sees, for many at once.
create function private.chat_visible(p_me private.chat_members, p_before bigint, p_since bigint, p_limit integer)
returns setof private.chat_messages
language sql
stable
security definer
set search_path = ''
as $$
  select m.*
    from private.chat_messages m
   where m.chat_id = p_me.chat_id
     and m.seq > greatest(p_me.from_rev, p_me.cleared)
     and (p_before is null or m.seq < p_before)
     and (p_since is null or m.rev > p_since
          or (m.photo_id is not null and m.member_id <> p_me.id and private.chat_photo_reported(m.id)))
     and m.member_id <> all ((select private.chat_blocked(p_me))::uuid[])
     and not exists (select 1 from private.chat_deleted d where d.member_id = p_me.id and d.message_id = m.id)
   order by m.seq desc
   limit p_limit
$$;

-- A message this person can see now, or P0002.
create function private.my_message(p_user uuid, p_message_id uuid)
returns private.chat_messages
language plpgsql
stable
set search_path = ''
as $$
declare
  v_message private.chat_messages;
begin
  select m.* into v_message from private.chat_messages m where m.id = p_message_id;
  if not exists (select 1 from private.chats_of(p_user, v_message.chat_id) me
                  where v_message.id is not null and private.chat_sees(me, v_message)) then
    perform private.refuse_event('P0002', 'not_found', 'no such message');
  end if;
  return v_message;
end;
$$;

-- The chat of two friends, also when they are not friends any more.
create function private.friends_chat(a uuid, b uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
    from private.chats c
    join private.chat_members x on x.chat_id = c.id and x.user_id = a
    join private.chat_members y on y.chat_id = c.id and y.user_id = b
   where c.kind = 'friends' and a <> b
   order by c.created_at, c.id
   limit 1
$$;

-- ---------------------------------------------------------------------------
-- Whether they can write
-- ---------------------------------------------------------------------------

create function private.chat_is_open(p_chat private.chats)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_chat.kind
    when 'group' then p_chat.closes_at > now()
    else exists (select 1
                   from private.chat_members x
                   join private.chat_members y on y.chat_id = x.chat_id and y.id > x.id
                  where x.chat_id = p_chat.id and private.are_friends(x.user_id, y.user_id))
  end
$$;

-- Locks the chat for a change and refuses when nobody can write in it. The friendship is locked too:
-- whoever ends it at the same moment either waits for this message, or this message finds it gone.
create function private.lock_open_chat(p_chat_id uuid)
returns private.chats
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_chat private.chats;
begin
  select c.* into v_chat from private.chats c where c.id = p_chat_id for update;
  if v_chat.kind = 'friends' then
    perform 1
      from private.chat_members x
      join private.chat_members y on y.chat_id = x.chat_id and y.id <> x.id
      join private.friends f on f.person_a = x.user_id and f.person_b = y.user_id
     where x.chat_id = p_chat_id
       for share of f;
    if not found then
      perform private.refuse_event('CF121', 'closed', 'they are not friends any more');
    end if;
  end if;
  if not private.chat_is_open(v_chat) then
    perform private.refuse_event('CF121', 'closed', 'this chat is over');
  end if;
  return v_chat;
end;
$$;

-- The next number of a chat. Holds the lock on it to the end of the transaction, so a higher number is
-- never seen before a lower one.
create function private.next_chat_rev(p_chat_id uuid)
returns bigint
language sql
volatile
set search_path = ''
as $$
  update private.chats c set rev = c.rev + 1 where c.id = p_chat_id returning c.rev
$$;

-- Counts one more, and refuses past the limit. The row is locked, so a person sends one at a time.
create function private.chat_limit(p_user uuid, p_what text, p_max integer, p_in interval, p_word text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count private.chat_counts;
begin
  insert into private.chat_counts as c (user_id, what) values (p_user, p_what)
  on conflict (user_id, what) do update
    set n = case when c.since + p_in <= now() then 1 else c.n + 1 end,
        since = case when c.since + p_in <= now() then now() else c.since end
  returning c.* into v_count;
  if v_count.n > p_max then
    raise exception using errcode = 'CF122', message = 'too much at once', detail = p_word,
      hint = to_char((v_count.since + p_in) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;
end;
$$;

create function private.shows_read(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.show_read from private.chat_settings s where s.user_id = p_user), true)
$$;

-- What others wrote and this person has not read, at most 100.
create function private.chat_unread(p_me private.chat_members)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from (
    select 1
      from private.chat_messages m
     where m.chat_id = p_me.chat_id
       and m.seq > greatest(p_me.from_rev, p_me.cleared, p_me.read)
       and m.member_id <> p_me.id
       and m.deleted_at is null
       and m.member_id <> all ((select private.chat_blocked(p_me))::uuid[])
       and not exists (select 1 from private.chat_deleted d where d.member_id = p_me.id and d.message_id = m.id)
     limit 100) u
$$;

-- In all chats that are not muted.
create function private.chats_unread(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(private.chat_unread(m)), 0)::integer from private.chats_of(p_user) m where not m.muted
$$;

-- The number on the app's icon, now with the chat. As in 20261228100000_push_outbox.sql otherwise.
create or replace function private.badge_count(p_user_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer + private.chats_unread(p_user_id) from public.notifications n
   where n.user_id = p_user_id and n.read_at is null and n.created_at > now() - interval '30 days'
$$;

revoke all on function
  private.chat_me(), private.chats_of(uuid, uuid), private.my_chat_member(uuid, uuid),
  private.chat_blocked(private.chat_members), private.chat_sees(private.chat_members, private.chat_messages),
  private.chat_photo_reported(uuid), private.chat_visible(private.chat_members, bigint, bigint, integer),
  private.my_message(uuid, uuid),
  private.friends_chat(uuid, uuid), private.chat_is_open(private.chats), private.lock_open_chat(uuid),
  private.next_chat_rev(uuid), private.chat_limit(uuid, text, integer, interval, text), private.shows_read(uuid),
  private.chat_unread(private.chat_members), private.chats_unread(uuid), private.badge_count(uuid)
  from public, anon, authenticated;
