-- The world of events_world.inc with an event that is on now, and the calls of the door in few words, for tests 290 to 299.
-- Event 1, at the café with a card, is on: 14 of 20 places are free, walk-ins are welcome. 13 to 18 are going. 4 and 5 are its
-- hosts, both verified here; 4 has blocked 7, who is going too. 11 hosts event 2 of another community, on at the same time.
\ir events_world.inc
select pg_temp.verify(5, true);
select pg_temp.event(1, 1, 1, 'October read', now() - interval '1 hour', now() + interval '1 hour', 'open', 20, true),
       pg_temp.event(2, 2, 4, 'Another table', now() - interval '1 hour', now() + interval '1 hour');
insert into public.event_rsvps (event_id, user_id, status, updated_at)
select pg_temp.id('e', 1), pg_temp.uid(n), 'going', now() - interval '1 day' from unnest(array[7, 13, 14, 15, 16, 17, 18]) n;

create function pg_temp.open(n integer, e integer default 1) returns jsonb language sql as $$
  select pg_temp.as_person(n, format('select public.open_ticket(%L)', pg_temp.id('e', e)))::jsonb
$$;
create function pg_temp.code(n integer, e integer default 1) returns text language sql as $$ select pg_temp.open(n, e) ->> 'code' $$;
create function pg_temp.scan(host integer, code text, try integer, e integer default 1, let_in boolean default false) returns text language sql as $$
  select pg_temp.as_person(host, format('select public.scan_ticket(%L, %L, %L, %L)', pg_temp.id('e', e), code, pg_temp.id('7', try), let_in))
$$;
create function pg_temp.status(answer text) returns text language sql as $$
  select case when answer like '{%' then concat_ws(' ', answer::jsonb ->> 'status', answer::jsonb #>> '{guest,name}', answer::jsonb ->> 'can_let_in',
    (answer::jsonb ->> 'here') || ' of ' || (answer::jsonb ->> 'guests')) else answer end
$$;
create function pg_temp.door(host integer, e integer default 1) returns jsonb language sql as $$
  select pg_temp.as_person(host, format('select public.event_door(%L)', pg_temp.id('e', e)))::jsonb
$$;
create function pg_temp.key(host integer, name text, e integer default 1) returns uuid language sql as $$
  select (p ->> 'key')::uuid from jsonb_array_elements(pg_temp.door(host, e) -> 'people') p where p ->> 'name' is not distinct from name
$$;
create function pg_temp.mark(host integer, key uuid, came boolean, e integer default 1) returns text language sql as $$
  select pg_temp.as_person(host, format('select concat_ws('' '', coalesce(m ->> ''how'', ''none''), (m ->> ''here'') || '' of '' || (m ->> ''guests'')) from public.mark_guest(%L, %L, %L) m',
    pg_temp.id('e', e), key, came))
$$;
create function pg_temp.name(n integer) returns text language sql as $$ select display_name from public.users where id = pg_temp.uid(n) $$;
-- Moves an event, with everything else where it is: the clock of a test stands still.
create function pg_temp.at_door(starts interval, ends interval, e integer default 1) returns void language sql as $$
  update public.events set starts_at = now() + starts, ends_at = now() + ends where id = pg_temp.id('e', e)
$$;
-- A price, set by host 4 before the start as it has to be, and what a guest does about it. As in 144.
create function pg_temp.price(e integer default 1) returns text language plpgsql as $$
declare v text; was public.events;
begin
  insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.uid(4), true, 'Example');
  select x.* into was from public.events x where x.id = pg_temp.id('e', e);
  perform pg_temp.at_door('5 days', '5 days 2 hours', e);
  v := pg_temp.as_person(4, format('select public.set_event_price(%L, 1500, ''until_24h'', ''Half back later.'', ''jazzcash'', ''Sana Example'', ''0300 1234567'')::text', pg_temp.id('e', e)));
  update public.events x set starts_at = was.starts_at, ends_at = was.ends_at where x.id = was.id;
  return case when v like '{%' then 'set' else v end;
end $$;
create function pg_temp.send(n integer, e integer default 1) returns text language plpgsql as $$
declare v text := pg_temp.as_person(n, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', e)));
begin
  if v !~ '^\{' then return v; end if;
  perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
  perform public.finish_payment_proof((v::jsonb ->> 'id')::uuid, v::jsonb ->> 'path');
  perform set_config('request.jwt.claims', '', true);
  return 'sent';
end $$;
create function pg_temp.pay(n integer, e integer default 1) returns uuid language sql as $$
  select p.id from private.payments p where p.event_id = pg_temp.id('e', e) and p.user_id = pg_temp.uid(n) order by p.held_at desc limit 1
$$;
create function pg_temp.answer(n integer, who integer, yes boolean, e integer default 1) returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''state'', x ->> ''place'') from public.answer_payment(%L, %L, %L, '''') x',
    pg_temp.pay(who, e), yes, case when not yes then 'nothing_arrived' end))
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
