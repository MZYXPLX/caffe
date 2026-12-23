'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import {
  parseCommunityForm,
  parseOrganiserForm,
  type CommunityRoleValue,
} from '@/lib/validation/community';
import { formValues, type FormState } from '@/lib/validation/form';

function refresh(communityId: string) {
  revalidatePath('/communities');
  revalidatePath(`/communities/${communityId}`);
}

/** Creates a community (communityId null) or saves changes to one. Runs as the signed-in admin. */
export async function saveCommunity(
  communityId: string | null,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseCommunityForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { data, error } = communityId
    ? await supabase
        .from('communities')
        .update(parsed.data)
        .eq('id', communityId)
        .select('id')
        .single()
    : await supabase.from('communities').insert(parsed.data).select('id').single();
  if (error) return fail({ message: dbErrorMessage(error) });

  refresh(data.id);
  if (!communityId) redirect(`/communities/${data.id}`);
  return { attempt: prev.attempt + 1, notice: 'Changes saved.' };
}

/** Hides a community and cancels its coming events, in one transaction. Nothing is deleted. */
export async function hideCommunity(communityId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_hide_community', { p_community_id: communityId });
  refresh(communityId);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

/** Shows a hidden community again. The events that were cancelled stay cancelled. */
export async function showCommunity(communityId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_show_community', { p_community_id: communityId });
  refresh(communityId);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

/** Adds an organiser or co-host by mobile number. They become a member too. */
export async function addOrganiser(
  communityId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseOrganiserForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase.rpc('team_add_organiser', {
    p_community_id: communityId,
    p_phone: parsed.data.phone,
    p_role: parsed.data.role,
    p_display_name: parsed.data.display_name,
  });
  if (error) {
    const message = dbErrorMessage(error);
    return fail(error.details === 'no_account' ? { errors: { phone: message } } : { message });
  }

  refresh(communityId);
  return { attempt: prev.attempt + 1, notice: `${parsed.data.display_name} added.` };
}

export async function setOrganiserRole(
  communityId: string,
  userId: string,
  role: CommunityRoleValue,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from('community_roles')
    .update({ role })
    .eq('community_id', communityId)
    .eq('user_id', userId)
    .select('user_id')
    .single();
  refresh(communityId);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

/** lastOk: the page has warned that nobody will be left to run the community. */
export async function removeOrganiser(
  communityId: string,
  userId: string,
  lastOk: boolean,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_remove_organiser', {
    p_community_id: communityId,
    p_user_id: userId,
    p_last_ok: lastOk,
  });
  refresh(communityId);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
