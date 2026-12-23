'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { parseApprovalForm, parseDeclineForm } from '@/lib/communityRequests';
import { dbErrorMessage } from '@/lib/dbErrors';
import { formValues, type FormState } from '@/lib/validation/form';

/** Creates the community with the sender as its first organiser. The name stays the request's. */
export async function approveRequest(
  requestId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseApprovalForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { data: communityId, error } = await supabase.rpc('team_approve_community_request', {
    p_request_id: requestId,
    p_slug: parsed.data.slug,
    p_kind: parsed.data.kind,
    p_tag: parsed.data.tag,
    p_area: parsed.data.area,
    p_often: parsed.data.often,
    p_about: parsed.data.about,
    p_whatsapp: parsed.data.whatsapp ?? '',
    p_display_name: parsed.data.display_name,
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath('/community-requests');
  revalidatePath('/communities');
  redirect(`/communities/${communityId}`);
}

/** Undoes "it broke the rules": the sender can ask again. The answer itself stays. */
export async function allowRequest(requestId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_allow_community_request', { p_request_id: requestId });
  revalidatePath('/community-requests');
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

export async function declineRequest(
  requestId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseDeclineForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase.rpc('team_decline_community_request', {
    p_request_id: requestId,
    p_reason: parsed.data.reason,
    p_broke_rules: parsed.data.broke_rules,
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath('/community-requests');
  redirect('/community-requests');
}
