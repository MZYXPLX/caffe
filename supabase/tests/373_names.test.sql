-- The name a person types for themselves or for a community they ask for (20270220130000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('37300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- Person 1 saves this name in the app: what is there afterwards, or the refusal.
create function pg_temp.name(p_name text) returns text language sql as $$
  select pg_temp.act(1, format('update public.users set display_name = %L where id = %L returning display_name', p_name, pg_temp.uid(1)))
$$;
insert into auth.users (id, phone) select pg_temp.uid(n), '92300373' || lpad(n::text, 4, '0') from generate_series(1, 4) n;
insert into private.blocked_words (word) values ('zzbadword') on conflict do nothing;

-- Real names are saved as they are typed.
select is(pg_temp.name(x), x, 'a name: ' || x) from unnest(array['Ali', 'Bo', 'Al', 'Ayesha Khan', 'Muhammad Bilal', 'Noor ul Ain', 'Syed M. Adnan',
  'Adnan Amin', 'Nadir Admani', 'Admi Nadir', 'Rabia-tul-Basri', 'Anne-Marie', 'Zoë', 'Siobhán O''Brien', 'Dominic', 'Supriya', 'Comm Otto',
  'Ayesha K 99', 'Zain (Z)', 'Muhammad Hassan bin Mohiuddin Siddiqui', 'محمد علی', 'عائشہ خان', 'نور', 'کمال شان', 'Мария Иванова',
  U&'\0645\06CC\200C\0631']) x;

-- What reads as the Commotion team, as the whole name or in front of one.
select is(pg_temp.name(x), 'CF073 words', 'not a name: ' || x) from unnest(array['Commotion', 'commotion', 'COMMOTION', 'Commotion team', 'The Commotion team',
  'Team Commotion', 'Ali from Commotion', 'C o m m o t i o n', 'C.o.m.m.o.t.i.o.n', 'C0mm0t10n', 'Commotlon', 'Comotion', 'Cornrnotion', 'Commotion123', 'Cömmotiön',
  'TheCommotionTeam', 'Соmmоtіоn', 'КОММОТІОN', 'ⒸⓄⓂⓂⓄⓉⒾⓄⓃ', 'ᴄᴏᴍᴍᴏᴛɪᴏɴ', '𝐂𝐨𝐦𝐦𝐨𝐭𝐢𝐨𝐧', U&'Com\200Bmotion', U&'Commo\200Dtion', 'کموشن ٹیم',
  'admin', 'Admin Ali', 'A d m i n', '4dm1n', 'Admin1', 'Administrator', 'Аdmin', 'The admin', 'support', 'Support team', 'Supp0rt', 'S-u-p-p-o-r-t',
  'Customer support', 'Support 24', 'ایڈمن', 'zzbadword', 'Ali Zzbadword']) x;

-- No number and no link, as in an answer on the page.
select is(pg_temp.name(x), 'CF074 contact', 'not a name: ' || x) from unnest(array['Call 03001234567', '0300 1234567', '0300-1234567 Ali', '+92 300 1234567',
  '٠٣٠٠١٢٣٤٥٦٧', '０３００１２３４５６７', 'wa.me/923', 'www.example', 'example.com', 'Ali insta.com/ali', U&'0300\200B1234567']) x;

-- One line, without the signs that turn writing round or cannot be seen.
select is(pg_temp.name(E'  Ali \n\n Khan\t'), 'Ali Khan', 'on one line');
select is(pg_temp.name(U&'\202EAli\202C Kh\200Ban\FEFF'), 'Ali Khan', 'without the signs that cannot be seen');
select is(pg_temp.name(U&'\200B\202E'), null, 'nothing but such signs is no name');

-- A name from before stays, also when something else is saved.
update public.users set display_name = 'Commotion fan' where id = pg_temp.uid(2);
select is(pg_temp.act(2, format('update public.users set display_name = ''Commotion fan'', show_name = false where id = %L returning display_name', pg_temp.uid(2))), 'Commotion fan', 'a name from before is not looked at again');
select is(pg_temp.act(2, format('update public.users set display_name = ''Commotion fans'' where id = %L returning display_name', pg_temp.uid(2))), 'CF073 words', 'a new one is');

-- The end of signing up: a name of Google or Apple that would be refused is left out, and the app asks for one.
create function pg_temp.sign_up(p_apple text, p_full text, p_name text default null) returns text language plpgsql as $$
declare
  r text;
begin
  update public.users set display_name = null where id = pg_temp.uid(3);
  update auth.users set raw_user_meta_data = jsonb_strip_nulls(jsonb_build_object('full_name', p_full, 'name', p_name)) where id = pg_temp.uid(3);
  r := pg_temp.act(3, format('select public.finish_sign_up(%L, true, %L)', private.app_terms_version(), p_apple));
  return case when r like '{%' then coalesce(r::jsonb ->> 'name', 'asks for one') || case when (r::jsonb ->> 'finished')::boolean then '' else ', not finished' end else r end;
end $$;
select is(pg_temp.sign_up(null, 'Ayesha Khan'), 'Ayesha Khan', 'a name of Google is there');
select is(pg_temp.sign_up(null, null), 'asks for one', 'without a name the app asks for one');
select is(pg_temp.sign_up(null, 'Commotion team'), 'asks for one', 'as with one that reads as the team');
select is(pg_temp.sign_up('Admin', 'Commotion', '0300 1234567'), 'asks for one', 'or three that would be refused');
select is(pg_temp.sign_up('Support', 'wa.me/92300', 'Bilal Raza'), 'Bilal Raza', 'the first one that is fine is taken');
select is(pg_temp.sign_up(E'Sana\n\u202e Tariq', 'Other Name'), 'Sana Tariq', 'on one line too');
select is(pg_temp.sign_up(null, repeat('Long ', 11) || 'Lastname'), 'Long Long Long Long Long Long Long Long Long Long Long Lastn', 'cut at 60');
select is(pg_temp.name('Hina Malik'), 'Hina Malik', 'the answer to the question is saved');

-- A community somebody asks for.
create function pg_temp.ask(p_name text) returns text language sql as $$
  select case when r like '{%' then 'sent' else r end
    from pg_temp.act(4, format('select public.submit_community_request(%L, ''Running'', ''We run and have breakfast.'', ''instagram.com/example'', ''10 to 20'', ''Every week'')', p_name)) r
$$;
select is(pg_temp.ask(x), 'CF073 words', 'not a community: ' || x) from unnest(array['Commotion Lahore', 'Readers of Commotion', 'C0mm0t10n', 'کموشن لاہور', 'Zzbadword readers']) x;
select is(pg_temp.ask('Runners 0300 1234567'), 'CF074 contact', 'and has no number in its name');
-- One request at a time, so each goes before the next.
create function pg_temp.ask_alone(p_name text) returns text language plpgsql as $$
declare
  r text := pg_temp.ask(p_name);
begin
  delete from private.community_requests q where q.user_id = pg_temp.uid(4);
  delete from private.chat_counts c where c.user_id = pg_temp.uid(4);
  return r;
end $$;
select is(pg_temp.ask_alone(x), 'sent', 'a community: ' || x)
  from unnest(array['Locomotion run crew', 'Support circle', 'Support', 'The support team', 'Team Lahore', 'Admin circle', 'سپورٹ سرکل']) x;

select is((select string_agg(p.proname, ', ' order by p.proname) from pg_catalog.pg_proc p join pg_catalog.pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'private' and p.proname in ('clean_name', 'plain_letters', 'name_refusal', 'check_name')
              and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), null, 'the app does not call the new functions');
select * from finish();
rollback;
