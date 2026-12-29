-- "Export my data" (7.3) also has the missing cafés a person named: name, area (null when they gave none) and at, the
-- last time they named it. The rest of my_data stays as 20270120100000_card_requests.sql left it. A text that is not
-- there exactly once stops the migration.
do $$
declare
  v_mark constant text := '''communities'', (select';
  v_adds constant text := '''missing_cafes'', (select coalesce(jsonb_agg(jsonb_build_object(''name'', m.name, ''area'', m.area, ''at'', m.asked_at)'
    || ' order by m.asked_at, m.name), ''[]'')'
    || E'\n                         from private.missing_cafe_asks m where m.user_id = v_user),'
    || E'\n      ';
  v_body constant text := pg_get_functiondef('public.my_data'::regproc);
begin
  if array_length(string_to_array(v_body, v_mark), 1) <> 2 then
    raise exception 'my_data does not have "%" exactly once', v_mark;
  end if;
  execute replace(v_body, v_mark, v_adds || v_mark);
end $$;
