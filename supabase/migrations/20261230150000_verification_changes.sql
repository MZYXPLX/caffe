-- What a reviewer decided can be put right (docs/contracts/verification.md left it open): the team takes an
-- approval back, or corrects whether somebody is a woman. Who did it, when and why is kept.
--
--   verification_people        verified people, by name
--   take_back_verification, correct_verified_woman
--
-- private.verification_places does the rest in the same transaction, whoever changes a decision: somebody
-- who may not come any more gives up their places.

-- Why, in the team's words. The person does not read it. It goes with the person.
create table private.verification_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  try_id uuid references private.verification_tries (id) on delete set null,
  change text not null check (change in ('taken_back', 'woman', 'not_woman')),
  note text not null check (char_length(note) between 1 and 300),
  changed_at timestamptz not null default now(),
  changed_by uuid references public.users (id) on delete set null,
  -- Of the approval that was changed.
  approved_at timestamptz,
  approved_by uuid references public.users (id) on delete set null
);
create index verification_changes_user_idx on private.verification_changes (user_id, changed_at desc);
alter table private.verification_changes enable row level security;
revoke all on table private.verification_changes from public, anon, authenticated;

-- What the person reads instead of the note. Not a reason a reviewer can choose.
insert into private.verification_reasons (key, text, position, active)
values ('taken_back', 'Our team took the approval back', 7, false);

create function private.verification_changes_of(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('change', c.change, 'note', c.note, 'at', c.changed_at,
           'by', (select u.display_name from public.users u where u.id = c.changed_by),
           'approved_at', c.approved_at,
           'approved_by', (select u.display_name from public.users u where u.id = c.approved_by))
           order by c.changed_at desc, c.id desc), '[]'::jsonb)
    from private.verification_changes c where c.user_id = p_user
$$;

-- A decision that changes who may come. Places first: whoever waits moves up in the same transaction.
create function private.verification_places()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.state = 'approved' and not new.woman then
    perform private.give_up_places(new.user_id, true);
  elsif tg_op = 'UPDATE' and old.state = 'approved' and new.state = 'declined' then
    perform private.give_up_places(new.user_id, false);
  else
    return null;
  end if;
  perform private.forget_event_notices(new.user_id);
  return null;
end;
$$;
create trigger verification_places
  after insert or update of state, woman on private.verification_tries
  for each row execute function private.verification_places();

-- The approval in use of a person this caller looks after: a reviewer in their scope, or an admin. Never
-- one's own.
create function private.approved_verification(p_person uuid, p_lock boolean)
returns private.verification_tries
language plpgsql
set search_path = ''
as $$
declare
  t private.verification_tries;
begin
  perform private.require_reviewer_or_team();
  if p_lock then
    perform 1 from public.users u where u.id = p_person for update;
  end if;
  select x.* into t from private.verification_tries x where x.user_id = p_person and x.state = 'approved';
  if t.id is null or not private.is_person(p_person) or p_person = (select auth.uid())
     or not (private.may_review((select auth.uid()), t.says_woman) or public.is_admin()
             or coalesce((select auth.role()), '') = 'service_role') then
    perform private.refuse_event('P0002', 'not_found', 'no such verified person');
  end if;
  return t;
end;
$$;

create function private.change_note(p_note text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_note text := btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n');
begin
  if char_length(v_note) not between 1 and 300 then
    perform private.refuse_event('22023', 'note', 'say why, in 1 to 300 characters');
  end if;
  return v_note;
end;
$$;

create function public.verification_people(p_search text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_all boolean;
  v_search text := private.plain_words(p_search);
begin
  perform private.require_reviewer_or_team();
  v_all := public.is_admin() or coalesce((select auth.role()), '') = 'service_role';
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'person_id', p.user_id, 'name', p.name, 'approved_at', p.decided_at,
             'approved_by', (select u.display_name from public.users u where u.id = p.decided_by),
             'woman', p.woman, 'says_woman', p.says_woman,
             'picture', case when p.checker <> 'sample' then p.picture_path end,
             'changes', private.verification_changes_of(p.user_id)) order by p.decided_at desc, p.id)
      from (
        select t.*, private.customer_name(t.user_id) as name
          from private.verification_tries t
         where t.state = 'approved' and private.is_person(t.user_id) and t.user_id is distinct from v_me
           and (v_all or private.may_review(v_me, t.says_woman))
           and position(v_search in private.plain_words(private.customer_name(t.user_id))) > 0
         order by t.decided_at desc, t.id limit 50
      ) p
  ), '[]'::jsonb);
end;
$$;

-- The state is the one of a declined request, so everything that follows from it follows here too: the
-- picture goes, and the person can send a new one.
create function public.take_back_verification(p_person_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.verification_tries := private.approved_verification(p_person_id, true);
  v_note text := private.change_note(p_note);
begin
  insert into private.verification_changes (user_id, try_id, change, note, changed_by, approved_at, approved_by)
  values (p_person_id, t.id, 'taken_back', v_note, (select auth.uid()), t.decided_at, t.decided_by);
  update private.verification_tries x
     set state = 'declined', reason = 'taken_back', note = '', woman = null, decided_at = now(),
         decided_by = (select auth.uid())
   where x.id = t.id;
  perform private.tell(p_person_id, 'community', 'You are not verified any more',
    'Our team took the approval back, and your places at events were given up. You can take a new video.',
    '{"screen": "verification"}', 'verification:' || t.id || ':taken_back',
    -- A locked screen says nothing about it.
    p_push_title => 'A message from the Commotion team', p_push_body => 'Open the app to read it.');
end;
$$;

create function public.correct_verified_woman(p_person_id uuid, p_woman boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.verification_tries := private.approved_verification(p_person_id, true);
  v_note text := private.change_note(p_note);
begin
  if p_woman is null then
    perform private.refuse_event('22023', 'woman', 'say whether this person is a woman');
  end if;
  if t.woman = p_woman then
    perform private.refuse_event('55000', 'no_change', 'that is the answer already');
  end if;
  insert into private.verification_changes (user_id, try_id, change, note, changed_by, approved_at, approved_by)
  values (p_person_id, t.id, case when p_woman then 'woman' else 'not_woman' end, v_note, (select auth.uid()),
          t.decided_at, t.decided_by);
  update private.verification_tries x set woman = p_woman where x.id = t.id;
  perform private.tell(p_person_id, 'community', 'Your verification was corrected',
    'Our team corrected an answer on it. You are still verified, and the events you can join may have changed.',
    '{"screen": "verification"}', 'verification:' || t.id || ':corrected:' || private.epoch(clock_timestamp()),
    p_push_title => 'A message from the Commotion team', p_push_body => 'Open the app to read it.');
end;
$$;

-- As in 20261229120000_verification_review.sql, with what was changed before.
create or replace function public.verification_request(p_try_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_reviewer();
  t private.verification_tries := private.waiting_verification(v_user, p_try_id);
  v_name text := private.customer_name(t.user_id);
begin
  return jsonb_build_object(
    'id', t.id,
    'person', (select jsonb_build_object('id', u.id, 'name', v_name, 'initials', private.initials(v_name),
                 'since', u.created_at, 'suspended', private.is_suspended(u.id)) from public.users u where u.id = t.user_id),
    'sent_at', t.sent_at,
    'says_woman', t.says_woman,
    'turns', to_jsonb(t.turns),
    'seconds', t.seconds,
    'video', jsonb_build_object('there', private.verification_file_there('verification-videos', t.video_path)),
    'picture', jsonb_build_object('path', t.picture_path,
      'there', private.verification_file_there('verification-pictures', t.picture_path)),
    'picture_in_use', (select a.picture_path from private.verification_tries a
                        where a.user_id = t.user_id and a.state = 'approved' and a.checker <> 'sample'),
    'views', private.verification_views_of(t.id),
    'earlier', (
      select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'sent_at', e.sent_at, 'state', e.state,
               'turns', to_jsonb(e.turns), 'says_woman', e.says_woman, 'woman', e.woman,
               'reason', r.text, 'note', e.note, 'decided_at', e.decided_at,
               'decided_by', (select u.display_name from public.users u where u.id = e.decided_by),
               'views', private.verification_views_of(e.id)) order by e.sent_at desc, e.id), '[]'::jsonb)
        from private.verification_tries e
        left join private.verification_reasons r on r.key = e.reason
       where e.user_id = t.user_id and e.sent_at is not null and e.id <> t.id),
    'changes', private.verification_changes_of(t.user_id),
    'reasons', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'text', r.text) order by r.position, r.key), '[]'::jsonb)
                  from private.verification_reasons r where r.active));
end;
$$;

revoke all on function
  private.verification_changes_of(uuid), private.verification_places(),
  private.approved_verification(uuid, boolean), private.change_note(text)
  from public, anon, authenticated;
revoke all on function
  public.verification_people(text), public.take_back_verification(uuid, text),
  public.correct_verified_woman(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function
  public.verification_people(text), public.take_back_verification(uuid, text),
  public.correct_verified_woman(uuid, boolean, text)
  to authenticated, service_role;
