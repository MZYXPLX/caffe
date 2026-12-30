-- No number about a café moves when one person arrives (docs/contracts/check-in.md). Since check-ins are visits of a
-- café without a card, a count by the minute told everybody, signed out too, that somebody had just come in, also when
-- they had said "Not now" to their friends.
--
-- explore_cafes, and with it explore_map, search_cafes and cafe_page. The fields and their types stay:
--   visits_30_days, popular_place, is_popular   the 30 whole days up to yesterday in Lahore, for orders and check-ins
--                                               alike, and none of the three below 10 visits
--   check_ins_last_hour                         10 for 10 or more ("busy"), else 0: never how many
--
-- Otherwise as in 20270122100000. A text that is not there exactly once stops the migration.
do $$
declare
  c_today constant text := 'date_trunc(''day'', now() at time zone ''Asia/Karachi'') at time zone ''Asia/Karachi''';
  c_function constant regprocedure := 'public.explore_cafes(text, text, uuid[])';
  v_body text := pg_get_functiondef(c_function);
  r record;
begin
  for r in
    select x.was, x.now_is from (values
      ('count(*)::integer as last_30_days' || E'\n      from private.cafe_visits v',
        E'\n           -- Today counts tomorrow.\n'
          || '           (count(*) filter (where v.at < ' || c_today || '))::integer as last_30_days' || E'\n      from private.cafe_visits v'),
      ('where v.at > now() - interval ''30 days'' and v.cafe_id in', 'where v.at >= ' || c_today || ' - interval ''30 days'' and v.cafe_id in'),
      ('         c.last_hour,', '         case when c.last_hour >= 10 then 10 else 0 end,'),
      ('case when c.last_30_days > 0 then c.place end', 'case when c.last_30_days >= 10 then c.place end'),
      ('c.last_30_days > 0 and c.place <= 3', 'c.last_30_days >= 10 and c.place <= 3')
    ) x(was, now_is)
  loop
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', c_function, r.was;
    end if;
    v_body := replace(v_body, r.was, r.now_is);
  end loop;
  execute v_body;
end $$;
