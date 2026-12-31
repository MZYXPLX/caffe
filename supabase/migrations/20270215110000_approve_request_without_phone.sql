-- A community request can be approved again. The sender became its organiser through team_add_organiser, which looks
-- for a phone number and refuses while phone codes are switched off (D120). Whoever signs in with Google or Apple has no
-- number, so no request could be approved. The request knows who sent it: that is enough. Rights stay as they were.
create or replace function public.team_approve_community_request(
  p_request_id uuid, p_slug text, p_kind text, p_tag text, p_area text, p_often text, p_about text,
  p_whatsapp text, p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request private.community_requests;
  v_community uuid;
begin
  perform private.require_team();
  -- Two requests with the same name are approved one after the other.
  perform pg_advisory_xact_lock(hashtext('caffe.community_name'));
  v_request := private.waiting_request(p_request_id);
  if private.community_name_taken(v_request.name) then
    perform private.refuse_event('23505', 'name_taken', 'a community already has this name');
  end if;

  insert into public.communities (name, slug, kind, tag, area, often, about, whatsapp)
  values (v_request.name, p_slug, p_kind, p_tag, p_area, p_often, coalesce(p_about, ''),
          nullif(btrim(p_whatsapp), ''))
  returning id into v_community;
  insert into public.community_roles (community_id, user_id, role, display_name)
  values (v_community, v_request.user_id, 'organiser', btrim(p_display_name));
  insert into public.community_members (community_id, user_id)
  values (v_community, v_request.user_id)
  on conflict do nothing;

  update private.community_requests q
     set status = 'approved', answered_at = now(), answered_by = (select auth.uid()),
         community_id = v_community
   where q.id = v_request.id;
  return v_community;
end;
$$;
