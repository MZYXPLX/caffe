-- The refusals and the one notice that still said "Caffe team" or "partner café". The app is called Commotion (D1), and
-- every café is on the map, with a punch card or without (D147). Codes and details stay: phones and the admin read those,
-- never the English. XP comes from drinks at cafés with a punch card, so that notice says so.
do $$
declare
  r record;
  v_name text;
  v_body text;
begin
  for r in
    select * from (values
      (1, 'public.set_staff_pin', 'only the Caffe team can set staff PINs', 'only the Commotion team can set staff PINs'),
      (2, 'public.staff_pin_status', 'only the Caffe team can see which staff have a PIN', 'only the Commotion team can see which staff have a PIN'),
      (3, 'public.revoke_counter_device', 'or the Caffe team can turn off its counter phone', 'or the Commotion team can turn off its counter phone'),
      (4, 'public.set_home_area', 'no partner café in this neighbourhood', 'no café in this neighbourhood'),
      (5, 'private.hangout_where', 'no such partner café', 'no such café'),
      (6, 'private.hangout_where', 'too far from every city with partner cafés', 'too far from every city with cafés'),
      (7, 'private.tell_season_ending', ' 1 coffee at a partner café would move you up.', ' 1 coffee at a café with a punch card would move you up.'),
      (8, 'private.tell_season_ending', ' coffees at partner cafés would move you up.', ' coffees at cafés with a punch card would move you up.')
    ) v(n, f, was, becomes) order by v.n
  loop
    -- The parts of one function go in together.
    if r.f is distinct from v_name then
      if v_name is not null then
        execute v_body;
      end if;
      v_name := r.f;
      v_body := pg_get_functiondef(r.f::regproc);
    end if;
    if array_length(string_to_array(v_body, r.was), 1) is distinct from 2 then
      raise exception '% does not have part % exactly once', r.f, r.n;
    end if;
    v_body := replace(v_body, r.was, r.becomes);
  end loop;
  execute v_body;
end $$;
