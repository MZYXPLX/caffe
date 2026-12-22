'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseChallengeForm } from '@/lib/validation/challenge';
import { formValues, type FormState } from '@/lib/validation/form';

/** Creates a challenge through create_challenge, as the signed-in admin. */
export async function createChallenge(prev: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseChallengeForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase.rpc('create_challenge', parsed.data);
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath('/challenges');
  redirect('/challenges');
}

/** Turns a challenge on or off. People who finished it keep their XP either way. */
export async function setChallengeActive(id: string, active: boolean): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('set_challenge_active', {
    p_challenge_id: id,
    p_active: active,
  });
  revalidatePath('/challenges');
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
