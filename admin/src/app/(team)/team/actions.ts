'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import type { FormState } from '@/lib/validation/form';

/** The server keeps who did it, and refuses the last member. */
export async function removeMember(personId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_remove_member', { p_person_id: personId });
  if (error) return { attempt: 1, message: dbErrorMessage(error) };
  revalidatePath('/team');
  return { attempt: 1 };
}

export async function removeReviewer(personId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_remove_reviewer', { p_person_id: personId });
  if (error) return { attempt: 1, message: dbErrorMessage(error) };
  revalidatePath('/team');
  return { attempt: 1 };
}
