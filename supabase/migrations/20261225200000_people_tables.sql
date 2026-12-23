-- M11b, first part (D98, D114, D117): what the person page (7.12 to 7.32), blocking and reporting
-- (7.20, 21.19) stand on: the tables, and the checks everything else asks. The functions the app and
-- the team call are in the next three files. The contract is docs/contracts/people.md.
--
-- No client reads a table here: all of them are in private. What leaves a page is not deleted: it
-- keeps its row with removed_at, so the team can still judge it. Every key to a person
-- cascades or is set to null, so the archive of a deleted account covers these tables (D114).
--
-- For the hangouts job:
--   private.hangout_tie, private.hangouts_been_to   to replace
--   private.may_open_page       the one check for a page and its photos; it asks hangout_tie
--   private.blocked_between     whether either of two people blocked the other
--   private.require_meeting     before a hangout, a request to join, a photo or a message
--   private.check_words, private.check_contact      for a title or a message
--   private.person_tag          a person in a row or in the chat
--
-- Refusals raise. DETAIL holds the word. New, by SQLSTATE:
--   CF070  terms         the terms for meeting people are not accepted yet
--   CF071  suspended     the team suspended this person from hangouts, photos and messages
--   CF072  six_photos, three_prompts   the page is full
--   CF073  words         a word the team does not allow; which one is not said
--   CF074  contact       a phone number or a link
--   CF075  no_file       nothing was uploaded at this path

-- ---------------------------------------------------------------------------
-- The page
-- ---------------------------------------------------------------------------

-- No row: as the defaults here.
create table private.page_settings (
  user_id uuid primary key references public.users (id) on delete cascade,
  -- everyone: whoever meets them in a hangout. hangouts: only people in their own hangouts (7.18).
  -- private: nobody.
  visibility text not null default 'everyone' check (visibility in ('everyone', 'hangouts', 'private')),
  -- When 7.28 was on their screen. It shows once.
  photo_asked_at timestamptz
);

-- Up to six at a time. The path is the file's in the storage bucket person-photos.
create table private.page_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  path text not null unique check (char_length(path) <= 100),
  -- Its order on the page. There can be gaps.
  position integer not null,
  created_at timestamptz not null default now(),
  -- Taken off by the person, or by the team with a reason. The file stays, and nobody can read it.
  removed_at timestamptz,
  removed_by_team boolean not null default false,
  removed_by uuid references public.users (id) on delete set null,
  removed_reason text check (char_length(removed_reason) between 1 and 300),
  constraint page_photos_removed_by_team
    check (removed_by_team = (removed_reason is not null) and (removed_at is not null or not removed_by_team))
);
create index page_photos_user_idx on private.page_photos (user_id, position) where removed_at is null;

-- The list on 7.24. The team can change it: active false takes one off the list, and answers that
-- are already on a page stay.
create table private.page_prompt_choices (
  key text primary key check (key ~ '^[a-z_]{1,30}$'),
  prompt text not null check (char_length(prompt) between 1 and 60),
  position integer not null,
  active boolean not null default true
);
insert into private.page_prompt_choices (key, prompt, position) values
  ('usual_order', 'My usual order', 1),
  ('talk_about', 'Talk to me about', 2),
  ('sunday', 'On a Sunday you will find me', 3),
  ('going_back', 'The café I keep going back to', 4),
  ('reading', 'I am reading', 5),
  ('ask_about', 'Ask me about', 6),
  ('come_along', 'I will happily come along to', 7);

create table private.page_prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  prompt text not null references private.page_prompt_choices (key),
  answer text not null check (char_length(answer) between 1 and 80),
  position integer not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by_team boolean not null default false,
  removed_by uuid references public.users (id) on delete set null,
  removed_reason text check (char_length(removed_reason) between 1 and 300),
  constraint page_prompts_removed_by_team
    check (removed_by_team = (removed_reason is not null) and (removed_at is not null or not removed_by_team))
);
create unique index page_prompts_one_answer on private.page_prompts (user_id, prompt) where removed_at is null;

-- ---------------------------------------------------------------------------
-- Terms for meeting people, as private.review_terms: the version that started last is the current
-- one, and a new row asks everybody again. Accepting also says "I am 18 or over" (D117).
-- ---------------------------------------------------------------------------
create table private.meeting_terms (
  version text primary key check (btrim(version) <> ''),
  starts_at timestamptz not null default now()
);
insert into private.meeting_terms (version) values ('2026-12-23');

create table private.meeting_terms_acceptances (
  user_id uuid not null references public.users (id) on delete cascade,
  version text not null,
  adult boolean not null check (adult),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

-- Suspended by the team from hangouts, photos and messages, until it is lifted.
create table private.people_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  -- The person reads it as written.
  reason text not null check (char_length(reason) between 1 and 300),
  created_at timestamptz not null default now(),
  suspended_by uuid references public.users (id) on delete set null,
  lifted_at timestamptz,
  lifted_by uuid references public.users (id) on delete set null
);
create unique index people_suspensions_one_now on private.people_suspensions (user_id) where lifted_at is null;

-- ---------------------------------------------------------------------------
-- Blocks. Apart from public.hidden_people, which is for the person's own eyes: a block works both
-- ways.
-- ---------------------------------------------------------------------------
create table private.person_blocks (
  user_id uuid not null references public.users (id) on delete cascade,
  blocked_user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_user_id),
  constraint person_blocks_not_self check (user_id <> blocked_user_id)
);
create index person_blocks_blocked_idx on private.person_blocks (blocked_user_id);

-- ---------------------------------------------------------------------------
-- Words that prompts, hangout titles and messages cannot have. The team adds them in the SQL editor
-- (supabase/README.md); this repo is public, so there is only a stand-in here.
-- ---------------------------------------------------------------------------

-- "Hello,  WORLD!" as "hello world".
create function private.plain_words(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(lower(coalesce(p_text, '')), '[^[:alnum:]]+', ' ', 'g'))
$$;

create table private.blocked_words (
  -- A word, or a few that belong together. Capitals do not matter.
  word text primary key check (private.plain_words(word) <> ''),
  added_at timestamptz not null default now()
);
insert into private.blocked_words (word) values ('blockedwordexample');

-- ---------------------------------------------------------------------------
-- Reports about people. As public.review_reports, with the thing as it was when it was reported.
-- ---------------------------------------------------------------------------
create function private.people_report_reasons()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['Not their own photo', 'It is not a real plan to meet', 'Rude or hateful',
    'Asks for money or sells something', 'Makes me feel unsafe', 'Something else']
$$;

create table private.people_reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('person', 'photo', 'hangout', 'message')),
  -- The id of the person, photo, hangout or message.
  thing text not null check (char_length(thing) between 1 and 60),
  -- Whom it is about. Null once they left: the report stays, with the snapshot.
  person_id uuid references public.users (id) on delete set null,
  -- Who sent it. No function gives it to anybody but the reporter.
  reporter_id uuid references public.users (id) on delete set null,
  reason text not null check (reason = any (private.people_report_reasons())),
  note text not null default '' check (char_length(note) <= 300),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default now(),
  -- A report about a person is answered within 24 hours (D117).
  answer_by timestamptz not null default now() + interval '24 hours',
  status text not null default 'open' check (status in ('open', 'dismissed', 'photo_removed',
    'prompt_cleared', 'suspended', 'hangout_removed', 'message_removed')),
  answered_at timestamptz,
  answered_by uuid references public.users (id) on delete set null,
  constraint people_reports_answered check ((status = 'open') = (answered_at is null))
);
create unique index people_reports_one_open on private.people_reports (reporter_id, kind, thing) where status = 'open';
create index people_reports_open_thing_idx on private.people_reports (kind, thing) where status = 'open';
create index people_reports_person_idx on private.people_reports (person_id);

do $$
declare
  t text;
begin
  foreach t in array array['page_settings', 'page_photos', 'page_prompt_choices', 'page_prompts', 'meeting_terms',
    'meeting_terms_acceptances', 'people_suspensions', 'person_blocks', 'blocked_words', 'people_reports'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Checks. No client can call them.
-- ---------------------------------------------------------------------------

-- Somebody who has an account now. The empty accounts that hold the visits of people who left are not.
create function private.is_person(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.users u where u.id = p_user)
     and not exists (select 1 from auth.users a where a.id = p_user and a.raw_app_meta_data ? 'stands_in')
$$;

create function private.blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.person_blocks k
                  where (k.user_id = a and k.blocked_user_id = b) or (k.user_id = b and k.blocked_user_id = a))
$$;

-- Either blocked the other, or hid the other for themselves (7.12, 7.17).
create function private.kept_apart(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.blocked_between(a, b)
      or exists (select 1 from public.hidden_people h
                  where (h.user_id = a and h.hidden_user_id = b) or (h.user_id = b and h.hidden_user_id = a))
$$;

-- What two people have to do with each other through hangouts. The hangouts job replaces it:
--   together  both going to the same one, the person asked to join the viewer's, or the person
--             started one the viewer asked to join
--   seen      the viewer can tap the person in some other way
--   null      neither, as now for everybody
-- Blocks are not looked at here.
create function private.hangout_tie(p_viewer uuid, p_person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select null::text
$$;

-- How many hangouts the person was going to when they started. The hangouts job replaces it.
create function private.hangouts_been_to(p_person uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 0
$$;

-- Whether the viewer may open this person's page, and with it their photos. The one place that says
-- so. Your own page always opens.
create function private.may_open_page(p_viewer uuid, p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_person(p_viewer) and private.is_person(p_person) and (
    p_viewer = p_person
    or (not private.kept_apart(p_viewer, p_person)
        and case coalesce((select s.visibility from private.page_settings s where s.user_id = p_person), 'everyone')
              when 'everyone' then private.hangout_tie(p_viewer, p_person) is not null
              when 'hangouts' then coalesce(private.hangout_tie(p_viewer, p_person) = 'together', false)
              else false
            end))
$$;

-- Two different people reported the photo, and the team has not looked yet (D117). One person has one
-- open report at most, so each report is another person's.
create function private.photo_held(p_photo uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 2 from private.people_reports r
   where r.kind = 'photo' and r.thing = p_photo::text and r.status = 'open'
$$;

create function private.meeting_terms_version()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select t.version from private.meeting_terms t
   where t.starts_at <= now()
   order by t.starts_at desc, t.version desc
   limit 1
$$;

create function private.meeting_terms_accepted(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.meeting_terms_acceptances a
                  where a.user_id = p_user and a.version = private.meeting_terms_version())
$$;

create function private.is_suspended(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.people_suspensions s where s.user_id = p_user and s.lifted_at is null)
$$;

create function private.require_not_suspended(p_user uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if private.is_suspended(p_user) then
    perform private.refuse_event('CF071', 'suspended', 'suspended from hangouts, photos and messages');
  end if;
end;
$$;

-- Before a hangout, a request to join, a photo or a message.
create function private.require_meeting(p_user uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  perform private.require_not_suspended(p_user);
  if not private.meeting_terms_accepted(p_user) then
    perform private.refuse_event('CF070', 'terms', 'the terms for meeting people come first');
  end if;
end;
$$;

-- Whole words only: a blocked "cat" lets "category" through.
create function private.check_words(p_text text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (select 1 from private.blocked_words w
              where position(' ' || private.plain_words(w.word) || ' ' in ' ' || private.plain_words(p_text) || ' ') > 0) then
    perform private.refuse_event('CF073', 'words', 'this text has a word that is not allowed');
  end if;
end;
$$;

-- A phone number, also in Urdu digits and with spaces or dashes in it, or a link.
create function private.check_contact(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_text text := translate(lower(coalesce(p_text, '')), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
begin
  if v_text ~ '([0-9][^0-9[:alpha:]]{0,3}){9,}'
     or v_text ~ '(https?://|www\.|[a-z0-9-]\.(com|pk|net|org|me|link|io|co|app|gg|ly)([^[:alnum:]]|$))' then
    perform private.refuse_event('CF074', 'contact', 'no phone numbers and no links');
  end if;
end;
$$;

create function private.first_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when u.display_name is null then private.customer_name(u.id)
              else split_part(btrim(u.display_name), ' ', 1) end
    from public.users u where u.id = p_user
$$;

-- A person in a row or in the chat: {id, name, initials, photo}, with the first name, and the path of
-- the main photo when the viewer may open the page. Null for somebody who left.
create function private.person_tag(p_viewer uuid, p_person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', p_person, 'name', private.first_name(p_person),
           'initials', private.initials(private.customer_name(p_person)),
           'photo', case when private.may_open_page(p_viewer, p_person) then (
             select p.path from private.page_photos p
              where p.user_id = p_person and p.removed_at is null
                and (p_viewer = p_person or not private.photo_held(p.id))
              order by p.position limit 1) end)
   where private.is_person(p_person)
$$;

revoke all on function
  private.plain_words(text), private.people_report_reasons(), private.is_person(uuid),
  private.blocked_between(uuid, uuid), private.kept_apart(uuid, uuid), private.hangout_tie(uuid, uuid), private.hangouts_been_to(uuid),
  private.may_open_page(uuid, uuid), private.photo_held(uuid), private.meeting_terms_version(),
  private.meeting_terms_accepted(uuid), private.is_suspended(uuid), private.require_not_suspended(uuid),
  private.require_meeting(uuid), private.check_words(text), private.check_contact(text),
  private.first_name(uuid), private.person_tag(uuid, uuid)
  from public, anon, authenticated;
