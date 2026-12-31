-- What people take off is erased, and the team's records about people have an end (docs/WHAT-WE-KEEP.md).
--
--   private.forget_removed_page_parts   the new step removed_page_parts, 00:34 in Lahore, before the files are asked for
--                                       (erase_files, 00:39): photos and answers somebody took off their own page
--   private.forget_old_reports          the new step old_reports, 00:54: reports and warnings a year after the answer
--   private.forget_former_staff         the new step former_staff, 00:57: names of baristas who left a year ago
--
-- Replaced, with only these additions:
--   private.daily_step, private.daily_job   the three steps (from 20270123120000_check_in_keeping.sql)
--   private.cafe_staff_removed              the PIN goes with the person (from 20261224140000_review_followups.sql)
--   public.add_page_photo                   a photo whose file is on its way out does not come back (from
--                                           20270124100000_photo_piles.sql)

-- ---------------------------------------------------------------------------
-- Photos and answers taken off a page
-- ---------------------------------------------------------------------------

-- 30 days after they were taken off, but not while a report about them is open, and then 30 days after its
-- answer. A report about the person holds the photos and answers that were on the page when it was sent, so it
-- counts for those. What the team removed stays until the account is erased (D114).
create function private.forget_removed_page_parts()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_keep constant interval := interval '30 days';
begin
  with gone as (
    delete from private.page_photos p
     where p.removed_at <= now() - c_keep and not p.removed_by_team
       and not exists (
         select 1 from private.people_reports r
          where (r.answered_at is null or r.answered_at > now() - c_keep)
            and ((r.kind = 'photo' and r.thing = p.id::text)
                 or (r.kind = 'person' and r.person_id = p.user_id
                     and r.snapshot -> 'photos' @> jsonb_build_array(jsonb_build_object('id', p.id)))))
    returning p.path)
  insert into private.files_to_erase (bucket_id, path) select 'person-photos', g.path from gone g on conflict do nothing;

  delete from private.page_prompts q
   where q.removed_at <= now() - c_keep and not q.removed_by_team
     and not exists (
       select 1 from private.people_reports r
        where (r.answered_at is null or r.answered_at > now() - c_keep)
          and r.kind = 'person' and r.person_id = q.user_id
          and r.created_at between q.created_at and q.removed_at
          and r.snapshot -> 'prompts' @> jsonb_build_array(jsonb_build_object('key', q.prompt)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports and warnings
-- ---------------------------------------------------------------------------

-- A year after the answer, for reports about people, photos, hangouts, messages, payments, communities and events
-- alike, and for warnings. Reports about a person go earlier with the account (private.erase_archive). What is open
-- waits for its answer. A report that keeps a photo hidden stays as long as the photo is there: without it the photo
-- would show again (private.photo_held, private.chat_photo_held).
create function private.forget_old_reports()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_keep constant interval := interval '1 year';
begin
  delete from private.people_reports r
   where r.answered_at <= now() - c_keep
     and not (r.kind = 'photo' and r.status <> 'dismissed' and exists (
       select 1 from private.page_photos p where p.id::text = r.thing and not p.removed_by_team))
     and not (r.kind = 'message' and r.status <> 'dismissed' and exists (
       select 1 from private.chat_messages m where m.id::text = r.thing and m.photo_id is not null and m.deleted_at is null));

  delete from public.flags f
   where f.status <> 'open' and coalesce(f.resolved_at, f.created_at) <= now() - c_keep;
end;
$$;

-- ---------------------------------------------------------------------------
-- People who worked at a café
-- ---------------------------------------------------------------------------

-- As private.archive_account does for somebody with an account. The row stays, so what they did at the counter stays
-- counted.
create function private.forget_former_staff()
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  update public.cafe_staff f set display_name = 'Former staff'
   where f.user_id is null and f.removed_at <= now() - interval '12 months' and f.display_name <> 'Former staff';
end;
$$;

-- Somebody who comes back gets a new PIN from the team.
create or replace function private.cafe_staff_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.end_staff_shifts(new.id);
  delete from private.staff_pins p where p.cafe_staff_id = new.id;
  return null;
end;
$$;

delete from private.staff_pins p using public.cafe_staff s where s.id = p.cafe_staff_id and s.removed_at is not null;

revoke all on function private.forget_removed_page_parts(), private.forget_old_reports(), private.forget_former_staff()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- A photo is not put back on the page while its file is being erased
-- ---------------------------------------------------------------------------
create or replace function public.add_page_photo(p_path text, p_pile text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '1 minute';
  v_user uuid := private.lock_me();
  v_old private.page_photos;
  v_pile text := p_pile;
  v_there boolean := true;
begin
  perform private.require_meeting(v_user);
  if private.photo_owner(p_path) is distinct from v_user then
    perform private.refuse_event('22023', 'path', 'a photo is in your own folder');
  end if;
  if p_pile not in ('coffee', 'activities') then
    perform private.refuse_event('22023', 'pile', 'no such pile');
  end if;
  select p.* into v_old from private.page_photos p where p.path = p_path;
  if v_old.removed_by_team then
    perform private.refuse_event('55000', 'removed', 'the team removed this photo');
  end if;
  if v_old.id is not null and v_old.removed_at is null then
    return public.my_page();
  end if;
  if (select count(*) from private.page_photos p where p.user_id = v_user and p.removed_at is null) >= 6 then
    perform private.refuse_event('CF072', 'six_photos', 'a page has at most six photos');
  end if;
  if v_pile is null then
    -- The pile it was in, else the first with room: there is one, with fewer than six photos.
    select t.pile into v_pile
      from unnest(array[v_old.pile, 'coffee', 'activities']) with ordinality t(pile, n)
     where t.pile is not null and private.pile_has_room(v_user, t.pile)
     order by t.n limit 1;
  elsif not private.pile_has_room(v_user, v_pile) then
    perform private.refuse_event('CF072', 'pile_full', 'a pile has at most three photos');
  end if;
  if to_regclass('storage.objects') is not null then
    select exists (select 1 from storage.objects o where o.bucket_id = 'person-photos' and o.name = p_path) into v_there;
  end if;
  if not v_there then
    perform private.refuse_event('CF075', 'no_file', 'nothing was uploaded at this path');
  end if;

  insert into private.page_photos (user_id, path, pile, position)
  values (v_user, p_path, v_pile,
          (select coalesce(max(p.position), 0) + 1 from private.page_photos p where p.user_id = v_user))
  on conflict (path) do update
    set removed_at = null,
        pile = excluded.pile,
        -- Undo: back in its place. Later than that it is added again, and goes last.
        position = case when page_photos.removed_at > now() - c_undo_within then page_photos.position
                        else excluded.position end;
  -- Taken off 30 days ago, and its file is about to go. Looked at after the row above, which waits for the nightly job.
  if exists (select 1 from private.files_to_erase f where f.bucket_id = 'person-photos' and f.path = p_path) then
    perform private.refuse_event('CF075', 'no_file', 'this photo is being erased');
  end if;
  return public.my_page();
end;
$$;

-- ---------------------------------------------------------------------------
-- The nightly steps
-- ---------------------------------------------------------------------------
create or replace function private.daily_step(p_step text)
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    case p_step
      when 'close_seasons' then
        perform public.close_ended_seasons();
      when 'open_month' then
        perform private.open_month();
      when 'cafe_scores' then
        -- A review weighs less with age, so scores move with no new review.
        perform private.refresh_cafe_scores();
      when 'old_notifications' then
        perform public.delete_old_notifications();
      when 'rewards_ending' then
        perform private.tell_rewards_ending();
      when 'season_ending' then
        perform private.tell_season_ending();
      when 'find_flags' then
        perform private.find_flags();
      when 'erase_accounts' then
        -- These two go on past a failure, and give it back for the log.
        v_error := private.erase_accounts();
      when 'erase_files' then
        v_error := private.erase_files();
      when 'old_check_ins' then
        perform private.delete_old_check_ins();
      when 'find_check_in_flags' then
        perform private.find_check_in_flags();
      when 'removed_page_parts' then
        perform private.forget_removed_page_parts();
      when 'old_reports' then
        perform private.forget_old_reports();
      when 'former_staff' then
        perform private.forget_former_staff();
    end case;
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'daily job, step %: %', p_step, v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values (p_step, v_error) returning l.*;
end;
$$;

create or replace function private.daily_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_step text;
begin
  foreach v_step in array array['close_seasons', 'open_month', 'cafe_scores', 'old_notifications',
                                'rewards_ending', 'season_ending', 'find_flags', 'removed_page_parts',
                                'erase_accounts', 'erase_files', 'old_check_ins', 'find_check_in_flags',
                                'old_reports', 'former_staff'] loop
    return query select * from private.daily_step(v_step);
  end loop;
end;
$$;

select cron.schedule('commotion-daily-removed-page-parts', '34 19 * * *', $$select private.daily_step('removed_page_parts')$$);
select cron.schedule('commotion-daily-old-reports', '54 19 * * *', $$select private.daily_step('old_reports')$$);
select cron.schedule('commotion-daily-former-staff', '57 19 * * *', $$select private.daily_step('former_staff')$$);
