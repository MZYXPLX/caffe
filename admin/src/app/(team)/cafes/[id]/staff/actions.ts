'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { formValues, type FormState } from '@/lib/validation/form';
import { parsePin, parseStaffForm } from '@/lib/validation/staff';

/** Adds a barista by name. Owners come by one-time link. Runs as the signed-in admin. */
export async function addStaff(
  cafeId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseStaffForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase
    .from('cafe_staff')
    .insert({ ...parsed.data, cafe_id: cafeId })
    .select('id')
    .single();
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath(`/cafes/${cafeId}`);
  revalidatePath('/cafes');
  return {
    attempt: prev.attempt + 1,
    notice: `${parsed.data.display_name} added. Set their PIN in the staff list.`,
  };
}

/** Saves changes to a staff member's name, and their role when they have an account. */
export async function updateStaff(
  cafeId: string,
  staffId: string,
  hasAccount: boolean,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseStaffForm(form, hasAccount);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase
    .from('cafe_staff')
    // Without an account on the page, the role is left alone: they may have used a link since.
    .update(hasAccount ? parsed.data : { display_name: parsed.data.display_name })
    .eq('id', staffId)
    .eq('cafe_id', cafeId)
    .select('id')
    .single();
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath(`/cafes/${cafeId}`);
  redirect(`/cafes/${cafeId}`);
}

/** Sets or replaces a staff member's 4-digit PIN through set_staff_pin. The PIN is never echoed. */
export async function setPin(
  cafeId: string,
  staffId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const attempt = prev.attempt + 1;

  const parsed = parsePin(form);
  if (!parsed.ok) return { attempt, errors: parsed.errors };

  const { error } = await supabase.rpc('set_staff_pin', {
    p_cafe_staff_id: staffId,
    p_pin: parsed.data,
  });
  if (error) return { attempt, message: dbErrorMessage(error) };

  revalidatePath(`/cafes/${cafeId}`);
  return { attempt, notice: 'PIN saved.' };
}

/** Removes someone from the staff list. The row stays, with removed_at set. */
export async function removeStaff(cafeId: string, staffId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from('cafe_staff')
    .update({ removed_at: new Date().toISOString() })
    .eq('id', staffId)
    .eq('cafe_id', cafeId)
    .is('removed_at', null)
    .select('id')
    .single();
  revalidatePath(`/cafes/${cafeId}`);
  revalidatePath('/cafes');
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

/** Puts removed staff back on the list. Their old PIN works again; reset it if needed. */
export async function restoreStaff(cafeId: string, staffId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from('cafe_staff')
    .update({ removed_at: null })
    .eq('id', staffId)
    .eq('cafe_id', cafeId)
    .select('id')
    .single();
  revalidatePath(`/cafes/${cafeId}`);
  revalidatePath('/cafes');
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
