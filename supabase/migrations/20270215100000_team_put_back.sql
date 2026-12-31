-- Putting a deleted account back, in the admin instead of the SQL editor (docs/contracts/erase-and-ban.md, "For the team").
-- private.restore_account does the work and refuses, as before.

create function public.team_deleted_accounts(p_search text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := private.plain_words(p_search);
begin
  perform private.require_team();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', x.id, 'name', x.name, 'since', x.since, 'deleted_at', x.archived_at, 'erase_after', x.erase_after,
             'banned', private.is_banned(x.user_id)) order by x.archived_at desc, x.id), '[]'::jsonb)
      from (
        select a.id, a.user_id, a.archived_at, a.erase_after, u.line ->> 'created_at' as since,
               nullif(btrim(u.line ->> 'display_name'), '') as name
          from private.archived_accounts a
         cross join lateral (select a.data -> 'public.users' -> 0 as line) u
         where a.restored_at is null and a.erased_at is null and a.erase_after > now()
           and position(v_search in private.plain_words(coalesce(u.line ->> 'display_name', ''))) > 0
         order by a.archived_at desc, a.id limit 50
      ) x);
end;
$$;

-- How many things could not come back, such as a place at an event that is full by now.
create function public.team_put_back_account(p_archive_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_team();
  -- As in the SQL editor, with nobody signed in: what comes back is not this member's own doing.
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object('left', jsonb_array_length(private.restore_account(p_archive_id)));
end;
$$;

revoke all on function public.team_deleted_accounts(text), public.team_put_back_account(uuid) from public, anon, authenticated;
grant execute on function public.team_deleted_accounts(text), public.team_put_back_account(uuid) to authenticated, service_role;
