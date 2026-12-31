'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import type { FormState } from '@/lib/validation/form';

const PAGE = '/deleted-accounts';

/** Puts a deleted account back with everything that still fits. */
export async function putBack(accountId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_put_back_account', { p_archive_id: accountId });
  if (error) return { attempt: 1, message: dbErrorMessage(error) };
  revalidatePath(PAGE);
  redirect(`${PAGE}?left=${(data as unknown as { left: number }).left}`);
}
