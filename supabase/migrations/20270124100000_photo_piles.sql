-- The photos of a page are in two piles, coffee and activities, three in each (7.12, 7.22, 7.23, 7.26).
-- docs/contracts/people.md has every answer and refusal.
--
--   add_page_photo        takes a pile; without one, as from the app installed before this, the first with room
--   arrange_page_photos   new: the order inside both piles, and which photo is in which
--   order_page_photos     for the installed app, which knows one list: each pile keeps as many as it had
--   person_page, my_page  each photo has its pile, the coffee pile first
--   my_page               also the approved profile picture, which is none of these photos
--
-- Replaced, otherwise as they were: add_page_photo, order_page_photos, my_page, private.shown_photos (all from
-- 20261225210000_person_page.sql) and private.person_tag (20261225200000_people_tables.sql).
--
-- New errors, the reason in DETAIL:
--   CF072  pile_full   that pile has three photos
--   22023  pile        no such pile

alter table private.page_photos
  add column pile text not null default 'coffee' constraint page_photos_pile_check check (pile in ('coffee', 'activities'));

-- The photos that are there: the first three to coffee, the others to activities. One that was taken off goes where it
-- would come back between them.
update private.page_photos p
   set pile = 'activities'
 where (select count(*) from private.page_photos o
         where o.user_id = p.user_id and o.removed_at is null and (o.position, o.id) < (p.position, p.id)) >= 3;

create function private.pile_has_room(p_person uuid, p_pile text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select count(*) < 3 from private.page_photos p
   where p.user_id = p_person and p.pile = p_pile and p.removed_at is null
$$;

-- [{id, path, pile}], the coffee pile first, each in its order. p_all: also what is held back while the team looks.
create or replace function private.shown_photos(p_person uuid, p_all boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path, 'pile', p.pile)
                            order by p.pile = 'activities', p.position, p.id), '[]'::jsonb)
    from private.page_photos p
   where p.user_id = p_person and p.removed_at is null and (p_all or not private.photo_held(p.id))
$$;

-- A row about a person: their first photo is the first of the page. In plpgsql, which keeps its plan
-- (20270116100000_load_fixes.sql).
create or replace function private.person_tag(p_viewer uuid, p_person uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_person(p_person) then
    return null;
  end if;
  return jsonb_build_object('id', p_person, 'name', private.first_name(p_person),
    'initials', private.initials(private.customer_name(p_person)),
    'photo', case when private.may_open_page(p_viewer, p_person) then (
      select p.path from private.page_photos p
       where p.user_id = p_person and p.removed_at is null
         and (p_viewer = p_person or not private.photo_held(p.id))
       order by p.pile = 'activities', p.position, p.id limit 1) end);
end;
$$;

create or replace function public.my_page()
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
      'picture', private.profile_picture(v_user, v_user),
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
      'limits', jsonb_build_object('photos', 6, 'pile', 3, 'prompts', 3, 'answer', 80))
      from public.users u where u.id = v_user);
end;
$$;

-- With a default, not beside the old one: a call without a pile has to find exactly one function.
drop function public.add_page_photo(text);
create function public.add_page_photo(p_path text, p_pile text default null)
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
  return public.my_page();
end;
$$;

create function public.arrange_page_photos(p_coffee uuid[], p_activities uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.lock_me();
  v_coffee constant uuid[] := coalesce(p_coffee, '{}');
  v_ids constant uuid[] := v_coffee || coalesce(p_activities, '{}');
begin
  if (select array_agg(p.id order by p.id) from private.page_photos p where p.user_id = v_user and p.removed_at is null)
     is distinct from (select array_agg(t.id order by t.id) from unnest(v_ids) t(id)) then
    perform private.refuse_event('55000', 'changed', 'these are not the photos of the page');
  end if;
  if greatest(cardinality(v_coffee), cardinality(v_ids) - cardinality(v_coffee)) > 3 then
    perform private.refuse_event('CF072', 'pile_full', 'a pile has at most three photos');
  end if;
  update private.page_photos p
     set position = t.n, pile = case when t.n <= cardinality(v_coffee) then 'coffee' else 'activities' end
    from unnest(v_ids) with ordinality t(id, n)
   where p.id = t.id;
  return public.my_page();
end;
$$;

-- One list, as the installed app sends it. The answer has it in the same order: the first ones are the coffee pile's, as
-- many as it had.
create or replace function public.order_page_photos(p_photo_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.lock_me();
  v_coffee constant integer := (select count(*) from private.page_photos p
                                 where p.user_id = v_user and p.pile = 'coffee' and p.removed_at is null);
begin
  return public.arrange_page_photos(p_photo_ids[1:v_coffee], p_photo_ids[v_coffee + 1:]);
end;
$$;

revoke all on function private.pile_has_room(uuid, text) from public, anon, authenticated;
revoke all on function public.add_page_photo(text, text), public.arrange_page_photos(uuid[], uuid[])
  from public, anon, authenticated;
grant execute on function public.add_page_photo(text, text), public.arrange_page_photos(uuid[], uuid[])
  to authenticated, service_role;
