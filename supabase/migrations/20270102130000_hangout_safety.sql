-- Hangouts, last part: what happens when somebody may not be in one any more, reports, the team, and how
-- long things are kept (docs/contracts/hangouts.md).
--
-- Triggers on the tables of other jobs, not changes to their functions: whatever suspends, bans, blocks,
-- takes a verification back or deletes an account, the person is out in the same transaction.

-- Out of every hangout that is not over. Their own to come are cancelled, because there is nobody to answer
-- and nobody to meet; one that is on goes on without them. p_women_only: only the women-only ones.
create function private.leave_hangouts(p_user uuid, p_women_only boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  h private.hangouts;
begin
  for h in
    select x.* from private.hangouts x
     where x.id in (select w.id from private.hangouts_with(p_user) w(id))
       and private.hangout_status(x) in ('coming', 'on') and (x.women_only or not p_women_only)
     order by x.id for update
  loop
    if h.starter_id = p_user then
      if private.hangout_status(h) = 'coming' then
        perform private.end_hangout(h.id);
      end if;
      perform private.leave_group_chat(c.id, p_user) from private.chats c where c.hangout_id = h.id;
    else
      update private.hangout_people p set state = 'withdrawn', ended_at = now()
       where p.hangout_id = h.id and p.user_id = p_user and p.state = 'asked';
      perform private.take_out_of_hangout(h, p_user, 'left');
    end if;
  end loop;
end;
$$;

create function private.hangouts_person_out()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.users u where u.id = new.user_id) then
    perform private.leave_hangouts(new.user_id, false);
  end if;
  return null;
end;
$$;
create trigger people_suspensions_leave_hangouts
  after insert on private.people_suspensions
  for each row when (new.lifted_at is null) execute function private.hangouts_person_out();
create trigger account_bans_leave_hangouts
  after insert on private.account_bans
  for each row when (new.lifted_at is null) execute function private.hangouts_person_out();

-- An approval that is taken back, or that does not say "a woman" any more. An approval that a newer one
-- replaces is not taken back.
create function private.hangouts_verification_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.state = 'approved' and new.state = 'declined' then
    perform private.leave_hangouts(new.user_id, false);
  elsif new.state = 'approved' and not new.woman then
    perform private.leave_hangouts(new.user_id, true);
  else
    return null;
  end if;
  -- That there was a women-only one is not for them to read any more.
  delete from public.notifications n
   where n.user_id = new.user_id and n.kind = 'hangout'
     and n.target ->> 'hangoutId' in (select x.id::text from private.hangouts x where x.women_only and x.starter_id is distinct from new.user_id);
  return null;
end;
$$;
create trigger verification_tries_leave_hangouts
  after insert or update of state, woman on private.verification_tries
  for each row execute function private.hangouts_verification_changed();

-- Before the account goes, while its rows still say who it is. The archive has been written by then
-- (private.archive_account), and a restored account finds its hangouts as they are left here. The address
-- goes at once: it can be the person's home.
create function private.hangouts_account_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.leave_hangouts(old.id, false);
  delete from private.hangout_places p using private.hangouts h where h.id = p.hangout_id and h.starter_id = old.id;
  return old;
end;
$$;
create trigger users_leave_hangouts
  before delete on public.users
  for each row execute function private.hangouts_account_deleted();

-- ---------------------------------------------------------------------------
-- A block. The two never meet in a hangout to come: one of them is out, and nobody is told why.
--   the starter and somebody going     that person is out, whoever blocked
--   two people going                   whoever blocked leaves. The other way round, anybody could throw
--                                      somebody out of a hangout by blocking them, and they would notice.
--   one going, one waiting             the one who waits is not in the starter's list any more
-- ---------------------------------------------------------------------------
create function private.hangouts_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  h private.hangouts;
  v_other uuid;
begin
  for h in
    select x.* from private.hangouts x
     where x.id in (select w.id from private.hangouts_with(new.user_id) w(id)
                    intersect select w.id from private.hangouts_with(new.blocked_user_id) w(id))
       and private.hangout_status(x) = 'coming'
     order by x.id for update
  loop
    if h.starter_id in (new.user_id, new.blocked_user_id) then
      v_other := case when h.starter_id = new.user_id then new.blocked_user_id else new.user_id end;
      perform private.forget_hangout_notices(v_other, h.id);
      perform private.take_out_of_hangout(h, v_other, case when v_other = new.user_id then 'left' else 'removed' end);
    elsif private.hangout_state_of(new.user_id, h.id) = 'accepted'
          and private.hangout_state_of(new.blocked_user_id, h.id) = 'accepted' then
      perform private.forget_hangout_notices(new.user_id, h.id);
      perform private.take_out_of_hangout(h, new.user_id, 'left');
    end if;
    perform private.drop_hangout_requests(h);
  end loop;
  return null;
end;
$$;
create trigger person_blocks_leave_hangouts
  after insert on private.person_blocks
  for each row execute function private.hangouts_blocked();

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------

-- Whether this person was in it at any time: a block, a removal or leaving is no way to keep somebody from
-- reporting. For 30 days after the start.
create function private.met_in_hangout(p_user uuid, h private.hangouts)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select h.starts_at > now() - interval '30 days'
     and (coalesce(h.starter_id = p_user, false)
          or exists (select 1 from private.hangout_people p
                      where p.hangout_id = h.id and p.user_id = p_user and p.accepted_at is not null))
$$;

-- The place is not in the copy: whoever reads the reports needs to know what was planned, not whose door it
-- was at.
create function public.report_hangout(p_hangout_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id;
  if not found or (private.hangout_access(v_user, h) = 'none' and private.hangout_state_of(v_user, h.id) is null) then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  return private.write_people_report('hangout', h.id::text, h.starter_id, p_reason, p_note, jsonb_build_object(
    'name', private.customer_name(h.starter_id), 'title', h.title, 'starts_at', h.starts_at, 'area', h.area, 'city', h.city,
    'women_only', h.women_only, 'people', h.people, 'going', private.hangout_going(h.id)));
end;
$$;

-- As report_person, for somebody met in a hangout, whatever stands between the two since.
create function public.report_from_hangout(p_hangout_id uuid, p_person_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id;
  if not found or not private.is_person(p_person_id) or not private.met_in_hangout(v_user, h)
     or not (private.met_in_hangout(p_person_id, h)
             or (h.starter_id = v_user and private.hangout_state_of(p_person_id, h.id) is not null)) then
    perform private.refuse_event('P0002', 'not_found', 'no such person in this hangout');
  end if;
  return private.write_people_report('person', p_person_id::text, p_person_id, p_reason, p_note, jsonb_build_object(
    'name', private.customer_name(p_person_id), 'photos', private.shown_photos(p_person_id, true),
    'prompts', private.shown_prompts(p_person_id)));
end;
$$;

-- For the team. The starter reads the reason, everybody else only that it is cancelled.
create function public.team_end_hangout(p_hangout_id uuid, p_reason text, p_report_ids uuid[] default '{}')
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text;
  h private.hangouts;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  h := private.lock_hangout(p_hangout_id);
  if private.hangout_status(h) in ('cancelled', 'over') then
    perform private.refuse_event('55000', private.hangout_status(h), 'this hangout ended already');
  end if;
  perform private.end_hangout(h.id);
  update private.hangouts x set ended_by = (select auth.uid()), ended_reason = v_reason where x.id = h.id;
  perform private.answer_people_reports(p_report_ids, 'hangout', h.id::text, 'hangout_removed');
  perform private.tell_hangout(h.starter_id, 'hangout_ended', h, 'The Commotion team ended your hangout', v_reason);
end;
$$;

-- ---------------------------------------------------------------------------
-- How long things are kept
-- ---------------------------------------------------------------------------

create function private.clean_hangouts()
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  -- Nobody answered in time. Every function here says so from the start on; this only writes it down.
  update private.hangout_people p set state = 'lapsed', ended_at = now()
    from private.hangouts h
   where h.id = p.hangout_id and p.state = 'asked' and private.hangout_status(h) <> 'coming';
  -- Where people met, 30 days after, together with the chat.
  delete from private.hangout_places p using private.hangouts h
   where h.id = p.hangout_id and least(h.starts_at, h.cancelled_at) <= now() - interval '30 days';
end;
$$;

-- As private.clean_chats_job: a run that fails is undone on its own and leaves its error in the log.
create function private.clean_hangouts_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    perform private.clean_hangouts();
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'cleaning the hangouts: %', v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values ('clean_hangouts', v_error) returning l.*;
end;
$$;

select cron.schedule('hangouts-cleanup', '45 19 * * *', 'select private.clean_hangouts_job()');

-- The erase, 30 days after an account was deleted: the titles they wrote, and what the team wrote about one.
-- A trigger on the archive, as private.erase_chat_person.
create function private.erase_hangout_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_title constant text := 'A hangout';
  v_ids uuid[];
begin
  if old.restored_at is not null or exists (select 1 from auth.users u where u.id = old.user_id) then
    return null;
  end if;
  select coalesce(array_agg((l.value -> 'key' ->> 'id')::uuid), '{}') into v_ids
    from jsonb_array_elements(old.links) l
   where l.value ->> 'table' = 'private.hangouts' and l.value ->> 'column' = 'starter_id';
  update private.hangouts h set title = c_title, ended_reason = null where h.id = any (v_ids);
  perform private.set_group_chat(c.id, c_title, c.closes_at) from private.chats c where c.hangout_id = any (v_ids);
  return null;
end;
$$;
create trigger archived_accounts_erase_hangouts
  after update of erased_at on private.archived_accounts
  for each row when (old.erased_at is null and new.erased_at is not null)
  execute function private.erase_hangout_person();

revoke all on function
  private.leave_hangouts(uuid, boolean), private.hangouts_person_out(), private.hangouts_verification_changed(),
  private.hangouts_account_deleted(), private.hangouts_blocked(), private.met_in_hangout(uuid, private.hangouts),
  private.clean_hangouts(), private.clean_hangouts_job(), private.erase_hangout_person()
  from public, anon, authenticated;
revoke all on function
  public.report_hangout(uuid, text, text), public.report_from_hangout(uuid, uuid, text, text),
  public.team_end_hangout(uuid, text, uuid[])
  from public, anon, authenticated;
grant execute on function
  public.report_hangout(uuid, text, text), public.report_from_hangout(uuid, uuid, text, text),
  public.team_end_hangout(uuid, text, uuid[])
  to authenticated, service_role;
