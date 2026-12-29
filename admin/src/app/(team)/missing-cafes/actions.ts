'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseAnswer } from '@/lib/missingCafes';
import { formValues, type FormState } from '@/lib/validation/form';

/** Takes a name off the list: the café was added, or it is not a café. */
export async function answerMissingCafe(
  key: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });
  const parsed = parseAnswer(form);
  if (!parsed.ok) return fail(parsed.state);

  const { error } = await supabase.rpc('team_answer_missing_cafe', {
    p_key: key,
    p_answer: parsed.data.answer,
    ...(parsed.data.cafeId ? { p_cafe_id: parsed.data.cafeId } : {}),
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath('/missing-cafes');
  return { attempt: prev.attempt + 1 };
}

/** Takes an answer back, so the name is on the list again. */
export async function reopenMissingCafe(key: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_answer_missing_cafe', {
    p_key: key,
    p_answer: 'open',
  });
  if (error) return { attempt: 1, message: dbErrorMessage(error) };
  revalidatePath('/missing-cafes');
  return { attempt: 1 };
}
