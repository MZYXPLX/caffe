-- A photo of a page that was reported shows to others again only when the team dismisses the reports:
-- nothing was wrong with it (the owner's decision passed on by the PM, 23 Dec 2026). Before this it came
-- back with any answer, so suspending or banning its owner over the photo showed it to everybody again.
-- The photos of the chat have the same rule, in private.chat_photo_held.
--
-- Replaced: private.photo_held, from 20261225200000_people_tables.sql. Everything that shows a photo of
-- a page asks it: person_page, private.person_tag and the policy on the files.

-- Held while two different people have an open report on it (D117; one person has one open report at
-- most), and for good once the team answered a report on it with anything but a dismissal, also when
-- there was only that one. Any answer that is added later holds it too.
create or replace function private.photo_held(p_photo uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) filter (where r.status = 'open') >= 2
      or count(*) filter (where r.status not in ('open', 'dismissed')) > 0
    from private.people_reports r
   where r.kind = 'photo' and r.thing = p_photo::text
$$;
revoke all on function private.photo_held(uuid) from public, anon, authenticated;
