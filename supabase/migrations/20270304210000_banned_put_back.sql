-- A ban gives up a person's places at events to come, and it reaches an account deleted in the last 30 days too
-- (docs/contracts/erase-and-ban.md). So when the team puts such an account back while the ban stands, those places stay
-- free, and are counted with what did not come back. Once the ban was lifted they come back as before.
do $$
declare
  c_was constant text := $q$    if r.status = 'going'
       and exists (select 1 from public.events e where e.id = r.event_id and e.status = 'confirmed'
$q$;
  v_body text := pg_get_functiondef('private.restore_account'::regproc);
begin
  if array_length(string_to_array(v_body, c_was), 1) is distinct from 2 then
    raise exception 'restore_account does not have the lines exactly once';
  end if;
  execute replace(v_body, c_was, $q$    if private.is_banned(a.user_id)
       and exists (select 1 from public.events e where e.id = r.event_id and e.starts_at > now()) then
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('table', 'public.event_rsvps',
        'why', 'the person is banned', 'key', jsonb_build_object('event_id', r.event_id, 'user_id', r.user_id)));
    els$q$ || ltrim(c_was));
end $$;
