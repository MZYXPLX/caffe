-- A deleted account is out of everyone's sight at once (D121), second part: the title of a hangout they
-- started, and the notices other people have already.
--
-- The title is hidden where it is read. A notice has its words written in it, so those that name the person or
-- say what they wrote are changed, and private.hidden_notices keeps the old words until the account is put
-- back or erased.
--
-- Replaced, from their newest versions: private.chat_view (20270101120000), private.push_chat
-- (20270101110000), private.my_chat_data (20270101150000), private.hangout_item (20270102110000).

-- As the erase writes it for good (private.erase_hangout_person).
create function private.hangout_title(h private.hangouts)
returns text
language sql
stable
set search_path = ''
as $$
  select case when h.starter_id is null then 'A hangout' else h.title end
$$;

-- The name of a group, which is the title of its hangout. Null for two friends.
create function private.chat_title(p_chat private.chats)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select 1 from private.hangouts h where h.id = p_chat.hangout_id and h.starter_id is null)
              then 'A hangout' else p_chat.title end
$$;

create or replace function private.chat_view(p_me private.chat_members, p_people boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', c.id, 'kind', c.kind, 'state', case when private.chat_is_open(c) then 'open' else 'closed' end,
           'title', private.chat_title(c), 'hangout_id', c.hangout_id, 'closes_at', c.closes_at,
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

create or replace function private.push_chat(p_to private.chat_members, p_from uuid, p_chat private.chats)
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
    coalesce(private.chat_title(p_chat), private.first_name(p_from)),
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

create or replace function private.my_chat_data(p_user uuid)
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
               'with', case c.kind when 'group' then private.chat_title(c) else (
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

create or replace function private.hangout_item(p_viewer uuid, h private.hangouts)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_access constant text := private.hangout_access(p_viewer, h);
  v_status constant text := private.hangout_status(h);
  v_state constant text := private.hangout_state_of(p_viewer, h.id);
  v_in constant boolean := v_access in ('starter', 'going');
  v_going constant integer := private.hangout_going(h.id);
  v_mine text := 'none';
  v_button text;
  v_item jsonb;
begin
  if v_access = 'none' then
    return null;
  end if;

  if v_in then
    v_mine := v_access;
  elsif v_access = 'open' and v_state = 'asked' and v_status = 'coming' then
    v_mine := 'asked';
  elsif v_access = 'open' and v_state in ('declined', 'removed') then
    v_mine := 'declined';
  end if;

  if v_access <> 'starter' then
    v_button := case
      when v_status = 'cancelled' then 'cancelled'
      when v_access = 'going' and v_status = 'on' then 'youAreGoing'
      when v_status <> 'coming' then 'over'
      when v_access = 'locked' then 'verify'
      when v_mine = 'going' then 'youAreGoing'
      when v_mine = 'asked' then 'requestSent'
      when v_mine = 'declined' then null
      when v_going >= h.people then 'full'
      else 'ask' end;
  end if;

  v_item := jsonb_build_object('id', h.id, 'title', private.hangout_title(h), 'verify', v_access = 'locked', 'status', v_status,
    'day', private.lahore_date(h.starts_at), 'area', h.area, 'city', h.city,
    'mine', jsonb_build_object('status', v_mine),
    'button', case when v_button is not null then jsonb_build_object('kind', v_button) end);
  if v_access = 'locked' then
    return v_item;
  end if;

  return v_item || jsonb_build_object(
      'starts_at', h.starts_at, 'women_only', h.women_only, 'people', h.people, 'going', v_going,
      'places_left', greatest(0, h.people - v_going),
      -- Once it began or was cancelled, who it was is for those who were in it.
      'starter', case when v_in or v_status = 'coming' then private.hangout_person(p_viewer, h.starter_id) end)
    || case when v_access = 'starter'
         then jsonb_build_object('waiting', (select count(*) from private.hangout_waiting(h))) else '{}'::jsonb end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Notices
-- ---------------------------------------------------------------------------

-- What a notice said before. Only the parts that changed. No key to the notice: its reader can be in the
-- archive too, and both can come back.
create table private.hidden_notices (
  notification_id bigint primary key,
  archive_id uuid not null references private.archived_accounts (id) on delete cascade,
  title text,
  body text,
  target jsonb
);
create index hidden_notices_archive_idx on private.hidden_notices (archive_id);
alter table private.hidden_notices enable row level security;
revoke all on table private.hidden_notices from public, anon, authenticated;

-- The rows that pointed at a deleted person through this column.
create function private.archived_ids(p_archive_id uuid, p_table text, p_column text)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg((l.value -> 'key' ->> 'id')::uuid), '{}')
    from private.archived_accounts a cross join lateral jsonb_array_elements(a.links) l
   where a.id = p_archive_id and l.value ->> 'table' = p_table and l.value ->> 'column' = p_column
$$;

-- Takes the name and the words of this person out of the notices of others. Called while the account goes,
-- when its archive is written, and again for an account that is in the archive already. An account deleted by
-- hand has no archive: nothing brings it back, so nothing is kept.
create function private.hide_notices(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_day constant text := '^.*, ((Mon|Tue|Wed|Thu|Fri|Sat|Sun) [0-9]{1,2} [A-Z][a-z]{2}, )';
  a private.archived_accounts;
  v_hangouts text[];
  v_events text[];
  v_refunds text[];
begin
  select x.* into a from private.archived_accounts x
   where x.user_id = p_user and x.restored_at is null and x.erased_at is null
   order by x.archived_at desc limit 1;
  v_hangouts := array(select h.id::text from private.hangouts h
    where h.starter_id = p_user or h.id = any (private.archived_ids(a.id, 'private.hangouts', 'starter_id')));
  v_events := array(select t.event_id::text from private.event_terms t
    where t.set_by = p_user or t.id = any (private.archived_ids(a.id, 'private.event_terms', 'set_by')));
  v_refunds := array(select p.id::text from private.payments p
    where p.refund in ('owed', 'reported')
      and (p.user_id = p_user or p.id = any (private.archived_ids(a.id, 'private.payments', 'user_id'))));

  with found as (
    -- The first part of a key says what it is about, the second which one, the third of some who.
    select n.id, n.title, n.body, n.target, split_part(n.source_key, ':', 1) as what,
           split_part(n.source_key, ':', 2) as thing, split_part(n.source_key, ':', 3) as who
      from public.notifications n where n.user_id <> p_user
  ), words as (
    select f.id,
           case when f.what = 'hangout_ask' and f.who = p_user::text then 'Someone asks to join'
                when f.what = 'hangout_left' and f.who = p_user::text then 'Someone left your hangout'
                when f.what = 'hangout_in' and f.thing = any (v_hangouts) then 'You are going to a hangout'
                when f.what = 'hangout_off' and f.thing = any (v_hangouts) then 'A hangout is cancelled'
                when f.what = 'walk_in' and f.who = md5(f.thing || p_user::text) then 'Someone is walking in'
                else f.title end as title,
           case when f.what in ('hangout_no', 'hangout_moved') and f.thing = any (v_hangouts)
                  -- The title they wrote, up to the day.
                  then regexp_replace(f.body, c_day, 'A hangout, \1')
                when f.what = 'pay_details' and f.thing = any (v_events)
                  -- Whoever it names: the name can be an older one of theirs.
                  then 'Somebody changed where people pay. If that is not right, tell us at once.'
                when f.what = 'pay_refunds' and f.thing = any (v_refunds)
                  then 'They deleted their account. Tell us from the payment on your list, and the Commotion team helps.'
                else f.body end as body,
           case when f.what = 'walk_in' and f.who = md5(f.thing || p_user::text) then f.target - 'picture' else f.target end as target
      from found f
     where f.what in ('hangout_ask', 'hangout_left', 'hangout_in', 'hangout_off', 'hangout_no', 'hangout_moved',
                      'walk_in', 'pay_details', 'pay_refunds')
  ), kept as (
    insert into private.hidden_notices (notification_id, archive_id, title, body, target)
    select n.id, a.id, case when n.title <> w.title then n.title end, case when n.body <> w.body then n.body end,
           case when n.target is distinct from w.target then n.target end
      from words w join public.notifications n on n.id = w.id
     where a.id is not null and (n.title, n.body, n.target) is distinct from (w.title, w.body, w.target)
    on conflict (notification_id) do nothing
  )
  update public.notifications n set title = w.title, body = w.body, target = w.target
    from words w
   where n.id = w.id and (n.title, n.body, n.target) is distinct from (w.title, w.body, w.target);
end;
$$;

-- The old words again, for every account that is back.
create function private.show_notices()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  with back as (
    delete from private.hidden_notices h using private.archived_accounts a
     where a.id = h.archive_id and a.restored_at is not null
    returning h.*
  )
  update public.notifications n
     set title = coalesce(b.title, n.title), body = coalesce(b.body, n.body), target = coalesce(b.target, n.target)
    from back b where n.id = b.notification_id
$$;

revoke all on function
  private.hangout_title(private.hangouts), private.chat_title(private.chats), private.archived_ids(uuid, text, text),
  private.hide_notices(uuid), private.show_notices()
  from public, anon, authenticated;
