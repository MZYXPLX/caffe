'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import {
  linkErrorMessage,
  linkPlace,
  parseLinkForm,
  type LinkFormState,
  type LinkTarget,
  type MadeLink,
} from '@/lib/roleLinks';
import { formValues, type FormState } from '@/lib/validation/form';

function refresh(target: LinkTarget) {
  if (target.kind === 'team') revalidatePath('/team');
  else if (target.kind === 'community') revalidatePath(`/communities/${target.communityId}`);
  else revalidatePath(`/cafes/${target.cafeId}`);
}

/** Makes a one-time link. The answer is the only time the code can be read. */
export async function makeRoleLink(
  target: LinkTarget,
  prev: LinkFormState,
  form: FormData,
): Promise<LinkFormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): LinkFormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseLinkForm(form, target.kind);
  if (!parsed.ok) return fail({ errors: parsed.errors });
  const { data, error } = await supabase.rpc('team_make_role_link', {
    p_role: parsed.data.role,
    p_name: parsed.data.name,
    ...linkPlace(target),
  });
  if (error) return fail({ message: linkErrorMessage(error) });

  refresh(target);
  return { attempt: prev.attempt + 1, link: data as unknown as MadeLink };
}

export async function withdrawRoleLink(target: LinkTarget, linkId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_withdraw_role_link', { p_link_id: linkId });
  refresh(target);
  return error ? { attempt: 1, message: linkErrorMessage(error) } : { attempt: 1 };
}
