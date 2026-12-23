-- What is deleted, and the person's own copy.

-- Every night. 90 days after an event the pictures, the host's account and the notes go; the amounts, the
-- answers and the refunds stay. While a report on a payment is open, what belongs to it waits. An account that
-- went 30 days ago, when private.erase_accounts erases it, leaves no picture, note or account number either.
create function private.forget_payments()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(p.id), '{}') into v_ids
    from private.payments p join public.events e on e.id = p.event_id
   where (e.ends_at < now() - interval '90 days' or p.left_at < now() - interval '30 days')
     and (p.left_at < now() - interval '30 days' or not exists (
       select 1 from private.people_reports r where r.kind = 'payment' and r.thing = p.id::text and r.status = 'open'));
  insert into private.files_to_erase (bucket_id, path)
  select 'payment-proofs', f.path
    from private.payments p cross join lateral (values (p.proof), (p.old_proof), (p.next_proof)) f(path)
   where p.id = any (v_ids) and f.path is not null
  on conflict do nothing;
  update private.payments p set proof = null, old_proof = null, next_proof = null
   where p.id = any (v_ids) and num_nonnulls(p.proof, p.old_proof, p.next_proof) > 0;
  update private.payment_answers a set note = '' where a.payment_id = any (v_ids) and a.note <> '';
  delete from private.payment_detail_reads d where d.payment_id = any (v_ids);

  update private.event_terms t set account_name = null, account_number = null
    from public.events e
   where e.id = t.event_id and num_nonnulls(t.account_name, t.account_number) > 0
     and (t.left_at < now() - interval '30 days' or (e.ends_at < now() - interval '90 days' and not exists (
       select 1 from private.payments p join private.people_reports r on r.kind = 'payment' and r.thing = p.id::text
        where p.event_id = e.id and r.status = 'open')));

  -- A picture that was stored and never got its place: the time ran out, or the connection broke.
  if to_regclass('storage.objects') is not null then
    insert into private.files_to_erase (bucket_id, path)
    select o.bucket_id, o.name from storage.objects o
     where o.bucket_id = 'payment-proofs' and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from private.payments p where o.name in (p.proof, p.old_proof, p.next_proof))
    on conflict do nothing;
  end if;
end;
$$;

-- For my_data(). Nothing of the host somebody paid: that is another person's. The accounts a
-- host gave themselves are theirs. An event that is not available to the person any more is not named, as in
-- the list of their events.
create function private.my_payments_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(jsonb_build_object(
        'event', case when a.access <> 'none' then private.shown_title(e, a.access) end,
        'day', case when a.access <> 'none' then private.lahore_date(e.starts_at) end, 'rs', p.rs, 'refund_rule', p.refund_rule, 'refund_text', p.refund_text, 'held_at', p.held_at,
        'state', p.state, 'place', p.place, 'proof', p.proof, 'proof_at', p.proof_at,
        'answers', private.answers_of(p.id), 'ended', p.ended, 'refund', private.refund_of(p))
        order by p.held_at, p.id), '[]'::jsonb)
      from private.payments p join public.events e on e.id = p.event_id
      cross join lateral (select private.event_access(p_user, e) as access) a
     where p.user_id = p_user),
    'own_accounts', (select coalesce(jsonb_agg(jsonb_build_object('set_at', t.set_at, 'rs', t.rs, 'method', t.method,
        'bank', t.bank, 'name', t.account_name, 'number', t.account_number) order by t.set_at, t.id), '[]'::jsonb)
      from private.event_terms t where t.set_by = p_user),
    'detail_reads', (select count(*) from private.payment_detail_reads d where d.user_id = p_user),
    'stopped', private.paid_stopped(p_user),
    'stops', (select coalesce(jsonb_agg(jsonb_build_object('lifted_at', l.lifted_at) order by l.lifted_at, l.id), '[]'::jsonb)
                from private.paid_stop_lifts l where l.user_id = p_user))
$$;

revoke all on function private.forget_payments(), private.my_payments_data(uuid) from public, anon, authenticated;

-- As it was in 20270104140000, with 'payments'. A later job that replaces it starts from here.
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
      'events', (select coalesce(jsonb_agg(case when a.access = 'none'
                    then jsonb_build_object('answered_at', r.created_at)
                    else jsonb_build_object(
                      'title', private.shown_title(e, a.access), 'starts_at', e.starts_at,
                      'answer', r.status, 'answered_at', r.created_at,
                      'attended', exists (select 1 from public.event_attendance t
                                           where t.event_id = e.id and t.user_id = v_user)) end
                    -- Not by the time of the event, which would tell it.
                    order by r.created_at, e.id), '[]')
                 from public.event_rsvps r join public.events e on e.id = r.event_id
                 cross join lateral (select private.event_access(v_user, e) as access) a
                where r.user_id = v_user),
      'notifications', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', n.created_at, 'title', n.title, 'body', n.body) order by n.created_at, n.id), '[]')
                          from public.notifications n
                         where n.user_id = v_user and n.created_at > now() - interval '30 days'))
      || private.my_people_data(v_user)
      || private.my_friends_data(v_user)
      || private.my_sign_in_data(v_user)
      || jsonb_build_object('verification', private.verification_data(v_user))
      || jsonb_build_object('chat', private.my_chat_data(private.chat_me()))
    || jsonb_build_object('hangouts', private.my_hangouts_data(v_user))
      || jsonb_build_object('payments', private.my_payments_data(v_user))
      from public.users u where u.id = v_user);
end;
$$;

-- Before erase_files, at 39 past, so that the same night asks for the files.
select cron.schedule('paid-events-forget', '37 19 * * *', 'select private.forget_payments()');
