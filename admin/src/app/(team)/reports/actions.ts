'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import type { FormState } from '@/lib/validation/form';

/** Keeps the review and answers the reports that were on screen, as the signed-in admin. */
export async function dismissReports(reportIds: string[]): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_dismiss_reports', { p_report_ids: reportIds });
  revalidatePath('/reports');
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

/** Removes the review for good and answers every open report on it, in one transaction. */
export async function removeReview(reviewId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_remove_review', { p_review_id: reviewId });
  revalidatePath('/reports');
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
