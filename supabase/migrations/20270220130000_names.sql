-- The name a person types for themselves, or for a community they ask for (docs/contracts/people.md, sign-in.md and
-- communities.md): no phone number and no link, no word from the list, and nothing that reads as the Commotion team. For a
-- community that is only the name Commotion: the team reads every request, and "Support circle" is a real kind of community.
--
--   private.clean_name     a name on one line, without the signs that turn writing round or cannot be seen
--   private.plain_letters  how a name reads: small Latin letters for the look-alikes of other alphabets and for digits
--   private.name_refusal   'contact' (CF074), 'words' (CF073), or null for a name that is fine
--   private.check_name     refuses with it. Which word it was is never said.
--
-- Replaced, with only these changes:
--   private.check_own_name           (from 20270112100000_words_everywhere.sql) a name is cleaned, then checked
--   public.finish_sign_up            (from the same) a name of Google or Apple that would be refused is left out, and the app
--                                    asks for one, as it does when there is none
--   public.submit_community_request  (from the same) the name of the community
--
-- A name that is there already stays: only a new one is looked at. What the team types is not looked at either (staff,
-- organisers, cafés, communities they make).

-- ZWNJ and ZWJ stay in the text: Urdu is written with them.
create function private.clean_name(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when translate(t.name, U&'\200C\200D ', '') <> '' then t.name end
    from (select private.one_line(regexp_replace(regexp_replace(coalesce(p_text, ''), '[\u0001-\u001f\u0080-\u00a0\u2028\u2029]', ' ', 'g'),
                   '[\u007f\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]', '', 'g'))) t(name)
$$;

create function private.plain_letters(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- NFKD opens letters with a mark into two, and takes wide, small, round and bold letters back to plain ones.
  select btrim(regexp_replace(translate(
           regexp_replace(normalize(lower(translate(normalize(coalesce(p_text, ''), nfkd), 'ΑΒΕΗΙΜΝΟΡΤΥϹ', 'ABEHIMNOPTYC')), nfkd), '[\u0300-\u036f\u0640\u064b-\u065f\u0670\u200b-\u200f]', '', 'g'),
           '0134578@$|!¡'  || 'авекмнорстуіѕһԁոսօјхпг' || 'αεικμνορτυηϲ' || 'ᴀᴄᴅᴇɪᴍɴᴏᴘʀꜱᴛᴜ' || 'ıɩøłđðɔσ' || 'يك',
           'oieastbasiii'  || 'abekmhopctyishdnuojxnr' || 'aeikuvoptunc' || 'acdeimnoprstu' || 'iioldoco' || 'یک'),
         '[^a-z\u0430-\u04ff\u0561-\u0587\u0620-\u064a\u0671-\u06d5]+', ' ', 'g'))
$$;

-- p_person: the name of a person, who is not called admin or support either.
create function private.name_refusal(p_name text, p_person boolean default true)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  -- Spaces between the letters, letters twice, and the pairs that look like one letter.
  c_team constant text := '(^| )((the|team|official|our|my) ?)*'
    || '([ck]+ ?)+(o+ ?)+((m|rn|nn)+ ?)+(o+ ?)+(t+ ?)+([il]+ ?)+(o+ ?)+n';
  c_office constant text := '^((the|team|official|our|app|your|customer) ?)*'
    || '((a ?)+(d ?)+((m|rn) ?)+([il] ?)+n+( ?[il] ?s ?t ?r ?a ?t ?([o0] ?r|[il] ?o ?n))?( ?s)?|(s ?)+([uv] ?)+(p ?)+(o ?)+(r ?)+t+)( |$)';
  -- The same two in Urdu letters.
  c_team_urdu constant text := '(^| )ک ?و? ?م+ ?و? ?ش ?ن';
  c_office_urdu constant text := '^(ا ?ی ?ڈ ?م ?ن|س ?پ ?و ?ر ?ٹ)( |$)';
  v_name constant text := normalize(coalesce(p_name, ''), nfkc);
  v_plain text;
begin
  begin
    perform private.check_contact(v_name);
  exception when sqlstate 'CF074' then
    return 'contact';
  end;
  if private.has_blocked_word(p_name) then
    return 'words';
  end if;
  -- A digit stands for a letter, or comes after the word.
  foreach v_plain in array array[private.plain_letters(v_name), private.plain_letters(translate(v_name, '0123456789', '          '))] loop
    if v_plain ~ c_team or v_plain ~ c_team_urdu or (p_person and (v_plain ~ c_office or v_plain ~ c_office_urdu)) then
      return 'words';
    end if;
  end loop;
  return null;
end;
$$;

create function private.check_name(p_name text, p_person boolean default true)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_why constant text := private.name_refusal(p_name, p_person);
begin
  if v_why = 'contact' then
    perform private.refuse_event('CF074', 'contact', 'no phone numbers and no links');
  elsif v_why = 'words' then
    perform private.refuse_event('CF073', 'words', 'this text has a word that is not allowed');
  end if;
end;
$$;
revoke all on function private.clean_name(text), private.plain_letters(text), private.name_refusal(text, boolean), private.check_name(text, boolean)
  from public, anon, authenticated;

create or replace function private.check_own_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id = (select auth.uid()) then
    new.display_name := private.clean_name(new.display_name);
    perform private.check_name(new.display_name);
  end if;
  return new;
end;
$$;

create or replace function public.finish_sign_up(p_version text, p_adult boolean, p_name text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_version is distinct from private.app_terms_version() then
    perform private.refuse_event('22023', 'version', 'these are not the current terms');
  end if;
  if p_adult is distinct from true then
    perform private.refuse_event('22023', 'adult', 'only for people of 18 or over');
  end if;
  if not exists (select 1 from public.users u where u.id = v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  insert into private.app_terms_acceptances (user_id, version, adult) values (v_user, p_version, true)
  on conflict do nothing;

  update public.users u
     set display_name = n.name
    from (
      select c.name
        from (values (1, p_name),
                     (2, (select a.raw_user_meta_data ->> 'full_name' from auth.users a where a.id = v_user)),
                     (3, (select a.raw_user_meta_data ->> 'name' from auth.users a where a.id = v_user))) t(n, name)
             -- As it would be saved, because the cut at 60 can end inside a word.
             cross join lateral (select btrim(left(private.clean_name(t.name), 60)) as name) c
       where c.name <> '' and t.name !~ '@'
         -- Nobody is kept from signing in by a name: a refused one is left out, and the app asks for one.
         and private.name_refusal(c.name) is null
       order by t.n
       limit 1) n
   where u.id = v_user and u.display_name is null and n.name is not null;

  return public.my_sign_up();
end;
$$;

create or replace function public.submit_community_request(
  p_name text, p_kind text, p_about text, p_link text, p_people text, p_often text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_name text := coalesce(private.clean_name(p_name), '');
  v_about text := btrim(replace(coalesce(p_about, ''), E'\r\n', E'\n'), E' \t\n');
  v_link text := private.group_link(p_link);
  v_people text := private.one_line(p_people);
  v_often text := private.one_line(p_often);
begin
  -- Two taps at once are taken one after the other.
  perform 1 from public.users u where u.id = v_user for update;
  if not found then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  if exists (select 1 from private.community_requests q where q.user_id = v_user and q.broke_rules) then
    perform private.refuse_event('CF064', 'not_allowed', 'an earlier request broke the rules');
  end if;
  if exists (select 1 from public.community_roles r where r.user_id = v_user) then
    perform private.refuse_event('CF063', 'already_organiser', 'a second community is asked for through the team');
  end if;
  if exists (select 1 from private.community_requests q where q.user_id = v_user and q.status = 'waiting') then
    perform private.refuse_event('CF062', 'already_waiting', 'one request at a time');
  end if;

  if char_length(v_name) not between 1 and 60 then
    perform private.refuse_event('22023', 'name', 'a name has 1 to 60 characters');
  end if;
  if p_kind is null or p_kind not in ('Books', 'Running', 'Games', 'Writing', 'Poetry') then
    perform private.refuse_event('22023', 'kind', 'no such kind');
  end if;
  if char_length(v_about) not between 1 and 400 then
    perform private.refuse_event('22023', 'about', 'about has 1 to 400 characters');
  end if;
  if char_length(v_people) not between 1 and 40 then
    perform private.refuse_event('22023', 'people', 'people has 1 to 40 characters');
  end if;
  if char_length(v_often) not between 1 and 40 then
    perform private.refuse_event('22023', 'often', 'often has 1 to 40 characters');
  end if;
  perform private.check_name(v_name, false);
  perform private.check_words(v_about);
  perform private.check_words(v_people);
  perform private.check_words(v_often);
  if private.community_name_taken(v_name) then
    perform private.refuse_event('CF060', 'name_taken', 'a community already has this name');
  end if;
  if v_link is null then
    perform private.refuse_event('CF061', 'bad_link', 'not an Instagram or WhatsApp group link');
  end if;

  insert into private.community_requests (user_id, name, kind, about, link, people, often)
  values (v_user, v_name, p_kind, v_about, v_link, v_people, v_often);
  return public.my_community_request();
end;
$$;
