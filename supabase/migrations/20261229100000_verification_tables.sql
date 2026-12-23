-- Verifying people (the owner's direction of 23 Dec 2026, section 4), first part: the tables, what
-- "verified" means, and the two private buckets. The contract is docs/contracts/verification.md.
--
--   20261229110000  for the app: start_verification, send_verification, my_verification
--   20261229120000  for the reviewers: the queue, a video, a decision, the numbers
--   20261229130000  files that have to go: the list, and the job every 10 minutes
--   20261229140000  verified and unverified people on a test database
--
-- For other jobs, and the only way to ask:
--   private.is_verified, private.is_verified_woman, private.require_verified, private.profile_picture
--
-- No client reads a table here: all of them are in private. Every key to a person cascades or is set
-- to null, so the archive of a deleted account covers these tables (D114).
--
-- Refusals raise. DETAIL holds the word. New, by SQLSTATE:
--   CF160  waiting               a request is waiting for its answer
--   CF161  limit                 too many tries
--   CF162  expired               the turns ran out, were used, or a newer try took their place
--   CF163  no_video, no_picture  this file was not uploaded
--   CF164  verify                not verified

-- Requests out of the database, for deleting files. A bare Postgres does not have it and still migrates.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions e where e.name = 'pg_net') then
    execute 'create extension if not exists pg_net with schema extensions';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Who looks at the requests. Not the same as public.admins. The team adds them by hand
-- (supabase/README.md). The scope is about what the person says of themselves.
create table private.verification_reviewers (
  user_id uuid primary key references public.users (id) on delete cascade,
  scope text not null default 'all' check (scope in ('all', 'women', 'others')),
  added_at timestamptz not null default now()
);

-- Why a request is declined. The person reads the text. active false takes one off the list.
create table private.verification_reasons (
  key text primary key check (key ~ '^[a-z_]{1,30}$'),
  text text not null check (char_length(text) between 1 and 100),
  position integer not null,
  active boolean not null default true
);
insert into private.verification_reasons (key, text, position) values
  ('face_not_clear', 'Your face is hard to see in the video', 1),
  ('turns', 'The turns do not match what was asked', 2),
  ('picture_not_clear', 'Your face is hard to see in the picture', 3),
  ('not_the_same', 'The picture and the video do not look like the same person', 4),
  ('video_broken', 'The video did not arrive or did not play', 5),
  ('other', 'Something else', 6);

-- One row for each time the turns were given out.
--   open      the turns are given, nothing is sent yet
--   waiting   sent, for a reviewer to answer
--   approved  the person is verified by this one, and its picture is in use
--   replaced  was approved, until a newer one was
--   declined  with a reason
--   expired   never sent: the time ran out, or the person started again
create table private.verification_tries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  turns text[] not null
    check (turns = array['straight', 'left', 'right'] or turns = array['straight', 'right', 'left']),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  state text not null default 'open'
    check (state in ('open', 'waiting', 'approved', 'replaced', 'declined', 'expired')),
  -- The one file each may be. The type is kept with the file, not in its name.
  video_path text generated always as (user_id::text || '/' || id::text || '/video') stored,
  picture_path text generated always as (user_id::text || '/' || id::text || '/picture') stored,
  -- What the person says, and how long the app says the recording is.
  says_woman boolean,
  seconds numeric(4, 1) check (seconds between 2 and 20),
  sent_at timestamptz,
  -- Who judged it: team, or the name of a provider. sample is for a test database only.
  checker text not null default 'team' check (checker ~ '^[a-z_]{1,30}$'),
  decided_at timestamptz,
  decided_by uuid references public.users (id) on delete set null,
  -- What the reviewer says.
  woman boolean,
  reason text references private.verification_reasons (key),
  note text not null default '' check (char_length(note) <= 300),
  constraint verification_tries_sent
    check ((state in ('open', 'expired')) = (sent_at is null) and (sent_at is null) = (says_woman is null)),
  constraint verification_tries_decided
    check ((state in ('approved', 'replaced', 'declined')) = (decided_at is not null)),
  constraint verification_tries_woman check ((state in ('approved', 'replaced')) = (woman is not null)),
  constraint verification_tries_reason check ((state = 'declined') = (reason is not null))
);
create unique index verification_tries_one_open on private.verification_tries (user_id) where state = 'open';
create unique index verification_tries_one_waiting on private.verification_tries (user_id) where state = 'waiting';
create unique index verification_tries_one_approved on private.verification_tries (user_id) where state = 'approved';
create index verification_tries_user_idx on private.verification_tries (user_id, started_at desc);
create index verification_tries_waiting_idx on private.verification_tries (sent_at) where state = 'waiting';

-- Who looked at a video, and when. A row comes before the link: without one there is no link.
create table private.verification_views (
  id bigint generated always as identity primary key,
  try_id uuid not null references private.verification_tries (id) on delete cascade,
  viewer_id uuid references public.users (id) on delete set null,
  viewed_at timestamptz not null default now()
);
create index verification_views_try_idx on private.verification_views (try_id, viewed_at);

-- Files that have to go. A row is written in the transaction that makes a file useless, and leaves only
-- when storage no longer has the file. No key to a person: it has to outlive the account. tries counts
-- how often storage was asked; last_error says why the file is still there.
create table private.verification_deletions (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket in ('verification-videos', 'verification-pictures')),
  path text not null,
  queued_at timestamptz not null default now(),
  tries integer not null default 0,
  last_try_at timestamptz,
  last_error text,
  unique (bucket, path)
);

-- How many a day, in Lahore. Nothing about who.
create table private.verification_counts (
  day date not null,
  step text not null check (step in ('seen', 'started', 'finished', 'not_now')),
  n integer not null default 0,
  primary key (day, step)
);

do $$
declare
  t text;
begin
  foreach t in array array['verification_reviewers', 'verification_reasons', 'verification_tries',
    'verification_views', 'verification_deletions', 'verification_counts'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- What verified means
-- ---------------------------------------------------------------------------

-- Somebody who has an account now, and whom sign-in did not ban.
create function private.may_have_verification(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_person(p_user)
     and not exists (select 1 from auth.users a where a.id = p_user and a.banned_until > now())
$$;

-- A request of theirs was approved. A new picture that waits, or was declined, changes nothing.
create function private.is_verified(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.may_have_verification(p_user)
     and exists (select 1 from private.verification_tries t
                  where t.user_id = p_user and t.state = 'approved'
                    and (t.checker <> 'sample' or exists (select 1 from private.test_database)))
$$;

-- And the reviewer said they are a woman.
create function private.is_verified_woman(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_verified(p_user)
     and exists (select 1 from private.verification_tries t
                  where t.user_id = p_user and t.state = 'approved' and t.woman)
$$;

create function private.require_verified(p_user uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_verified(p_user) then
    perform private.refuse_event('CF164', 'verify', 'only for people who are verified');
  end if;
end;
$$;

-- The path of the approved picture. Only for somebody who may see this person: the path opens the file.
create function private.profile_picture(p_viewer uuid, p_person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select t.picture_path
    from private.verification_tries t
   where t.user_id = p_person and t.state = 'approved' and t.checker <> 'sample'
     and private.is_person(p_viewer) and private.is_person(p_person)
     and (p_viewer = p_person or not private.kept_apart(p_viewer, p_person))
$$;

-- Whether this person looks at requests of somebody who says this about themselves.
create function private.may_review(p_user uuid, p_says_woman boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_person(p_user)
     and exists (select 1 from private.verification_reviewers r
                  where r.user_id = p_user and (r.scope = 'all' or (r.scope = 'women') = p_says_woman))
$$;

-- ---------------------------------------------------------------------------
-- Files
-- ---------------------------------------------------------------------------

-- The try in <person>/<try>/video or <person>/<try>/picture; null for any other path.
create function private.verification_try_of(p_path text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(video|picture)$'
              then split_part(p_path, '/', 2)::uuid end
$$;

create function private.verification_file_there(p_bucket text, p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if to_regclass('storage.objects') is null then
    return false;
  end if;
  return exists (select 1 from storage.objects o where o.bucket_id = p_bucket and o.name = p_path);
end;
$$;

-- Asks the storage service to delete one file, the way private.erase_files does it for erased accounts:
-- over HTTP (pg_net), with project_url and service_role_key from the vault (supabase/README.md). The
-- request leaves when the transaction commits. Nobody hears the answer, so private.verification_cleanup
-- looks later. Null when it was asked, or why not: a decision or a deletion never fails because of this.
create function private.ask_to_delete_verification_file(p_bucket text, p_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select rtrim(s.decrypted_secret, '/') into v_url from vault.decrypted_secrets s where s.name = 'project_url';
  select s.decrypted_secret into v_key from vault.decrypted_secrets s where s.name = 'service_role_key';
  if v_url is null or v_key is null then
    return 'the vault needs project_url and service_role_key';
  end if;
  perform net.http_delete(
    url := v_url || '/storage/v1/object/' || p_bucket || '/' || p_path,
    headers := jsonb_build_object('apikey', v_key, 'Authorization', 'Bearer ' || v_key),
    timeout_milliseconds := 20000);
  return null;
exception when others then
  return 'the database could not ask storage: ' || sqlstate;
end;
$$;

-- Puts a file on the list, and asks for it at once.
create function private.queue_verification_file(p_bucket text, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_error text;
begin
  if not private.verification_file_there(p_bucket, p_path) then
    return;
  end if;
  insert into private.verification_deletions (bucket, path) values (p_bucket, p_path)
  on conflict (bucket, path) do nothing
  returning id into v_id;
  if v_id is null then
    return;
  end if;
  v_error := private.ask_to_delete_verification_file(p_bucket, p_path);
  update private.verification_deletions d
     set tries = (v_error is null)::integer, last_try_at = now(), last_error = v_error
   where d.id = v_id;
end;
$$;

-- The video goes with every decision, the picture with every one but an approval. When an account is
-- deleted the video goes at once, and so does a picture nobody approved. The approved picture stays,
-- readable by nobody, so that the account can be put back; it goes when the account is erased.
create function private.verification_try_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.queue_verification_file('verification-videos', old.video_path);
    if old.state <> 'approved' then
      perform private.queue_verification_file('verification-pictures', old.picture_path);
    end if;
    return old;
  end if;
  if new.state in ('approved', 'declined', 'replaced', 'expired') then
    perform private.queue_verification_file('verification-videos', new.video_path);
  end if;
  if new.state in ('declined', 'replaced', 'expired') then
    perform private.queue_verification_file('verification-pictures', new.picture_path);
  end if;
  return new;
end;
$$;
create trigger verification_try_files
  after update of state or delete on private.verification_tries
  for each row execute function private.verification_try_files();

-- A person who is verified without anybody having looked can exist on a test database only.
create function private.verification_sample_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.checker = 'sample' and not exists (select 1 from private.test_database) then
    raise exception 'this database is not marked as a test database' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger verification_sample_guard
  before insert or update on private.verification_tries
  for each row execute function private.verification_sample_guard();

-- The policies. The storage service says what it is doing in storage.operation.

-- Your own open try, one file in each bucket, at the path you were given. A name can be taken once and
-- nothing lets a client change a file, so once is once. A signed upload link would outlive the try.
create function private.may_add_verification_file(p_bucket text, p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null
     or coalesce(current_setting('storage.operation', true), '') like any (array['%sign%', '%copy%', '%move%'])
     or not private.may_have_verification(v_user) or private.is_suspended(v_user) then
    return false;
  end if;
  return exists (
    select 1 from private.verification_tries t
     where t.user_id = v_user and t.state = 'open' and t.expires_at > now()
       and p_path = case p_bucket when 'verification-videos' then t.video_path
                                  when 'verification-pictures' then t.picture_path end);
end;
$$;

-- Only what is on the list, and only for a reviewer or an admin.
create function private.may_delete_verification_file(p_bucket text, p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (public.is_admin()
          or exists (select 1 from private.verification_reviewers r where r.user_id = (select auth.uid())))
     and exists (select 1 from private.verification_deletions d where d.bucket = p_bucket and d.path = p_path)
$$;

create function private.may_read_verification_file(p_bucket text, p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_doing text := coalesce(current_setting('storage.operation', true), '');
  t private.verification_tries;
begin
  if v_viewer is null or v_doing like '%list%' or not private.is_person(v_viewer) then
    return false;
  end if;
  -- The storage service has to find a file before it deletes it.
  if v_doing like '%delete%' then
    return private.may_delete_verification_file(p_bucket, p_path);
  end if;

  select x.* into t from private.verification_tries x
   where x.id = private.verification_try_of(p_path)
     and p_path = case p_bucket when 'verification-videos' then x.video_path
                                when 'verification-pictures' then x.picture_path end;
  if not found or not private.is_person(t.user_id) then
    return false;
  end if;

  -- A video: a reviewer who has just opened it, which is written down.
  if p_bucket = 'verification-videos' then
    return t.state = 'waiting' and private.may_review(v_viewer, t.says_woman)
       and exists (select 1 from private.verification_views w
                    where w.try_id = t.id and w.viewer_id = v_viewer and w.viewed_at > now() - interval '2 minutes');
  end if;

  if v_viewer = t.user_id then
    return t.state in ('open', 'waiting', 'approved');
  end if;
  return (t.state = 'approved' and not private.kept_apart(v_viewer, t.user_id))
      or (t.state in ('waiting', 'approved') and private.may_review(v_viewer, t.says_woman));
end;
$$;

revoke all on function
  private.may_have_verification(uuid), private.is_verified(uuid), private.is_verified_woman(uuid),
  private.require_verified(uuid), private.profile_picture(uuid, uuid), private.may_review(uuid, boolean),
  private.verification_try_of(text), private.verification_file_there(text, text), private.ask_to_delete_verification_file(text, text), private.queue_verification_file(text, text),
  private.verification_try_files(), private.verification_sample_guard(),
  private.may_add_verification_file(text, text), private.may_delete_verification_file(text, text),
  private.may_read_verification_file(text, text)
  from public, anon, authenticated;
-- As for person-photos: the policies call these as the person who asks, and the closed schema keeps
-- them from being called in any other way.
grant execute on function
  private.may_add_verification_file(text, text), private.may_delete_verification_file(text, text),
  private.may_read_verification_file(text, text)
  to authenticated;

-- Two buckets, because each has its own size and types. A database without storage still migrates.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'no storage here: the verification buckets and their policies are left out';
    return;
  end if;
  execute $sql$
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values
      ('verification-videos', 'verification-videos', false, 20 * 1024 * 1024, array['video/mp4', 'video/quicktime']),
      ('verification-pictures', 'verification-pictures', false, 5 * 1024 * 1024,
       array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update
      set public = excluded.public, file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types
  $sql$;
  execute $sql$
    create policy "verification: add to your open try" on storage.objects for insert to authenticated
      with check (bucket_id in ('verification-videos', 'verification-pictures')
                  and private.may_add_verification_file(bucket_id, name))
  $sql$;
  execute $sql$
    create policy "verification: read what you may see" on storage.objects for select to authenticated
      using (bucket_id in ('verification-videos', 'verification-pictures')
             and private.may_read_verification_file(bucket_id, name))
  $sql$;
  execute $sql$
    create policy "verification: delete what has to go" on storage.objects for delete to authenticated
      using (bucket_id in ('verification-videos', 'verification-pictures')
             and private.may_delete_verification_file(bucket_id, name))
  $sql$;
end;
$$;
