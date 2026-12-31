-- The two private buckets: who may add, look at and delete a file, asked the way the storage service asks.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.my(n integer) returns jsonb language sql as $$
  select pg_temp.act(n, 'select public.my_verification()')::jsonb
$$;
create function pg_temp.start(n integer) returns text language sql as $$
  select pg_temp.act(n, 'select public.start_verification()')
$$;
create function pg_temp.try_in(n integer, p_state text) returns uuid language sql as $$
  select t.id from private.verification_tries t where t.user_id = pg_temp.uid(n) and t.state = p_state
$$;
create function pg_temp.path(p_try uuid, p_what text) returns text language sql as $$
  select t.user_id || '/' || t.id || '/' || p_what from private.verification_tries t where t.id = p_try
$$;
-- The storage service puts the file there; only its row counts here.
create function pg_temp.put(p_try uuid, p_what text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('verification-' || p_what || 's', pg_temp.path(p_try, p_what))
$$;
create function pg_temp.send(n integer, p_try uuid, p_woman boolean default true, p_seconds numeric default 8.4)
returns text language sql as $$
  select pg_temp.act(n, format('select public.send_verification(%L, %L, %L)', p_try, p_woman, p_seconds))
$$;
-- A whole request, up to waiting. Its id.
create function pg_temp.request(n integer, p_woman boolean default true) returns uuid language plpgsql as $$
declare
  v_try uuid;
begin
  perform pg_temp.start(n);
  v_try := pg_temp.try_in(n, 'open');
  perform pg_temp.put(v_try, 'video'), pg_temp.put(v_try, 'picture');
  perform pg_temp.send(n, v_try, p_woman);
  return v_try;
end $$;
-- As if everything of this person had happened that much earlier.
create function pg_temp.age(n integer, p_by interval) returns void language sql as $$
  update private.verification_tries t
     set started_at = t.started_at - p_by, expires_at = t.expires_at - p_by, sent_at = t.sent_at - p_by, decided_at = t.decided_at - p_by
   where t.user_id = pg_temp.uid(n)
$$;
create function pg_temp.told(n integer, p_title text) returns bigint language sql as $$
  select count(*) from public.notifications x where x.user_id = pg_temp.uid(n) and x.title = p_title
$$;
-- What is on the list, as "video 1" for person 1.
create function pg_temp.listed() returns text language sql as $$
  select coalesce(string_agg(split_part(d.path, '/', 3) || ' ' || right(split_part(d.path, '/', 1), 3)::integer, ', '
                             order by split_part(d.path, '/', 1), split_part(d.path, '/', 3), d.id), '')
    from private.verification_deletions d
$$;
-- As the storage service, once it deleted a file. It refuses a delete by hand unless it is told so.
create function pg_temp.gone(p_path text) returns void language plpgsql as $$
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects o where o.name = p_path;
end $$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '923100000' || lpad(n::text, 3, '0') from generate_series(1, 9) n;
insert into private.verification_reviewers (user_id, scope) values (pg_temp.uid(7), 'women'), (pg_temp.uid(8), 'all');
insert into public.admins (user_id) values (pg_temp.uid(9));

-- 'done', also when it found nothing to change, or the refusal.
create function pg_temp.does(n integer, q text, p_doing text default '') returns text language plpgsql as $$
declare
  r text := 'done';
begin
  perform set_config('storage.operation', p_doing, true);
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q;
  exception when others then
    r := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('storage.operation', '', true);
  return r;
end $$;
create function pg_temp.puts(n integer, p_bucket text, p_name text, p_doing text default 'storage.object.upload') returns text language sql as $$
  select pg_temp.does(n, format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'verification-' || p_bucket, p_name), p_doing)
$$;
-- 1 when person n can make a link to this file.
create function pg_temp.sees(n integer, p_name text, p_doing text default 'storage.object.sign') returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('storage.operation', p_doing, true);
  r := pg_temp.act(n, format('select count(*) from storage.objects o where o.name = %L', p_name));
  perform set_config('storage.operation', '', true);
  return r;
end $$;
create function pg_temp.deletes(n integer, p_name text) returns text language plpgsql as $$
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  perform pg_temp.does(n, format('delete from storage.objects where name = %L', p_name), 'storage.object.delete_many');
  return (select count(*) from storage.objects o where o.name = p_name);
end $$;

select is((select string_agg(format('%s %s %s %s', b.id, b.public, b.file_size_limit, b.allowed_mime_types), ' | ' order by b.id) from storage.buckets b where b.id like 'verification%'),
  'verification-pictures f 5242880 {image/jpeg,image/png,image/webp} | verification-videos f 20971520 {video/mp4,video/quicktime}', 'both private, with a size and types');
select is((select string_agg(p.cmd || ' ' || p.roles::text, ', ' order by p.cmd) from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname like 'verification:%'),
  'DELETE {authenticated}, INSERT {authenticated}, SELECT {authenticated}', 'nothing lets a client change a file');

-- Adding ------------------------------------------------------------------------
select pg_temp.start(1), pg_temp.start(2);
create temp table f as select pg_temp.path(pg_temp.try_in(1, 'open'), 'video') as video, pg_temp.path(pg_temp.try_in(1, 'open'), 'picture') as picture,
  pg_temp.path(pg_temp.try_in(2, 'open'), 'video') as other;
grant select on f to authenticated, anon;
select is(pg_temp.puts(0, 'videos', (select video from f)) || ' ' || pg_temp.puts(2, 'videos', (select video from f)), '42501 42501', 'not signed out, and not for another person');
select is(pg_temp.puts(1, 'videos', (select picture from f)) || ' ' || pg_temp.puts(1, 'pictures', (select video from f)) || ' '
  || pg_temp.puts(1, 'videos', (select video || '2' from f)) || ' ' || pg_temp.puts(1, 'videos', pg_temp.uid(1) || '/' || pg_temp.uid(50) || '/video'),
  '42501 42501 42501 42501', 'only at the path that was given');
select is(pg_temp.puts(1, 'videos', (select video from f), 'storage.object.sign_upload_url') || ' ' || pg_temp.puts(1, 'videos', (select video from f), 'storage.object.copy'),
  '42501 42501', 'no link that outlives the try, and no copy');
select is(pg_temp.puts(1, 'videos', (select video from f)) || ' ' || pg_temp.puts(1, 'pictures', (select picture from f)), 'done done', 'the two files');
select is(pg_temp.puts(1, 'videos', (select video from f)), '23505', 'once');
select is(pg_temp.does(1, 'update storage.objects set metadata = ''{}'''), 'done', 'a change is asked for');
select is((select count(*) from storage.objects o, f where o.name in (f.video, f.picture) and o.metadata is null), 2::bigint, 'and nothing changes');
select is(pg_temp.deletes(1, (select video from f)), '1', 'nor can the person delete');
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(2), 'An example');
select is(pg_temp.puts(2, 'videos', (select other from f)), '42501', 'not while suspended');
delete from private.people_suspensions;
update private.verification_tries set expires_at = now() where user_id = pg_temp.uid(2);
select is(pg_temp.puts(2, 'videos', (select other from f)), '42501', 'not after the turns ran out');

-- Looking -----------------------------------------------------------------------
select is(pg_temp.sees(1, (select picture from f)) || pg_temp.sees(1, (select video from f)) || pg_temp.sees(8, (select picture from f)), '100', 'before it is sent only the person sees the picture');
select pg_temp.send(1, pg_temp.try_in(1, 'open'));
select is(pg_temp.puts(1, 'videos', (select video from f)), '42501', 'nothing more once it is sent');
select is(pg_temp.sees(8, (select picture from f)) || pg_temp.sees(7, (select picture from f)) || pg_temp.sees(9, (select picture from f)) || pg_temp.sees(3, (select picture from f)),
  '1100', 'then the reviewers do, and an admin who is not one does not');
select is(pg_temp.sees(8, (select video from f)), '0', 'no video before it is written down who looks');
select is(pg_temp.act(8, format('select public.open_verification_video(%L)', pg_temp.try_in(1, 'waiting')))::jsonb, (select jsonb_build_object('bucket', 'verification-videos', 'path', video) from f), 'a reviewer opens it');
select is(pg_temp.sees(8, (select video from f)) || pg_temp.sees(7, (select video from f)) || pg_temp.sees(9, (select video from f)) || pg_temp.sees(1, (select video from f)) || pg_temp.sees(0, (select video from f)),
  '10000', 'and only that reviewer gets a link');
select is(pg_temp.sees(8, (select video from f), 'storage.object.list') || pg_temp.sees(8, (select picture from f), 'storage.object.list_v2') || pg_temp.sees(1, (select picture from f), 'storage.object.list'),
  '000', 'nobody lists');
update private.verification_views set viewed_at = now() - interval '2 minutes';
select is(pg_temp.sees(8, (select video from f)), '0', 'two minutes later it has to be opened again');
select pg_temp.act(8, format('select public.open_verification_video(%L)', pg_temp.try_in(1, 'waiting')));

-- Deleting ----------------------------------------------------------------------
select is(pg_temp.deletes(8, (select video from f)) || pg_temp.deletes(9, (select video from f)), '11', 'nobody deletes a file that is needed');
select private.record_verification(pg_temp.try_in(1, 'waiting'), true, true, null, '', 'team', pg_temp.uid(8));
select is(pg_temp.sees(8, (select video from f)), '0', 'after the decision nobody sees the video');
select is(pg_temp.listed(), 'video 1', 'it has to go, and the picture stays');
select is(pg_temp.deletes(1, (select video from f)) || pg_temp.deletes(3, (select video from f)) || pg_temp.deletes(8, (select picture from f)), '111', 'only what has to go, and not by just anybody');
select is(pg_temp.deletes(8, (select video from f)), '0', 'the reviewer deletes it');

select is(pg_temp.sees(1, (select picture from f)) || pg_temp.sees(3, (select picture from f)) || pg_temp.sees(0, (select picture from f)), '100', 'an approved picture opens for nobody who only has its path');
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(3));
select is(pg_temp.sees(3, (select picture from f)), '1', 'for a friend it does');
insert into private.page_settings (user_id, visibility) values (pg_temp.uid(1), 'private');
select is(pg_temp.sees(3, (select picture from f)), '0', 'not once the page is private');
delete from private.page_settings;
delete from private.friends;
select is(pg_temp.sees(3, (select picture from f)), '0', 'nor for a friend who was removed, who still has the path');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(60), 'Door Brand', 6, 'One free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
values (pg_temp.uid(61), pg_temp.uid(60), 'Door Café', extensions.st_point(31, 31, 4326)::extensions.geography, 'Door Area', 'Doorville', 'live', true);
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(62), 'Door Readers', 'door-readers-101', 'Book circle', 'Books', 'Door Area', 'Every week');
insert into public.community_roles (community_id, user_id, display_name) values (pg_temp.uid(62), pg_temp.uid(3), 'Host');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.uid(63), pg_temp.uid(62), pg_temp.uid(61), 'Evening', now() + interval '1 day', now() + interval '26 hours', 20, 'confirmed');
select is(pg_temp.sees(3, (select picture from f)), '0', 'a host has nothing to do with somebody who is not coming');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.uid(63), pg_temp.uid(1), 'going');
select is(pg_temp.sees(3, (select picture from f)) || pg_temp.sees(4, (select picture from f)), '00', 'with a place at their event tomorrow the host has no use for it yet');
update public.events set starts_at = now() + interval '20 minutes', ends_at = now() + interval '2 hours' where id = pg_temp.uid(63);
select is(pg_temp.sees(3, (select picture from f)) || pg_temp.sees(4, (select picture from f)), '10', 'at the door the host has it, and nobody else');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(1), pg_temp.uid(3));
select is(pg_temp.sees(3, (select picture from f)), '0', 'not after a block');
delete from auth.users where id = pg_temp.uid(1);
select is(pg_temp.sees(1, (select picture from f)) || pg_temp.sees(4, (select picture from f)) || pg_temp.sees(8, (select picture from f)), '000', 'and for nobody once the person has left');

select * from finish();
rollback;
