'use server';

import type { Json } from '@db/types';
import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { failed, formValues, text, type FormState } from '@/lib/validation/form';
import { parseHoursFields } from '@/lib/validation/hours';

/** Saves the hours shown for every café whose own are not known. */
export async function saveGeneralHours(prev: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const state: FormState = { attempt: prev.attempt + 1, values: formValues(form) };

  const { hours, errors } = parseHoursFields((name) => text(form, name));
  if (failed(errors)) return { ...state, errors };
  if (Object.keys(hours).length === 0) {
    return { ...state, message: 'Give at least one day its hours.' };
  }

  const { error } = await supabase.rpc('team_set_general_hours', { p_hours: hours as Json });
  if (error) return { ...state, message: dbErrorMessage(error) };
  revalidatePath('/cafes/hours');
  return { ...state, notice: 'General opening hours saved. The app shows them from now on.' };
}
