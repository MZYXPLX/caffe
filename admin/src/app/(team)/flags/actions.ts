'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseFlagAnswer } from '@/lib/flags';
import { formValues, type FormState } from '@/lib/validation/form';

/** Dismisses a flag or marks it as dealt with, and keeps the note, as the signed-in admin. */
export async function answerFlag(
  flagId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseFlagAnswer(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase.rpc('team_answer_flag', {
    p_flag_id: flagId,
    p_answer: parsed.data.answer,
    p_note: parsed.data.note,
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath('/flags');
  return { attempt: prev.attempt + 1 };
}
