'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireReviewer, requireReviewerOrAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import type { AdminSupabase } from '@/lib/supabase/server';
import { formValues, type FormState } from '@/lib/validation/form';
import { deleteFiles, parseApproval, parseDecline, type DueFile } from '@/lib/verification';

const PAGE = '/verification';

/** Deletes as the signed-in reviewer. Storage allows only files the server says have to go. */
function removeNow(supabase: AdminSupabase, files: DueFile[]): Promise<number> {
  return deleteFiles(files, {
    remove: async (bucket, paths) => {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      return { error };
    },
    checked: async (ids, error) =>
      supabase.rpc('verification_files_checked', { p_ids: ids, p_error: error }),
  });
}

/** Approves or declines, and deletes the video at once. A file that stays shows on the list page. */
export async function decide(
  tryId: string,
  answer: 'approve' | 'decline',
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireReviewer();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  let decision: { p_approve: boolean; p_woman?: boolean; p_reason?: string; p_note?: string };
  if (answer === 'approve') {
    const parsed = parseApproval(form);
    if (!parsed.ok) return fail({ errors: parsed.errors });
    decision = { p_approve: true, p_woman: parsed.data.woman };
  } else {
    const parsed = parseDecline(form);
    if (!parsed.ok) return fail({ errors: parsed.errors });
    decision = { p_approve: false, p_reason: parsed.data.reason, p_note: parsed.data.note };
  }

  const { data, error } = await supabase.rpc('decide_verification', {
    p_try_id: tryId,
    ...decision,
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  await removeNow(supabase, (data as unknown as { delete: DueFile[] }).delete);
  revalidatePath(PAGE);
  redirect(PAGE);
}

/** Tries every file that should be gone once more. */
export async function deleteAgain(): Promise<FormState> {
  const { supabase } = await requireReviewerOrAdmin();
  const { data, error } = await supabase.rpc('verification_files_to_delete');
  if (error) return { attempt: 1, message: dbErrorMessage(error) };
  const left = await removeNow(supabase, data as unknown as DueFile[]);
  revalidatePath(PAGE);
  return left === 0
    ? { attempt: 1 }
    : { attempt: 1, message: 'Not everything could be deleted. It is tried again on its own.' };
}
