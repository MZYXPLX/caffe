'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import type { FormState } from '@/lib/validation/form';

/**
 * Turns off a café's counter phone through revoke_counter_device. Its secret is deleted and any
 * open shift ends, so the phone shows the owner set-up message at its next call.
 */
export async function revokeCounter(cafeId: string, deviceId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('revoke_counter_device', { p_counter_device_id: deviceId });
  revalidatePath(`/cafes/${cafeId}`);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
