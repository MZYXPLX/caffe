-- Two notices about a hangout in the words of the list of pushes (docs/contracts/hangouts.md, "Notices").
--
--   hangout_moved    "A hangout has changed". What changed, the time, the place or both, is in the line under it, with the
--                    new time. Never the place itself.
--   hangout_over     "The hangout has ended", for one that was on. Who was in it opens its chat, which stays open; who only
--                    waited, and everybody when the team ended it, opens its page. It reads the same whatever she did: left
--                    the café, checked in somewhere else, signed out.
--
-- Replaced: private.end_hangout. Changed where it stands, by the text that is there now: public.change_hangout and
-- private.hide_notices.

create or replace function private.end_hangout(p_hangout_id uuid, p_by_team boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o private.hangouts;
  h private.hangouts;
begin
  select x.* into o from private.hangouts x where x.id = p_hangout_id;
  if private.hangout_is_now(o) then
    -- now() is when this call began. It can have waited for the start, which began after it.
    update private.hangouts x set ends_at = greatest(x.starts_at, now()) where x.id = o.id returning x.* into h;
    -- The café is in it.
    delete from public.notifications n where n.source_key = 'friend_hangout:' || h.id;
    -- The target of the chat has the hangout too: that is how its notices are found again (private.forget_hangout_notices).
    perform private.tell(p.user_id, 'hangout', 'The hangout has ended',
        h.title || '. ' || case when p.state <> 'accepted' then 'There are others in the app.'
             when p_by_team then 'The chat is closed.'
             else 'The chat stays open until ' || private.when_text(private.hangout_closes_at(h)) || '.' end,
        case when p.state = 'accepted' and not p_by_team
             then jsonb_build_object('screen', 'chat', 'chatId', private.hangout_chat(h.id), 'hangoutId', h.id)
             else jsonb_build_object('screen', 'hangout', 'hangoutId', h.id) end,
        'hangout_over:' || h.id)
      from private.hangout_people p
     where p.hangout_id = h.id and p.user_id is not null
       and (p.state = 'accepted' or (p.state = 'asked' and private.hangout_access(p.user_id, h) = 'open'));
    update private.hangout_people p set state = 'lapsed', ended_at = now() where p.hangout_id = h.id and p.state = 'asked';
    update private.check_ins k set ends_at = k.created_at + interval '2 hours'
     where k.user_id = h.starter_id and k.left_at is null and k.ends_at = o.ends_at;
    if p_by_team then
      perform private.set_group_chat(c.id, c.title, now()) from private.chats c where c.hangout_id = h.id and c.closes_at > now();
    end if;
    return;
  elsif o.ends_at is not null then
    return;
  end if;

  update private.hangouts x set cancelled_at = now() where x.id = p_hangout_id and x.cancelled_at is null returning x.* into h;
  if not found then
    return;
  end if;
  perform private.tell_hangout(p.user_id, 'hangout_off', h, h.title || ' is cancelled',
      private.when_text(h.starts_at) || '. The chat is closed.')
    from private.hangout_people p
   where p.hangout_id = h.id and p.user_id is not null
     and (p.state = 'accepted' or (p.state = 'asked' and private.hangout_access(p.user_id, h) = 'open'));
  update private.hangout_people p set state = 'lapsed', ended_at = now() where p.hangout_id = h.id and p.state = 'asked';
  perform private.set_group_chat(c.id, c.title, now()) from private.chats c where c.hangout_id = h.id and c.closes_at > now();
end;
$$;

update private.push_words set push_title = null where key_start = 'hangout_over';

do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('public.change_hangout',
     E'        case when v_time and v_moved then ''The time and the place have changed''\n'
     '             when v_time then ''The time has changed'' else ''The place has changed'' end,\n'
     '        h.title || '', '' || private.when_text(h.starts_at) || ''. You keep',
     E'        ''A hangout has changed'',\n'
     -- The title and the day stay first: private.hide_notices takes a deleted person''s title out up to the day.
     '        h.title || '', '' || private.when_text(h.starts_at) || ''. ''\n'
     '          || case when v_time and v_moved then ''The time and the place have changed''\n'
     '                  when v_time then ''The time has changed'' else ''The place has changed'' end || ''. You keep'),
    ('private.hide_notices', 'then ''A hangout is over''', 'then ''The hangout has ended'''),
    ('private.hide_notices',
     'when f.what = ''pay_details''',
     E'when f.what = ''hangout_over'' and f.thing = any (v_hangouts)\n'
     '                  -- The title they wrote is in front of one of these.\n'
     '                  then regexp_replace(f.body, ''^.*(The chat stays open until |The chat is closed|There are others in the app)'', ''\\1'')\n'
     '                when f.what = ''pay_details''')
  ) as t(f, was, is_now)
  loop
    v_def := pg_get_functiondef(r.f::regproc);
    if (length(v_def) - length(replace(v_def, r.was, ''))) <> length(r.was) then
      raise exception '% does not have this once: %', r.f, r.was;
    end if;
    execute replace(v_def, r.was, r.is_now);
  end loop;
end $$;
