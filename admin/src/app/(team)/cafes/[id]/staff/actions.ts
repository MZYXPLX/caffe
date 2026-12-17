'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import type { AdminSupabase } from '@/lib/supabase/server';
import { formValues, type FormState } from '@/lib/validation/form';
import { parsePin, parseStaffForm, type StaffInput } from '@/lib/validation/staff';

const NO_ACCOUNT =
  'No Commotion account uses this number. Ask them to sign in to the Commotion app once, then try again.';

/** The staff row to write, with the +92 number turned into the person's account id. */
async function toRow(
  supabase: AdminSupabase,
  input: StaffInput,
): Promise<
  | { ok: true; row: { display_name: string; role: StaffInput['role']; user_id: string | null } }
  | { ok: false; patch: Partial<FormState> }
> {
  let userId: string | null = null;
  if (input.phone) {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('phone', input.phone)
      .maybeSingle();
    if (error) return { ok: false, patch: { message: dbErrorMessage(error) } };
    if (!data) return { ok: false, patch: { errors: { phone: NO_ACCOUNT } } };
    userId = data.id;
  }
  return { ok: true, row: { display_name: input.display_name, role: input.role, user_id: userId } };
}

/** Adds someone to a café's staff. Runs as the signed-in admin. */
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
  const built = await toRow(supabase, parsed.data);
  if (!built.ok) return fail(built.patch);

  const { error } = await supabase
    .from('cafe_staff')
    .insert({ ...built.row, cafe_id: cafeId })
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

/** Saves changes to a staff member's name, role or account. */
export async function updateStaff(
  cafeId: string,
  staffId: string,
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
  const built = await toRow(supabase, parsed.data);
  if (!built.ok) return fail(built.patch);

  const { error } = await supabase
    .from('cafe_staff')
    .update(built.row)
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
