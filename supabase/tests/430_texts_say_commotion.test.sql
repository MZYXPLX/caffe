-- No text the server raises or sends says "Caffe" or "partner": the app is Commotion (D1), and every café is on the map
-- (D147). All functions are read as they stand in the database, so that no such text comes back. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- The functions with an old word in a text. Comments do not count, nor do names in code such as 'caffe.visit' and
-- 'not_partner'. The sample_ functions are left out: they fill a test database, and raise and send nothing of this.
create function pg_temp.old_words() returns text language sql as $$
  select string_agg(p.oid::regprocedure::text, ', ' order by p.proname)
    from pg_proc p
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname !~ '^sample_'
     and p.prosrc ~ '\mCaffe\M|\m[Pp]artner'
     and regexp_replace(p.prosrc, $r$('(?:[^']|'')*')|--[^\n]*$r$, '\1', 'g') ~ '\mCaffe\M|\m[Pp]artner'
$$;
select is(pg_temp.old_words(), null::text, 'no function raises or sends an old word');

-- The check itself: it finds a refusal and a notice, and leaves a comment and names in code alone.
create function private.words_probe() returns text language plpgsql as $f$
begin
  -- The Caffe team's own, at a partner café.
  return 'caffe.visit' || 'not_partner' || 'it''s -- no comment';
end $f$;
select is(pg_temp.old_words(), null::text, 'a comment and a name in code are no text');
create or replace function private.words_probe() returns text language plpgsql as $f$
begin
  -- The team's own.
  raise exception 'ask the Caffe team' using errcode = '42501';
end $f$;
select is(pg_temp.old_words(), 'private.words_probe()', 'a refusal is found');
create or replace function private.words_probe() returns text language sql as $f$
  select 'It''s on -- 2 coffees at partner cafés' -- what a notice says
$f$;
select is(pg_temp.old_words(), 'private.words_probe()', 'a notice is found, also after two dashes');

-- What the refusals say now. The codes are as before.
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('43000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(q text) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    r := sqlstate || ' ' || sqlerrm;
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;

insert into auth.users (id, phone) values (pg_temp.uid(1), '923004300001');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, address, status)
values (true, pg_temp.uid(102), pg_temp.uid(101), 'Lantern Coffee House', extensions.st_point(74.34, 31.51, 4326)::extensions.geography,
  'Gulberg III', '1 Copperfield Road, Gulberg III', 'live');
insert into public.counter_devices (id, cafe_id) values (pg_temp.uid(103), pg_temp.uid(102));

select is(pg_temp.act(format('select public.set_staff_pin(%L, ''4821'')', pg_temp.uid(104))),
  '42501 only the Commotion team can set staff PINs', 'a PIN');
select is(pg_temp.act(format('select count(*) from public.staff_pin_status(%L)', pg_temp.uid(102))),
  '42501 only the Commotion team can see which staff have a PIN', 'who has a PIN');
select is(pg_temp.act(format('select public.revoke_counter_device(%L)', pg_temp.uid(103))),
  '42501 only an owner of this café or the Commotion team can turn off its counter phone', 'the counter phone');
select is(pg_temp.act($$select public.set_home_area('Words Area 1')$$), '22023 no café in this neighbourhood', 'a neighbourhood');
select throws_ok(format('select private.hangout_where(%L, null, null, null)', pg_temp.uid(105)), '22023', 'no such café', 'a hangout''s café');
select throws_ok($$select private.hangout_where(null, 'The old lighthouse', 0, 0)$$, '22023', 'too far from every city with cafés', 'a hangout''s place');

select * from finish();
rollback;
