-- The photos and the mark of a community (13.2): up to six photos in the order its organisers set, and one mark.
--
-- The edge function community-photo is the only one that puts a file in the bucket: it asks start_community_picture
-- as the person, takes the hidden details out of the picture, stores it and tells finish_community_picture with the
-- service role. It is on the page once save_community_page names it. communities.photos and communities.mark hold
-- the paths, as they were made to.
--
-- Refusals, with the word in DETAIL: 42501 not_organiser, P0002 not_found, CF122 day (30 pictures in 24 hours),
-- 22023 kind, photos (more than six, or one twice), picture (not one of this community's), CF210 changed (another
-- organiser changed the photos meanwhile), CF213 removed (the team took this one off).
-- For the team: 55000 removed.

create table private.community_pictures (
  path text primary key,
  community_id uuid not null references public.communities (id) on delete cascade,
  kind text not null check (kind in ('photo', 'mark')),
  added_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  -- The file is there, without its hidden details.
  stored_at timestamptz,
  -- Taken off by the team, which keeps it for 30 days in case somebody asks.
  removed_at timestamptz,
  removed_by uuid references public.users (id) on delete set null,
  removed_reason text check (char_length(removed_reason) between 1 and 300),
  check ((removed_at is null) = (removed_reason is null))
);
create index community_pictures_community_idx on private.community_pictures (community_id);
create index community_pictures_added_by_idx on private.community_pictures (added_by);
create index community_pictures_removed_by_idx on private.community_pictures (removed_by);
alter table private.community_pictures enable row level security;
revoke all on table private.community_pictures from public, anon, authenticated;

insert into private.push_words (key_start, push_title, push_body) values
  ('community_picture', null, 'Open the app to see why.');

-- A picture that is forgotten takes its file with it, tonight.
create function private.forget_community_picture()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.files_to_erase (bucket_id, path) values ('community-pictures', old.path) on conflict do nothing;
  return null;
end;
$$;
create trigger forget_community_picture after delete on private.community_pictures
  for each row execute function private.forget_community_picture();

-- ---------------------------------------------------------------------------
-- Adding one
-- ---------------------------------------------------------------------------

create function public.start_community_picture(p_community_id uuid, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := (select auth.uid());
  -- Nobody can guess it, and no two are the same.
  v_path constant text := p_community_id || '/' || gen_random_uuid() || '.jpg';
begin
  perform private.community_as_organiser(p_community_id, false);
  if p_kind is null or p_kind not in ('photo', 'mark') then
    perform private.refuse_event('22023', 'kind', 'a picture is a photo or a mark');
  end if;
  perform private.chat_limit(v_user, 'community_pictures_day', 30, interval '24 hours', 'day');
  insert into private.community_pictures (path, community_id, kind, added_by)
  values (v_path, p_community_id, p_kind, v_user);
  return jsonb_build_object('path', v_path);
end;
$$;

-- Whoever sent it may have stopped running the community meanwhile.
create function public.finish_community_picture(p_path text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'only the server can do this' using errcode = '42501';
  end if;
  update private.community_pictures p set stored_at = clock_timestamp()
   where p.path = p_path and p.stored_at is null
     and exists (select 1 from public.communities c join public.community_roles r on r.community_id = c.id
                  where c.id = p.community_id and c.hidden_at is null and r.user_id = p.added_by);
  if not found then
    perform private.refuse_event('22023', 'picture', 'no such picture');
  end if;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- The page, saved in one go (13.2)
-- ---------------------------------------------------------------------------

-- Null leaves a part as it is; an empty mark takes the mark off. p_had: the photos as the organiser saw them when
-- they began, so that two people at once do not undo each other. Answers with the page as it is now.
create function public.save_community_page(
  p_community_id uuid,
  p_kind text default null,
  p_about text default null,
  p_whatsapp text default null,
  p_photos text[] default null,
  p_had text[] default null,
  p_mark text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, true);
  v_photos text[] := coalesce(p_photos, v_community.photos);
  v_mark text := case when p_mark is null then v_community.mark else nullif(btrim(p_mark), '') end;
  v_page jsonb;
begin
  if p_photos is not null and p_had is distinct from v_community.photos and p_photos is distinct from v_community.photos then
    perform private.refuse_event('CF210', 'changed', 'somebody else changed the photos meanwhile');
  end if;
  if cardinality(v_photos) > 6 or cardinality(v_photos) <> (select count(distinct x) from unnest(v_photos) x) then
    perform private.refuse_event('22023', 'photos', 'a page has up to six photos, each once');
  end if;
  perform private.usable_picture(p_community_id, x.path, 'photo')
     from unnest(v_photos) x(path) where x.path is null or not x.path = any (v_community.photos);
  if v_mark is distinct from v_community.mark and v_mark is not null then
    perform private.usable_picture(p_community_id, v_mark, 'mark');
  end if;

  -- The words have their own rules, and refuse the pictures with them.
  v_page := public.edit_community_page(p_community_id, p_kind, p_about, p_whatsapp);
  update public.communities c set photos = v_photos, mark = v_mark
   where c.id = p_community_id and (c.photos, c.mark) is distinct from (v_photos, v_mark);
  -- What was on the page and is not any more.
  delete from private.community_pictures p
   where p.community_id = p_community_id and p.removed_at is null
     and (p.path = any (v_community.photos) or p.path = v_community.mark)
     and not (p.path = any (v_photos)) and p.path is distinct from v_mark;
  return v_page || jsonb_build_object('photos', to_jsonb(v_photos), 'mark', v_mark);
end;
$$;

create function private.usable_picture(p_community_id uuid, p_path text, p_kind text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p private.community_pictures;
begin
  select x.* into p from private.community_pictures x
   where x.path = p_path and x.community_id = p_community_id and x.kind = p_kind and x.stored_at is not null;
  if not found then
    perform private.refuse_event('22023', 'picture', 'no such picture');
  elsif p.removed_at is not null then
    perform private.refuse_event('CF213', 'removed', 'the team removed this picture');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The team
-- ---------------------------------------------------------------------------

-- What is on the page, and what the team took off, for the admin page of the community.
create function public.team_community_pictures(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object('path', p.path, 'kind', p.kind, 'added_at', p.created_at,
             'added_by', (select u.display_name from public.users u where u.id = p.added_by),
             'removed_at', p.removed_at, 'reason', p.removed_reason)
             order by p.removed_at nulls first, p.kind, array_position(c.photos, p.path), p.path)
      from private.community_pictures p join public.communities c on c.id = p.community_id
     where p.community_id = p_community_id
       and (p.path = any (c.photos) or p.path = c.mark or p.removed_at is not null)), '[]'::jsonb);
end;
$$;

-- Everybody who runs the community reads the reason.
create function public.team_remove_community_picture(p_path text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_id uuid;
  v_community public.communities;
  p private.community_pictures;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  select x.community_id into v_id from private.community_pictures x where x.path = p_path;
  -- The community first, as a save does.
  select c.* into v_community from public.communities c where c.id = v_id for no key update;
  select x.* into p from private.community_pictures x where x.path = p_path for update;
  if p.path is null then
    perform private.refuse_event('P0002', 'not_found', 'no such picture');
  elsif p.removed_at is not null then
    perform private.refuse_event('55000', 'removed', 'the team removed this picture before');
  end if;
  update private.community_pictures x
     set removed_at = clock_timestamp(), removed_by = (select auth.uid()), removed_reason = v_reason
   where x.path = p_path;
  update public.communities c
     set photos = array_remove(c.photos, p_path), mark = nullif(c.mark, p_path)
   where c.id = v_id and (p_path = any (c.photos) or c.mark = p_path);
  perform private.tell(r.user_id, 'community',
    'The Commotion team removed ' || case p.kind when 'mark' then 'the mark of ' else 'a photo from ' end || v_community.name,
    v_reason, jsonb_build_object('screen', 'community', 'communityId', v_id), 'community_picture:' || p_path)
    from public.community_roles r where r.community_id = v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may see the files
-- ---------------------------------------------------------------------------

-- Whoever may open the page. Those of a hidden community, what is not on the page yet and what was taken off: the
-- team only. An organiser sees what they just sent from their own phone, not from here.
create function private.may_read_community_picture(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_person((select auth.uid()))
     -- Nobody lists a folder: paths come from the page.
     or coalesce(current_setting('storage.operation', true), '') like '%list%' then
    return false;
  end if;
  return public.is_admin() or exists (
    select 1 from private.community_pictures p join public.communities c on c.id = p.community_id
     where p.path = p_path and p.removed_at is null and c.hidden_at is null
       and (p.path = any (c.photos) or p.path = c.mark));
end;
$$;

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'no storage here: the bucket community-pictures and its policy are left out';
    return;
  end if;
  execute $sql$
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('community-pictures', 'community-pictures', false, 5 * 1024 * 1024, array['image/jpeg'])
    on conflict (id) do update
      set public = excluded.public, file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types
  $sql$;
  -- No policy to add, change or delete one: only the server does.
  execute $sql$
    create policy "community-pictures: read what the page shows" on storage.objects for select to authenticated
      using (bucket_id = 'community-pictures' and private.may_read_community_picture(name))
  $sql$;
end;
$$;

-- ---------------------------------------------------------------------------
-- What is not used any more
-- ---------------------------------------------------------------------------

-- Sent and never saved: after a day. Taken off by the team: after 30 days.
create function private.clean_community_pictures()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from private.community_pictures p
   using public.communities c
   where c.id = p.community_id
     and case when p.removed_at is not null then p.removed_at <= now() - interval '30 days'
              else p.created_at <= now() - interval '1 day'
                   and not (p.path = any (c.photos)) and p.path is distinct from c.mark end
$$;

-- As private.clean_chats_job: a run that fails is undone on its own and leaves its error in the log.
create function private.clean_community_pictures_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    perform private.clean_community_pictures();
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'cleaning the pictures of communities: %', v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values ('clean_community_pictures', v_error) returning l.*;
end;
$$;

-- Before the files are asked for (19:39).
select cron.schedule('commotion-community-pictures', '35 19 * * *', 'select private.clean_community_pictures_job()');

revoke all on function
  private.forget_community_picture(), private.usable_picture(uuid, text, text), private.may_read_community_picture(text),
  private.clean_community_pictures(), private.clean_community_pictures_job()
  from public, anon, authenticated;
-- The policy asks it as the person who reads.
grant execute on function private.may_read_community_picture(text) to authenticated;
revoke all on function
  public.start_community_picture(uuid, text), public.finish_community_picture(text),
  public.save_community_page(uuid, text, text, text, text[], text[], text),
  public.team_community_pictures(uuid), public.team_remove_community_picture(text, text)
  from public, anon, authenticated;
grant execute on function
  public.start_community_picture(uuid, text),
  public.save_community_page(uuid, text, text, text, text[], text[], text),
  public.team_community_pictures(uuid), public.team_remove_community_picture(text, text)
  to authenticated;
grant execute on function
  public.finish_community_picture(text), public.team_community_pictures(uuid),
  public.team_remove_community_picture(text, text)
  to service_role;
