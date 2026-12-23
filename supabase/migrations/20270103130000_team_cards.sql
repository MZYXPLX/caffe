-- One-time cards for the Commotion team: make a batch for a café, see its batches, withdraw one.
--
-- Refusals raise. DETAIL holds the word. By SQLSTATE:
--   42501  not the Commotion team
--   22023  count              not 1 to 200
--   P0002  not_found          no such café or batch
--   55000  already_withdrawn  somebody withdrew it in the meantime

-- A batch with its cards by state. unused has those that can still be switched on.
create function private.card_batch_item(p_batch private.card_batches)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_batch.id, 'first', min(x.number), 'last', max(x.number),
    'made_at', p_batch.made_at,
    'made_by', (select u.display_name from public.users u where u.id = p_batch.made_by),
    'unused', count(*) filter (where x.state in ('new', 'off')),
    'on', count(*) filter (where x.state = 'on'),
    'used', count(*) filter (where x.state = 'used'),
    'over', count(*) filter (where x.state = 'over'),
    'withdrawn_at', p_batch.withdrawn_at,
    'withdrawn_by', (select u.display_name from public.users u where u.id = p_batch.withdrawn_by))
    from (select c.number, private.one_time_card_state(c) as state
            from private.one_time_cards c where c.batch_id = p_batch.id) x
$$;
revoke all on function private.card_batch_item(private.card_batches) from public, anon, authenticated;

-- {batch, cafe {id, name}, cards [{number, code}]}. The codes are in this answer and nowhere else.
create function public.team_make_cards(p_cafe_id uuid, p_count integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_cafe public.cafes;
  v_batch private.card_batches;
  v_last integer;
  v_cards jsonb;
begin
  perform private.require_team();
  if p_count is null or p_count not between 1 and 200 then
    perform private.refuse_event('22023', 'count', 'a batch has 1 to 200 cards');
  end if;
  -- Locked, so two batches made at once do not take the same numbers.
  select c.* into v_cafe from public.cafes c where c.id = p_cafe_id for no key update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such café');
  end if;

  insert into private.card_batches (cafe_id, made_by) values (v_cafe.id, (select auth.uid()))
  returning * into v_batch;
  select coalesce(max(c.number), 0) into v_last from private.one_time_cards c where c.cafe_id = v_cafe.id;
  with codes as materialized (
    select v_last + n as number, encode(extensions.gen_random_bytes(16), 'hex') as code
      from generate_series(1, p_count) n
  ), made as (
    insert into private.one_time_cards (batch_id, cafe_id, number, code_hash)
    select v_batch.id, v_cafe.id, k.number, private.secret_digest(k.code) from codes k
  )
  select jsonb_agg(jsonb_build_object('number', k.number, 'code', k.code) order by k.number) into v_cards
    from codes k;

  return jsonb_build_object('batch', private.card_batch_item(v_batch),
                            'cafe', jsonb_build_object('id', v_cafe.id, 'name', v_cafe.name),
                            'cards', v_cards);
end;
$$;

create function public.team_card_batches(p_cafe_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (
    select coalesce(jsonb_agg(private.card_batch_item(b) order by b.made_at desc, b.id), '[]'::jsonb)
      from private.card_batches b where b.cafe_id = p_cafe_id);
end;
$$;

-- Every card of the batch that nobody used stops working. Visits already recorded stay.
create function public.team_withdraw_cards(p_batch_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_batch private.card_batches;
begin
  perform private.require_team();
  select b.* into v_batch from private.card_batches b where b.id = p_batch_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such batch');
  elsif v_batch.withdrawn_at is not null then
    perform private.refuse_event('55000', 'already_withdrawn', 'this batch was withdrawn in the meantime');
  end if;
  update private.card_batches b set withdrawn_at = now(), withdrawn_by = (select auth.uid())
   where b.id = p_batch_id
  returning * into v_batch;
  return private.card_batch_item(v_batch);
end;
$$;

revoke all on function public.team_make_cards(uuid, integer), public.team_card_batches(uuid),
  public.team_withdraw_cards(uuid) from public, anon, authenticated;
grant execute on function public.team_make_cards(uuid, integer), public.team_card_batches(uuid),
  public.team_withdraw_cards(uuid) to authenticated, service_role;
