-- A row about a person (friends, requests, chats, hangouts, friends at a café) shows their approved profile picture, else
-- the initials. It was the first photo of their page, which may be a coffee now. docs/contracts/people.md, "The picture".
--
-- The picture's file is for whoever may open the page: nobody who once had its path keeps it when the page goes private, or
-- when a friend is removed. And for the hosts of an event at which the person has a place, a payment or was there: they
-- have it in their lists and at the door (docs/contracts/paid-events.md).
--
-- Replaced: private.profile_picture, private.may_read_verification_file (20261229100000_verification_tables.sql),
-- private.person_tag (20261225200000_people_tables.sql) and private.hangout_person (20270102110000_hangout_reads.sql).
-- What is asked for every row is in plpgsql, which keeps its plan (20270116100000_load_fixes.sql).

create function private.may_see_picture(p_viewer uuid, p_person uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.may_open_page(p_viewer, p_person)
    or (private.is_person(p_viewer) and private.is_person(p_person) and not private.kept_apart(p_viewer, p_person)
        and exists (
          select 1 from public.community_roles r
            join public.events e on e.community_id = r.community_id
           where r.user_id = p_viewer
             and (exists (select 1 from public.event_rsvps x where x.event_id = e.id and x.user_id = p_person and x.status <> 'cancelled')
                  or exists (select 1 from public.event_attendance a where a.event_id = e.id and a.user_id = p_person)
                  or exists (select 1 from private.payments m where m.event_id = e.id and m.user_id = p_person))));
end;
$$;

create or replace function private.profile_picture(p_viewer uuid, p_person uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return (select t.picture_path
            from private.verification_tries t
           where t.user_id = p_person and t.state = 'approved' and t.checker <> 'sample'
             and private.may_see_picture(p_viewer, p_person));
end;
$$;

-- photo is for the app installed before 3b, which looks for it among the photos of the page: null, so it shows the initials.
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
    'photo', null,
    'picture', case when private.may_open_page(p_viewer, p_person) then (
      select t.picture_path from private.verification_tries t
       where t.user_id = p_person and t.state = 'approved' and t.checker <> 'sample') end);
end;
$$;

create or replace function private.hangout_person(p_viewer uuid, p_person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.person_tag(p_viewer, p_person) || jsonb_build_object(
           'since', private.season_month(u.created_at),
           'communities', (
             select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind) order by c.name, c.id), '[]'::jsonb)
               from private.person_communities(p_person) c where u.show_name))
    from public.users u where u.id = p_person
$$;

-- The file. A text that is not there exactly once stops the migration.
do $$
declare
  c_mark constant text := 'not private.kept_apart(v_viewer, t.user_id)';
  v_body constant text := pg_get_functiondef('private.may_read_verification_file'::regproc);
begin
  if array_length(string_to_array(v_body, c_mark), 1) <> 2 then
    raise exception 'private.may_read_verification_file does not have "%" exactly once', c_mark;
  end if;
  execute replace(v_body, c_mark, 'private.may_see_picture(v_viewer, t.user_id)');
end $$;

revoke all on function private.may_see_picture(uuid, uuid) from public, anon, authenticated;
