'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import {
  ALREADY_DELETED,
  NOT_FOUND,
  NOTE_NAMES,
  parseDeletionForm,
  parseFindForm,
  type FoundAccount,
} from '@/lib/validation/deletion';
import { formValues, text, type FormState } from '@/lib/validation/form';

export type FindState = FormState & { account?: FoundAccount; phone?: string };
export type DeleteState = FormState & { step: 'details' | 'confirm' | 'done' };

/** Finds a person by mobile number. A form post, so that the number is in no address or history. */
export async function findAccount(prev: FindState, form: FormData): Promise<FindState> {
  const { supabase } = await requireAdmin();
  const base = { attempt: prev.attempt + 1, values: formValues(form) };

  const parsed = parseFindForm(form);
  if (!parsed.ok) return { ...base, errors: parsed.errors };

  const { data, error } = await supabase.rpc('team_find_account', { p_phone: parsed.data.phone });
  if (error) return { ...base, message: dbErrorMessage(error) };
  const account = data as unknown as FoundAccount | null;
  if (!account) return { ...base, errors: { phone: NOT_FOUND } };
  return { ...base, account, phone: parsed.data.phone };
}

/** The details, then the confirm step, then the deletion. The button pressed says which. */
export async function deleteAccount(
  userId: string,
  prev: DeleteState,
  form: FormData,
): Promise<DeleteState> {
  const { supabase } = await requireAdmin();
  const base = { attempt: prev.attempt + 1, values: formValues(form) };
  const pressed = text(form, 'step');

  const parsed = parseDeletionForm(form);
  if (!parsed.ok) return { ...base, step: 'details', errors: parsed.errors };
  if (pressed === 'back') return { ...base, step: 'details' };
  if (pressed !== 'delete') return { ...base, step: 'confirm' };
  if (text(form, 'checked') !== 'yes') {
    return {
      ...base,
      step: 'confirm',
      errors: { checked: 'Check where the request came from, then tick this box.' },
    };
  }

  const { error } = await supabase.rpc('team_delete_account', {
    p_user_id: userId,
    p_source: parsed.data.source,
    p_note: parsed.data.note,
  });
  if (error?.details === 'note_names') {
    return { ...base, step: 'details', errors: { note: NOTE_NAMES } };
  }
  if (error) {
    const message = error.details === 'not_found' ? ALREADY_DELETED : dbErrorMessage(error);
    return { ...base, step: 'confirm', message };
  }

  revalidatePath('/accounts/delete');
  return { attempt: base.attempt, step: 'done' };
}
