-- M11b, first part: a person's page (7.12 to 7.32), its photos in storage, the step before a first
-- hangout, photo or message, blocking and hiding. For the app; docs/contracts/people.md has every
-- answer and refusal.
--
--   person_page               somebody's page, as the caller may see it
--   my_page                   what Edit your page needs; everything that changes the page returns it
--   set_page_visibility, add_page_photo, order_page_photos, remove_page_photo, set_page_prompt,
--   remove_page_prompt
--   meeting_access, accept_meeting_terms, mark_photo_asked
--   block_person, unblock_person, hide_person, unhide_person, my_blocked_people

-- ---------------------------------------------------------------------------
-- Photos: a private bucket. A file is <person id>/<file id>.<jpg, jpeg, png or webp>.
--
-- Reading goes through a policy on the file, not through links made by the server: one check,
-- private.may_open_page, for the page and its photos, and no edge function with a secret key. The app
-- makes a link that lasts a minute, and the policy is checked when it is made.
--
-- There is no policy to change or delete a file, so a photo cannot be swapped after somebody saw it,
-- and nothing that was reported goes away (D114). Files of a deleted account stay, and the first
-- check below lets nobody read them.
-- ---------------------------------------------------------------------------
create function private.photo_owner(p_path text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
              then split_part(p_path, '/', 1)::uuid end
$$;

create function private.may_read_photo(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_owner uuid := private.photo_owner(p_path);
  v_photo private.page_photos;
begin
  if v_viewer is null or v_owner is null or not private.is_person(v_viewer) or not private.is_person(v_owner) then
    return false;
  end if;
  -- The storage service says what it is doing. Nobody lists a folder: paths come from the page.
  if coalesce(current_setting('storage.operation', true), '') like '%list%' then
    return false;
  end if;
  -- The team also sees what was removed, to judge a report.
  if public.is_admin() then
    return true;
  end if;
  select p.* into v_photo from private.page_photos p where p.path = p_path;
  if not found then
    -- Uploaded a moment ago, and not on the page yet.
    return v_viewer = v_owner;
  end if;
  return v_photo.removed_at is null
     and (v_viewer = v_owner or (private.may_open_page(v_viewer, v_owner) and not private.photo_held(v_photo.id)));
end;
$$;

-- Into your own folder only, once the terms are accepted, and at most 30 files in a day.
create function private.may_add_photo(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or private.photo_owner(p_path) is distinct from v_user or not private.is_person(v_user)
     or private.is_suspended(v_user) or not private.meeting_terms_accepted(v_user) then
    return false;
  end if;
  return (select count(*) from storage.objects o
           where o.bucket_id = 'person-photos' and o.name like v_user::text || '/%'
             and o.created_at > now() - interval '1 day') < 30;
end;
$$;

revoke all on function private.photo_owner(text), private.may_read_photo(text), private.may_add_photo(text)
  from public, anon, authenticated;
-- The policies call these as the person who asks. The private schema itself stays closed to them, so
-- they can be reached by a policy and in no other way.
grant execute on function private.may_read_photo(text), private.may_add_photo(text) to authenticated;

-- A database without the storage service, such as a bare Postgres, has no bucket and still migrates.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'no storage here: the bucket person-photos and its policies are left out';
    return;
  end if;
  execute $sql$
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('person-photos', 'person-photos', false, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update
      set public = excluded.public, file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types
  $sql$;
  execute $sql$
    create policy "person-photos: read what the page shows" on storage.objects for select to authenticated
      using (bucket_id = 'person-photos' and private.may_read_photo(name))
  $sql$;
  execute $sql$
    create policy "person-photos: add to your own folder" on storage.objects for insert to authenticated
      with check (bucket_id = 'person-photos' and private.may_add_photo(name))
  $sql$;
end;
$$;

-- ---------------------------------------------------------------------------
-- What is on a page
-- ---------------------------------------------------------------------------

-- [{id, path}], in order. p_all: also what is held back while the team looks.
create function private.shown_photos(p_person uuid, p_all boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path) order by p.position, p.id), '[]'::jsonb)
    from private.page_photos p
   where p.user_id = p_person and p.removed_at is null and (p_all or not private.photo_held(p.id))
$$;

-- [{key, prompt, answer}], in order.
create function private.shown_prompts(p_person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', p.prompt, 'prompt', c.prompt, 'answer', p.answer)
                            order by p.position, p.id), '[]'::jsonb)
    from private.page_prompts p
    join private.page_prompt_choices c on c.key = p.prompt
   where p.user_id = p_person and p.removed_at is null
$$;

-- The communities a person is in, by name. One the team hid is left out; its column is read by name
-- because it comes with another change (M12).
create function private.person_communities(p_person uuid)
returns table (id uuid, name text, kind text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.kind
    from public.community_members m
    join public.communities c on c.id = m.community_id
   where m.user_id = p_person and to_jsonb(c) ->> 'hidden_at' is null
   order by c.name, c.id
$$;

-- This month's XP and place, the same as on the leaderboard, in the city where the person has most of
-- it. Null when they hide from the leaderboard.
create function private.page_season(p_person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('xp', coalesce(t.xp, 0),
           'rank', (select r.rank from private.season_ranking(t.season_id) r where r.user_id = p_person))
    from public.users u
    left join lateral (
      select s.season_id, s.xp from public.season_totals s
        join public.seasons e on e.id = s.season_id and e.starts_at = private.season_start(null)
       where s.user_id = u.id
       order by s.xp desc, e.city limit 1) t on true
   where u.id = p_person and not u.hidden_from_boards
$$;

create function public.person_page(p_person_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.require_signed_in();
  v_you boolean := coalesce(p_person_id = v_viewer, false);
  v_person public.users;
  v_name text;
begin
  if not private.is_person(p_person_id) then
    return jsonb_build_object('state', 'left');
  end if;
  select u.* into v_person from public.users u where u.id = p_person_id;
  v_name := private.customer_name(p_person_id);

  if not private.may_open_page(v_viewer, p_person_id) then
    -- Only somebody who meets them learns that the page is private. For anybody else one answer covers
    -- a block, a hide and nothing in common.
    if private.hangout_tie(v_viewer, p_person_id) is null or private.kept_apart(v_viewer, p_person_id) then
      return jsonb_build_object('state', 'unavailable');
    end if;
    return jsonb_build_object('state', 'private', 'name', v_name, 'initials', private.initials(v_name));
  end if;

  return jsonb_build_object(
      'state', 'open',
      'you', v_you,
      'name', v_name,
      'initials', private.initials(v_name),
      -- A visit by phone number is not a scan, and one that was taken back is no visit.
      'scanned', exists (select 1 from public.visits v
                          where v.user_id = p_person_id and v.method = 'pass' and v.undone_at is null),
      'photos', private.shown_photos(p_person_id, v_you),
      'prompts', private.shown_prompts(p_person_id),
      'communities', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind) order by c.name, c.id), '[]'::jsonb)
          from private.person_communities(p_person_id) c where v_person.show_name),
      'shared', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name, c.id), '[]'::jsonb)
          from private.person_communities(p_person_id) c
         where not v_you and v_person.show_name
           and (select u.show_name from public.users u where u.id = v_viewer)
           and exists (select 1 from public.community_members m where m.community_id = c.id and m.user_id = v_viewer)),
      'season', private.page_season(p_person_id),
      'since', private.season_month(v_person.created_at),
      'cafe_visits', (select count(*) from public.visits v
                       where v.user_id = p_person_id and v.method = 'pass' and v.undone_at is null),
      'hangouts', private.hangouts_been_to(p_person_id))
    || coalesce((
      select jsonb_build_object('area', c.area, 'city', c.city)
        from private.person_settings s
        join public.cafes c on c.area = s.home_area
       where s.user_id = p_person_id
       order by c.status = 'live' desc, c.city limit 1), '{"area": null, "city": null}'::jsonb);
end;
$$;

create function public.my_page()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return (
    select jsonb_build_object(
      'visibility', coalesce((select s.visibility from private.page_settings s where s.user_id = v_user), 'everyone'),
      'photos', private.shown_photos(v_user, true),
      'prompts', private.shown_prompts(v_user),
      'choices', (
        select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'prompt', c.prompt,
                 'answered', exists (select 1 from private.page_prompts p
                                      where p.user_id = v_user and p.prompt = c.key and p.removed_at is null))
                 order by c.position, c.key), '[]'::jsonb)
          from private.page_prompt_choices c where c.active),
      'area', (select s.home_area from private.person_settings s where s.user_id = v_user),
      'communities', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind, 'shown', u.show_name)
                                  order by c.name, c.id), '[]'::jsonb)
          from private.person_communities(v_user) c),
      'limits', jsonb_build_object('photos', 6, 'prompts', 3, 'answer', 80))
      from public.users u where u.id = v_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Changing your page
-- ---------------------------------------------------------------------------

-- The caller, with their row locked: two taps at once are taken one after the other.
create function private.lock_me()
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  perform 1 from public.users u where u.id = v_user for update;
  if not found then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

create function public.set_page_visibility(p_visibility text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  if p_visibility is null or p_visibility not in ('everyone', 'hangouts', 'private') then
    perform private.refuse_event('22023', 'visibility', 'no such choice');
  end if;
  insert into private.page_settings (user_id, visibility) values (v_user, p_visibility)
  on conflict (user_id) do update set visibility = excluded.visibility;
  return public.my_page();
end;
$$;

create function public.add_page_photo(p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '1 minute';
  v_user uuid := private.lock_me();
  v_old private.page_photos;
  v_there boolean := true;
begin
  perform private.require_meeting(v_user);
  if private.photo_owner(p_path) is distinct from v_user then
    perform private.refuse_event('22023', 'path', 'a photo is in your own folder');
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
  if to_regclass('storage.objects') is not null then
    select exists (select 1 from storage.objects o where o.bucket_id = 'person-photos' and o.name = p_path) into v_there;
  end if;
  if not v_there then
    perform private.refuse_event('CF075', 'no_file', 'nothing was uploaded at this path');
  end if;

  insert into private.page_photos (user_id, path, position)
  values (v_user, p_path,
          (select coalesce(max(p.position), 0) + 1 from private.page_photos p where p.user_id = v_user))
  on conflict (path) do update
    set removed_at = null,
        -- Undo: back in its place. Later than that it is added again, and goes last.
        position = case when page_photos.removed_at > now() - c_undo_within then page_photos.position
                        else excluded.position end;
  return public.my_page();
end;
$$;

create function public.order_page_photos(p_photo_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  if (select array_agg(p.id order by p.id) from private.page_photos p where p.user_id = v_user and p.removed_at is null)
     is distinct from (select array_agg(t.id order by t.id) from unnest(p_photo_ids) t(id)) then
    perform private.refuse_event('55000', 'changed', 'these are not the photos of the page');
  end if;
  update private.page_photos p set position = t.n
    from unnest(p_photo_ids) with ordinality t(id, n)
   where p.id = t.id;
  return public.my_page();
end;
$$;

create function public.remove_page_photo(p_photo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  update private.page_photos p set removed_at = now()
   where p.id = p_photo_id and p.user_id = v_user and p.removed_at is null;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such photo on your page');
  end if;
  return public.my_page();
end;
$$;

create function public.set_page_prompt(p_prompt text, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '1 minute';
  v_user uuid := private.lock_me();
  v_answer text := private.one_line(p_answer);
  v_position integer;
begin
  perform private.require_not_suspended(v_user);
  if not exists (select 1 from private.page_prompt_choices c
                  where c.key = p_prompt
                    and (c.active or exists (select 1 from private.page_prompts p
                                              where p.user_id = v_user and p.prompt = c.key and p.removed_at is null))) then
    perform private.refuse_event('22023', 'prompt', 'no such prompt');
  end if;
  if char_length(v_answer) not between 1 and 80 then
    perform private.refuse_event('22023', 'answer', 'an answer has 1 to 80 characters');
  end if;
  perform private.check_contact(v_answer);
  perform private.check_words(v_answer);

  update private.page_prompts p set answer = v_answer, edited_at = now()
   where p.user_id = v_user and p.prompt = p_prompt and p.removed_at is null;
  if found then
    return public.my_page();
  end if;
  if (select count(*) from private.page_prompts p where p.user_id = v_user and p.removed_at is null) >= 3 then
    perform private.refuse_event('CF072', 'three_prompts', 'a page has at most three prompts');
  end if;
  -- Undo: back in its place.
  select p.position into v_position from private.page_prompts p
   where p.user_id = v_user and p.prompt = p_prompt and not p.removed_by_team and p.removed_at > now() - c_undo_within
   order by p.removed_at desc limit 1;
  insert into private.page_prompts (user_id, prompt, answer, position)
  values (v_user, p_prompt, v_answer, coalesce(v_position,
          (select coalesce(max(p.position), 0) + 1 from private.page_prompts p where p.user_id = v_user)));
  return public.my_page();
end;
$$;

create function public.remove_page_prompt(p_prompt text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
begin
  update private.page_prompts p set removed_at = now()
   where p.prompt = p_prompt and p.user_id = v_user and p.removed_at is null;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such prompt on your page');
  end if;
  return public.my_page();
end;
$$;

-- ---------------------------------------------------------------------------
-- Before a first hangout, photo or message
-- ---------------------------------------------------------------------------
create function public.meeting_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return jsonb_build_object(
    'terms', case when not private.meeting_terms_accepted(v_user) then private.meeting_terms_version() end,
    'suspended', (select jsonb_build_object('reason', s.reason, 'since', s.created_at)
                    from private.people_suspensions s where s.user_id = v_user and s.lifted_at is null),
    'ask_photo', not exists (select 1 from private.page_photos p where p.user_id = v_user and p.removed_at is null)
             and not exists (select 1 from private.page_settings s where s.user_id = v_user and s.photo_asked_at is not null));
end;
$$;

-- They send the version they were shown. Accepting again keeps the first time.
create function public.accept_meeting_terms(p_version text, p_adult boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_version is distinct from private.meeting_terms_version() then
    perform private.refuse_event('22023', 'version', 'these are not the current terms');
  end if;
  if p_adult is distinct from true then
    perform private.refuse_event('22023', 'adult', 'only for people of 18 or over');
  end if;
  insert into private.meeting_terms_acceptances (user_id, version, adult) values (v_user, p_version, true)
  on conflict do nothing;
end;
$$;

create function public.mark_photo_asked()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  insert into private.page_settings (user_id, photo_asked_at) values (v_user, now())
  on conflict (user_id) do update set photo_asked_at = coalesce(page_settings.photo_asked_at, excluded.photo_asked_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- Blocking (D117) and hiding (7.17). Nobody is told, and doing it twice changes nothing.
-- ---------------------------------------------------------------------------
create function private.require_other_person(p_person uuid)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_person = v_user then
    perform private.refuse_event('22023', 'yourself', 'this is you');
  end if;
  if not private.is_person(p_person) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  return v_user;
end;
$$;

create function public.block_person(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_other_person(p_person_id);
begin
  insert into private.person_blocks (user_id, blocked_user_id) values (v_user, p_person_id) on conflict do nothing;
end;
$$;

create function public.unblock_person(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_other_person(p_person_id);
begin
  delete from private.person_blocks k where k.user_id = v_user and k.blocked_user_id = p_person_id;
end;
$$;

create function public.hide_person(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_other_person(p_person_id);
begin
  insert into public.hidden_people (user_id, hidden_user_id) values (v_user, p_person_id) on conflict do nothing;
end;
$$;

create function public.unhide_person(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_other_person(p_person_id);
begin
  delete from public.hidden_people h where h.user_id = v_user and h.hidden_user_id = p_person_id;
end;
$$;

create function public.my_blocked_people()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return (
    select jsonb_build_object(
      'blocked', coalesce(jsonb_agg(t.item order by t.created_at desc, t.id) filter (where t.kind = 'blocked'), '[]'::jsonb),
      'hidden', coalesce(jsonb_agg(t.item order by t.created_at desc, t.id) filter (where t.kind = 'hidden'), '[]'::jsonb))
      from (
        select p.kind, p.id, p.created_at, jsonb_build_object('id', p.id, 'name', private.first_name(p.id),
                 'initials', private.initials(private.customer_name(p.id)), 'since', p.created_at) as item
          from (select 'blocked' as kind, k.blocked_user_id as id, k.created_at from private.person_blocks k where k.user_id = v_user
                union all
                select 'hidden', h.hidden_user_id, h.created_at from public.hidden_people h where h.user_id = v_user) p
      ) t);
end;
$$;

revoke all on function
  private.shown_photos(uuid, boolean), private.shown_prompts(uuid), private.person_communities(uuid),
  private.page_season(uuid), private.lock_me(), private.require_other_person(uuid)
  from public, anon, authenticated;
revoke all on function
  public.person_page(uuid), public.my_page(), public.set_page_visibility(text), public.add_page_photo(text),
  public.order_page_photos(uuid[]), public.remove_page_photo(uuid), public.set_page_prompt(text, text),
  public.remove_page_prompt(text), public.meeting_access(), public.accept_meeting_terms(text, boolean),
  public.mark_photo_asked(), public.block_person(uuid), public.unblock_person(uuid), public.hide_person(uuid),
  public.unhide_person(uuid), public.my_blocked_people()
  from public, anon, authenticated;
grant execute on function
  public.person_page(uuid), public.my_page(), public.set_page_visibility(text), public.add_page_photo(text),
  public.order_page_photos(uuid[]), public.remove_page_photo(uuid), public.set_page_prompt(text, text),
  public.remove_page_prompt(text), public.meeting_access(), public.accept_meeting_terms(text, boolean),
  public.mark_photo_asked(), public.block_person(uuid), public.unblock_person(uuid), public.hide_person(uuid),
  public.unhide_person(uuid), public.my_blocked_people()
  to authenticated, service_role;
