-- What the jobs of 23 Dec 2026 left between them, once they were one: sign-in, pushes, verification, friends,
-- cards, and erasing accounts.
--
--   my_data                   also the person's verification, friends, shared punches, chats, terms and
--                             sign-ins; an event's title as the person may read it, so not one that says
--                             where the event is to somebody who is not verified
--   leave_sign_up             leaves a verification reviewer alone, and somebody a friend gave punches
--   private.archive_account   a person with punches but no visit leaves them in the café's figures too
--   team_remove_member, team_remove_reviewer, team_roles   taking somebody off, and who did it
--   private.push_words        what a locked screen says about somebody's verification
--   private.app_versions      row level security, the one table of ours without it
--
-- Replaced, otherwise as they were: public.my_data (20261225230000), public.leave_sign_up
-- (20261227100000), private.archive_account (20261226110000).
--
-- Errors, the reason in DETAIL:
--   42501  not the team
--   55000  last_on_team  nobody would be left on the team
--   P0002  not_found     not on the team, or not a reviewer

-- ---------------------------------------------------------------------------
-- A push about a verification (docs/contracts/pushes.md): the answer, the reason and the reviewer's note are
-- for the person alone, and a locked screen is not.
-- ---------------------------------------------------------------------------
insert into private.push_words (key_start, push_title, push_body) values
  ('verification', 'A message from the Commotion team', 'Open the app to read it.');

alter table private.app_versions enable row level security;

-- ---------------------------------------------------------------------------
-- Backing out of a sign-up
-- ---------------------------------------------------------------------------
create or replace function public.leave_sign_up()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  delete from auth.users a
   where a.id = v_user
     and a.created_at > now() - interval '1 day'
     and coalesce(a.phone, '') = ''
     and a.raw_app_meta_data ->> 'provider' in ('google', 'apple')
     and not exists (select 1 from private.app_terms_acceptances t where t.user_id = a.id)
     and not exists (select 1 from public.visits v where v.user_id = a.id)
     and not exists (select 1 from public.cafe_staff s where s.user_id = a.id)
     and not exists (select 1 from public.community_roles r where r.user_id = a.id)
     and not exists (select 1 from public.admins m where m.user_id = a.id)
     and not exists (select 1 from private.verification_reviewers r where r.user_id = a.id)
     and not exists (select 1 from public.punch_ledger p where p.user_id = a.id);
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Deleting an account
-- ---------------------------------------------------------------------------
create or replace function private.archive_account(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_phone text;
  v_blocked jsonb;
  v_archive uuid;
  v_stand_in uuid;
begin
  if not private.is_person(p_user_id) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;

  -- The cafés and communities they run, so that two people who run one cannot both go at once.
  perform 1 from public.cafes c
    where c.id in (select f.cafe_id from public.cafe_staff f where f.user_id = p_user_id)
    order by c.id for update;
  perform 1 from public.communities c
    where c.id in (select r.community_id from public.community_roles r where r.user_id = p_user_id)
    order by c.id for update;
  v_blocked := private.only_one_running(p_user_id);
  if v_blocked is not null then
    perform private.refuse_event('CF051', 'only_' || case v_blocked ->> 'kind' when 'cafe' then 'owner' else 'organiser' end,
      'somebody else has to run ' || (v_blocked ->> 'name') || ' first');
  end if;

  -- The per-customer lock of visits, then their events, in the order everything else locks them. The
  -- lock on the person also keeps out new rows that point at them, so the archive misses none.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(p_user_id::text));
  select u.phone into v_phone from public.users u where u.id = p_user_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  perform 1 from public.events e
    where e.id in (select r.event_id from public.event_rsvps r where r.user_id = p_user_id)
    order by e.id for update;

  insert into private.archived_accounts (user_id, phone, data, links)
  select p_user_id, v_phone, r.data, r.links from private.account_rows(p_user_id) r
  returning id into v_archive;

  -- A test account's sample history was never a café's (20261222250000_sample_adopt.sql).
  delete from private.sample_adoptions a where a.user_id = p_user_id;

  -- Reviews in one go, so that the scores are worked out once; the places, which move the waitlists up.
  delete from public.reviews r where r.user_id = p_user_id;
  delete from public.event_rsvps r where r.user_id = p_user_id;

  -- The cafés' and communities' figures, without the person. Friends' punches come without a visit, and
  -- fill cards and rewards all the same.
  if exists (select 1 from public.visits v where v.user_id = p_user_id)
     or exists (select 1 from public.punch_ledger p where p.user_id = p_user_id)
     or exists (select 1 from public.rewards r where r.user_id = p_user_id) then
    v_stand_in := private.new_stand_in();
    update private.archived_accounts a set stand_in = v_stand_in where a.id = v_archive;
    -- What the counter was answered has the customer's name in it.
    delete from private.visit_results s
     where s.visit_id in (select v.id from public.visits v where v.user_id = p_user_id);
    update public.visits v set user_id = v_stand_in, device_id = null where v.user_id = p_user_id;
    update public.rewards r set user_id = v_stand_in where r.user_id = p_user_id;
    update public.punch_ledger p set user_id = v_stand_in where p.user_id = p_user_id;
    update public.event_attendance a set user_id = v_stand_in where a.user_id = p_user_id;
  end if;

  -- Where they worked. A barista needs no account, an owner does.
  delete from private.staff_pins x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = p_user_id);
  delete from private.staff_pin_failures x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = p_user_id);
  delete from private.staff_shifts x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = p_user_id);
  update public.cafe_staff f
     set user_id = null, role = 'barista', display_name = 'Former staff',
         removed_at = coalesce(f.removed_at, greatest(now(), f.created_at))
   where f.user_id = p_user_id;

  -- These are kept by number, not by account.
  delete from private.card_invites i where i.phone = v_phone;

  -- The sign-in, which signs every phone out, and with it everything else.
  delete from auth.users a where a.id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Export my data (7.3)
-- ---------------------------------------------------------------------------

-- The terms they accepted, and which kinds of sign-in they have. No address, no id and no token.
create function private.my_sign_in_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sign_ins', (select coalesce(jsonb_agg(jsonb_build_object('kind', i.provider, 'since', i.created_at)
                   order by i.created_at, i.provider), '[]')
                   from auth.identities i where i.user_id = p_user),
    'terms', (select coalesce(jsonb_agg(jsonb_build_object('version', a.version, 'adult', a.adult,
                'accepted_at', a.accepted_at) order by a.accepted_at, a.version), '[]')
                from private.app_terms_acceptances a where a.user_id = p_user),
    'review_terms', (select coalesce(jsonb_agg(jsonb_build_object('version', a.version, 'accepted_at', a.accepted_at)
                       order by a.accepted_at, a.version), '[]')
                       from public.review_terms_acceptances a where a.user_id = p_user))
$$;
revoke all on function private.my_sign_in_data(uuid) from public, anon, authenticated;

create or replace function public.my_data()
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
      'name', u.display_name,
      'phone', u.phone,
      'joined_at', u.created_at,
      'show_name', u.show_name,
      'hidden_from_boards', u.hidden_from_boards,
      'home_area', (select s.home_area from private.person_settings s where s.user_id = v_user),
      'cards', (select coalesce(jsonb_agg(jsonb_build_object(
                    'brand', b.name, 'punches', c.punches, 'since', c.created_at) order by c.created_at, b.name), '[]')
                  from public.cards c join public.brands b on b.id = c.brand_id where c.user_id = v_user),
      'visits', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', v.created_at, 'cafe', c.name, 'drinks', v.drinks, 'undone', v.undone_at is not null)
                    order by v.created_at, v.id), '[]')
                   from public.visits v join public.cafes c on c.id = v.cafe_id where v.user_id = v_user),
      'rewards', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.created_at, 'cafe', c.name, 'reward', private.reward_item(r.reward_text),
                    'expires_at', r.expires_at, 'used_at', r.redeemed_at) order by r.created_at, r.id), '[]')
                    from public.rewards r join public.cafes c on c.id = r.cafe_id
                   where r.user_id = v_user and r.voided_at is null),
      'seasons', (select coalesce(jsonb_agg(jsonb_build_object(
                    'season', private.season_month(s.starts_at), 'city', s.city, 'xp', t.xp,
                    'rank', (select o.rank from public.season_results o
                              where o.season_id = s.id and o.user_id = v_user)) order by s.starts_at, s.city), '[]')
                    from public.season_totals t join public.seasons s on s.id = t.season_id
                   where t.user_id = v_user),
      'challenges', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', h.title, 'done', p.done, 'goal', h.goal) order by h.starts_at, h.title), '[]')
                       from public.challenge_progress p join public.challenges h on h.id = p.challenge_id
                      where p.user_id = v_user),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.edited_at, 'cafe', c.name, 'stars', r.stars, 'coffee', r.coffee,
                    'atmosphere', r.atmosphere, 'service', r.service, 'tags', r.tags, 'text', r.body)
                    order by r.edited_at, r.id), '[]')
                    from public.reviews r join public.cafes c on c.id = r.cafe_id
                   where r.user_id = v_user and r.removed_at is null),
      'communities', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', c.name, 'since', m.created_at) order by m.created_at, c.name), '[]')
                        from public.community_members m join public.communities c on c.id = m.community_id
                       where m.user_id = v_user),
      'community_requests', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', q.name, 'kind', q.kind, 'about', q.about, 'link', q.link,
                    'people', q.people, 'often', q.often, 'status', q.status, 'sent_at', q.sent_at,
                    'answered_at', q.answered_at, 'reason', q.reason) order by q.sent_at, q.id), '[]')
                               from private.community_requests q where q.user_id = v_user),
      'events', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', private.shown_title(e, private.event_access(v_user, e)), 'starts_at', e.starts_at,
                    'answer', r.status,
                    'attended', exists (select 1 from public.event_attendance a
                                         where a.event_id = e.id and a.user_id = v_user))
                    order by e.starts_at, e.id), '[]')
                   from public.event_rsvps r join public.events e on e.id = r.event_id where r.user_id = v_user),
      'notifications', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', n.created_at, 'title', n.title, 'body', n.body) order by n.created_at, n.id), '[]')
                          from public.notifications n
                         where n.user_id = v_user and n.created_at > now() - interval '30 days'))
      || private.my_people_data(v_user)
      || private.my_friends_data(v_user)
      || private.my_sign_in_data(v_user)
      || jsonb_build_object('verification', private.verification_data(v_user))
      || jsonb_build_object('chat', private.my_chat_data(v_user))
      from public.users u where u.id = v_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Taking somebody off the team, or off the verifications
-- ---------------------------------------------------------------------------

-- Nobody joins or leaves the team but through a one-time link and the function below. Until now a member
-- could write the table through the API, and so empty it.
drop policy "admins: admins manage" on public.admins;
create policy "admins: the team reads" on public.admins for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete on table public.admins from authenticated;

-- Who was taken off, and by whom.
create table private.removed_roles (
  id bigint generated always as identity primary key,
  role text not null check (role in ('team', 'reviewer')),
  user_id uuid references public.users (id) on delete set null,
  removed_by uuid references public.users (id) on delete set null,
  removed_at timestamptz not null default now()
);
alter table private.removed_roles enable row level security;
revoke all on table private.removed_roles from public, anon, authenticated;

-- Also themselves, but never the last one. The links they made and nobody used stop working: one of them
-- could be a way back in.
create function public.team_remove_member(p_person_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  -- One at a time, so that two cannot take each other off at once; then again, because whoever held the
  -- lock may have taken the caller off.
  perform pg_advisory_xact_lock(hashtext('commotion.team'));
  perform private.require_team();
  if not exists (select 1 from public.admins a where a.user_id = p_person_id) then
    perform private.refuse_event('P0002', 'not_found', 'this person is not on the team');
  end if;
  if not exists (select 1 from public.admins a where a.user_id <> p_person_id) then
    perform private.refuse_event('55000', 'last_on_team', 'nobody would be left on the team');
  end if;

  update private.role_links l set withdrawn_at = now(), withdrawn_by = (select auth.uid())
   where l.made_by = p_person_id and l.used_at is null and l.withdrawn_at is null and l.expires_at > now();
  insert into private.removed_roles (role, user_id, removed_by) values ('team', p_person_id, (select auth.uid()));
  delete from public.admins a where a.user_id = p_person_id;
end;
$$;

create function public.team_remove_reviewer(p_person_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  delete from private.verification_reviewers r where r.user_id = p_person_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'this person is not a reviewer');
  end if;
  insert into private.removed_roles (role, user_id, removed_by) values ('reviewer', p_person_id, (select auth.uid()));
end;
$$;

-- {reviewers: [{person_id, name, scope, since}], removed: [{role, name, by, at}]}, the last 50 removed. Names are
-- null for somebody who gave none or left. The members themselves are rows of public.admins.
create function public.team_roles()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return jsonb_build_object(
    'reviewers', (
      select coalesce(jsonb_agg(jsonb_build_object('person_id', r.user_id, 'name', u.display_name,
               'scope', r.scope, 'since', r.added_at) order by r.added_at, r.user_id), '[]'::jsonb)
        from private.verification_reviewers r join public.users u on u.id = r.user_id),
    'removed', (
      select coalesce(jsonb_agg(jsonb_build_object('role', x.role,
               'name', (select u.display_name from public.users u where u.id = x.user_id),
               'by', (select u.display_name from public.users u where u.id = x.removed_by),
               'at', x.removed_at) order by x.removed_at desc, x.id desc), '[]'::jsonb)
        from (select y.* from private.removed_roles y order by y.removed_at desc, y.id desc limit 50) x));
end;
$$;

revoke all on function public.team_remove_member(uuid), public.team_remove_reviewer(uuid), public.team_roles()
  from public, anon, authenticated;
grant execute on function public.team_remove_member(uuid), public.team_remove_reviewer(uuid), public.team_roles()
  to authenticated, service_role;
