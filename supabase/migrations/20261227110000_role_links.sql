-- One-time links: how somebody becomes an owner, a barista with an account, an organiser, a co-host or
-- a member of the team, now that nobody has a phone number to be found by. The team makes a link in the
-- admin, the signed-in person opens it or types its code, and has the role.
--
-- A code is 12 signs out of 31, about 59 bits, made here, given once and kept as a digest only. It works
-- once, for 7 days, until the team withdraws it. With that many codes there is nothing to guess, so
-- wrong tries are not counted; a counter code is shorter, and there they are (20261227120000).
--
-- Errors by SQLSTATE, the reason in DETAIL:
--   42501  not signed in, or not the team
--   CF102  wrong, used, withdrawn, expired
--   CF103  already, full, name_taken, staff_gone: the link stays open
--   22023  role, name, place
--   55000  closed
--   P0002  not_found

create table private.role_links (
  id uuid primary key default gen_random_uuid(),
  code_hash bytea not null unique check (octet_length(code_hash) = 32),
  role text not null check (role in ('owner', 'barista', 'organiser', 'co-host', 'team')),
  -- In the café's staff list or on the community's page; for the team, who it is for.
  name text not null check (char_length(btrim(name)) between 1 and 40),
  cafe_id uuid references public.cafes (id) on delete cascade,
  community_id uuid references public.communities (id) on delete cascade,
  -- An entry in the staff list that has no account yet.
  staff_id uuid references public.cafe_staff (id) on delete set null,
  made_by uuid references public.users (id) on delete set null,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid references public.users (id) on delete set null,
  used_at timestamptz,
  withdrawn_by uuid references public.users (id) on delete set null,
  withdrawn_at timestamptz,
  constraint role_links_place check (
    (cafe_id is not null) = (role in ('owner', 'barista'))
    and (community_id is not null) = (role in ('organiser', 'co-host'))
    and (staff_id is null or cafe_id is not null)),
  constraint role_links_one_end check (used_at is null or withdrawn_at is null)
);

-- The name is of whoever used it. When their account is deleted it goes at once, so that the erase
-- after 30 days (20261226110000_erase_accounts.sql) has nothing to clear here.
create function private.forget_role_link_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := 'Deleted account';
  return new;
end;
$$;
revoke all on function private.forget_role_link_name() from public, anon, authenticated;
create trigger role_links_forget_name before update of used_by on private.role_links
  for each row when (old.used_by is not null and new.used_by is null) execute function private.forget_role_link_name();
create index role_links_cafe_idx on private.role_links (cafe_id) where cafe_id is not null;
create index role_links_community_idx on private.role_links (community_id) where community_id is not null;
alter table private.role_links enable row level security;
revoke all on table private.role_links from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Codes: made, shown and read the same way for links and for the counter phone.
-- ---------------------------------------------------------------------------

-- No 0, 1, I, L or O. A byte of 248 or more is left out, so that every sign is as likely as the next.
create function private.new_code(p_length integer)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_signs constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text := '';
  v_byte integer;
begin
  while length(v_code) < p_length loop
    v_byte := get_byte(extensions.gen_random_bytes(1), 0);
    if v_byte < 248 then
      v_code := v_code || substr(c_signs, v_byte % 31 + 1, 1);
    end if;
  end loop;
  return v_code;
end;
$$;

-- K7P48QMX as K7P4-8QMX.
create function private.shown_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_code, '(.{4})(?=.)', '\1-', 'g')
$$;

-- A code as it was typed or pasted, also with the link in front of it.
create function private.typed_code(p_typed text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(regexp_replace(coalesce(p_typed, ''), '^.*/', ''), '[^0-9A-Za-z]', '', 'g'))
$$;

-- ---------------------------------------------------------------------------
-- Making one
-- ---------------------------------------------------------------------------

create function private.staff_name_taken(p_cafe_id uuid, p_name text, p_but uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.cafe_staff s
                  where s.cafe_id = p_cafe_id and s.removed_at is null
                    and lower(btrim(s.display_name)) = lower(btrim(p_name)) and s.id is distinct from p_but)
$$;

-- {id, role, name, code, url, expires_at}. The code is in this answer and nowhere else. For the first
-- member of the team, in the SQL editor: select private.new_role_link('team', 'Who it is for');
create function private.new_role_link(
  p_role text,
  p_name text,
  p_cafe_id uuid default null,
  p_community_id uuid default null,
  p_staff_id uuid default null,
  p_made_by uuid default null
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_code constant text := private.new_code(12);
  v_link private.role_links;
begin
  if p_role is null or p_role not in ('owner', 'barista', 'organiser', 'co-host', 'team') then
    perform private.refuse_event('22023', 'role', 'no such role');
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 40 then
    perform private.refuse_event('22023', 'name', 'a name has 1 to 40 characters');
  end if;
  if (p_cafe_id is not null) <> (p_role in ('owner', 'barista'))
     or (p_community_id is not null) <> (p_role in ('organiser', 'co-host'))
     or (p_staff_id is not null and p_cafe_id is null) then
    perform private.refuse_event('22023', 'place', 'this role goes with another place');
  end if;

  if p_cafe_id is not null then
    if not exists (select 1 from public.cafes c where c.id = p_cafe_id) then
      perform private.refuse_event('P0002', 'not_found', 'no such café');
    end if;
    if p_staff_id is not null and not exists (
      select 1 from public.cafe_staff s
       where s.id = p_staff_id and s.cafe_id = p_cafe_id and s.user_id is null and s.removed_at is null) then
      perform private.refuse_event('CF103', 'staff_gone', 'this staff entry is gone or has an account');
    end if;
    if private.staff_name_taken(p_cafe_id, p_name, p_staff_id) then
      perform private.refuse_event('CF103', 'name_taken', 'somebody at this café has this name');
    end if;
  elsif p_community_id is not null then
    if not exists (select 1 from public.communities c where c.id = p_community_id) then
      perform private.refuse_event('P0002', 'not_found', 'no such community');
    end if;
    if (select count(*) from public.community_roles r where r.community_id = p_community_id) >= 3 then
      perform private.refuse_event('CF103', 'full', 'a community has at most three organisers and co-hosts');
    end if;
  end if;

  insert into private.role_links (code_hash, role, name, cafe_id, community_id, staff_id, made_by, expires_at)
  values (private.secret_digest(v_code), p_role, btrim(p_name), p_cafe_id, p_community_id, p_staff_id,
          p_made_by, now() + interval '7 days')
  returning * into v_link;

  return jsonb_build_object('id', v_link.id, 'role', v_link.role, 'name', v_link.name,
    'code', private.shown_code(v_code), 'url', 'https://thecommotion.app/l/' || v_code,
    'expires_at', v_link.expires_at);
end;
$$;

create function public.team_make_role_link(
  p_role text,
  p_name text,
  p_cafe_id uuid default null,
  p_community_id uuid default null,
  p_staff_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return private.new_role_link(p_role, p_name, p_cafe_id, p_community_id, p_staff_id, (select auth.uid()));
end;
$$;

-- The last 50 of a café or a community; with neither, those for the team.
create function public.team_role_links(p_cafe_id uuid default null, p_community_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', l.id, 'role', l.role, 'name', l.name,
             'state', case when l.used_at is not null then 'used' when l.withdrawn_at is not null then 'withdrawn'
                           when l.expires_at <= now() then 'expired' else 'open' end,
             'made_by', (select u.display_name from public.users u where u.id = l.made_by),
             'made_at', l.made_at, 'expires_at', l.expires_at,
             'used_by', (select u.display_name from public.users u where u.id = l.used_by),
             'used_at', l.used_at, 'withdrawn_at', l.withdrawn_at) order by l.made_at desc, l.id)
      from (select x.* from private.role_links x
             where x.cafe_id is not distinct from p_cafe_id and x.community_id is not distinct from p_community_id
             order by x.made_at desc, x.id limit 50) l), '[]');
end;
$$;

create function public.team_withdraw_role_link(p_link_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  update private.role_links l
     set withdrawn_at = now(), withdrawn_by = (select auth.uid())
   where l.id = p_link_id and l.used_at is null and l.withdrawn_at is null and l.expires_at > now();
  if found then
    return;
  end if;
  if exists (select 1 from private.role_links l where l.id = p_link_id) then
    perform private.refuse_event('55000', 'closed', 'this link is no longer open');
  end if;
  perform private.refuse_event('P0002', 'not_found', 'no such link');
end;
$$;

-- ---------------------------------------------------------------------------
-- Using one
-- ---------------------------------------------------------------------------

-- The open link of a code, locked, so that two people cannot both use it. Whoever just used it gets it
-- again for ten minutes: the app may have lost the first answer.
create function private.open_role_link(p_code text, p_user uuid)
returns private.role_links
language plpgsql
volatile
set search_path = ''
as $$
declare
  l private.role_links;
begin
  select x.* into l from private.role_links x
   where x.code_hash = private.secret_digest(private.typed_code(p_code)) for update;
  if not found then
    perform private.refuse_event('CF102', 'wrong', 'no such link');
  elsif l.used_at is not null and not (l.used_by is not distinct from p_user and l.used_at > now() - interval '10 minutes') then
    perform private.refuse_event('CF102', 'used', 'this link was used');
  elsif l.withdrawn_at is not null then
    perform private.refuse_event('CF102', 'withdrawn', 'the team withdrew this link');
  elsif l.used_at is null and l.expires_at <= now() then
    perform private.refuse_event('CF102', 'expired', 'this link has run out');
  end if;
  return l;
end;
$$;

create function private.role_link_shown(l private.role_links)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('role', l.role, 'name', l.name, 'expires_at', l.expires_at, 'place', case
    when l.cafe_id is not null then
      jsonb_build_object('kind', 'cafe', 'id', l.cafe_id, 'name', (select c.name from public.cafes c where c.id = l.cafe_id))
    when l.community_id is not null then
      jsonb_build_object('kind', 'community', 'id', l.community_id, 'name', (select c.name from public.communities c where c.id = l.community_id))
    else jsonb_build_object('kind', 'team', 'id', null, 'name', 'Commotion') end)
$$;

-- {role, name, place {kind, id, name}, expires_at}. Changes nothing.
create function public.role_link(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  return private.role_link_shown(private.open_role_link(p_code, private.require_signed_in()));
end;
$$;

create function public.use_role_link(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  l private.role_links := private.open_role_link(p_code, v_user);
  v_mine public.cafe_staff;
begin
  if l.used_at is not null then
    return private.role_link_shown(l);
  end if;

  if l.cafe_id is not null then
    -- One change to a café's staff at a time, so that the name is still free below.
    perform 1 from public.cafes c where c.id = l.cafe_id for update;
    select s.* into v_mine from public.cafe_staff s where s.cafe_id = l.cafe_id and s.user_id = v_user;
    if v_mine.id is not null and v_mine.removed_at is null
       and (l.staff_id is not null or v_mine.role = 'owner' or l.role = 'barista') then
      perform private.refuse_event('CF103', 'already', 'already works at this café');
    end if;
    if private.staff_name_taken(l.cafe_id, l.name, coalesce(l.staff_id, v_mine.id)) then
      perform private.refuse_event('CF103', 'name_taken', 'somebody at this café has this name');
    end if;
    if l.staff_id is not null then
      -- An entry of theirs from before stays as history, without the account: one account, one entry.
      update public.cafe_staff s set user_id = null, role = 'barista' where s.id = v_mine.id;
      update public.cafe_staff s
         set user_id = v_user, role = l.role::public.staff_role, display_name = l.name
       where s.id = l.staff_id and s.cafe_id = l.cafe_id and s.user_id is null and s.removed_at is null;
      if not found then
        perform private.refuse_event('CF103', 'staff_gone', 'this staff entry is gone or has an account');
      end if;
    elsif v_mine.id is not null then
      update public.cafe_staff s
         set role = l.role::public.staff_role, display_name = l.name, removed_at = null
       where s.id = v_mine.id;
    else
      insert into public.cafe_staff (cafe_id, user_id, display_name, role)
      values (l.cafe_id, v_user, l.name, l.role::public.staff_role);
    end if;
  elsif l.community_id is not null then
    perform 1 from public.communities c where c.id = l.community_id for update;
    if exists (select 1 from public.community_roles r where r.community_id = l.community_id and r.user_id = v_user) then
      perform private.refuse_event('CF103', 'already', 'already runs this community');
    end if;
    if (select count(*) from public.community_roles r where r.community_id = l.community_id) >= 3 then
      perform private.refuse_event('CF103', 'full', 'a community has at most three organisers and co-hosts');
    end if;
    insert into public.community_roles (community_id, user_id, role, display_name)
    values (l.community_id, v_user, l.role::public.community_role, l.name);
    insert into public.community_members (community_id, user_id) values (l.community_id, v_user)
    on conflict do nothing;
  else
    insert into public.admins (user_id, added_by) values (v_user, l.made_by)
    on conflict do nothing;
    if not found then
      perform private.refuse_event('CF103', 'already', 'already on the team');
    end if;
  end if;

  update private.role_links x set used_by = v_user, used_at = now() where x.id = l.id;
  return private.role_link_shown(l);
end;
$$;

revoke all on function
  private.new_code(integer),
  private.shown_code(text),
  private.typed_code(text),
  private.staff_name_taken(uuid, text, uuid),
  private.new_role_link(text, text, uuid, uuid, uuid, uuid),
  private.open_role_link(text, uuid),
  private.role_link_shown(private.role_links),
  public.team_make_role_link(text, text, uuid, uuid, uuid),
  public.team_role_links(uuid, uuid),
  public.team_withdraw_role_link(uuid),
  public.role_link(text),
  public.use_role_link(text)
  from public, anon, authenticated;
grant execute on function
  public.team_make_role_link(text, text, uuid, uuid, uuid),
  public.team_role_links(uuid, uuid),
  public.team_withdraw_role_link(uuid),
  public.role_link(text),
  public.use_role_link(text)
  to authenticated;
