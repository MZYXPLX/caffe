'use server';

import type { Json } from '@db/types';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { toEwkt } from '@/lib/location';
import { parseCafeForm } from '@/lib/validation/cafe';
import { formValues, type FormState } from '@/lib/validation/form';

/**
 * Adds a café (cafeId null) and opens it to add staff, or saves changes to one.
 * Runs as the signed-in admin.
 */
export async function saveCafe(
  cafeId: string | null,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const values = formValues(form);
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values,
    ...patch,
  });

  const parsed = parseCafeForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const row = {
    ...parsed.data,
    location: toEwkt(parsed.data.location),
    hours: parsed.data.hours as Json,
  };

  if (cafeId) {
    // A café without a punch card has no brand field: whatever brand it has stays.
    const { brand_id: brandId, ...rest } = row;
    const { error } = await supabase
      .from('cafes')
      .update(form.has('brand_id') ? { ...rest, brand_id: brandId } : rest)
      .eq('id', cafeId)
      .select('id')
      .single();
    if (error) return fail({ message: dbErrorMessage(error) });
    revalidatePath('/cafes');
    revalidatePath(`/cafes/${cafeId}`);
    return { attempt: prev.attempt + 1, values, notice: 'Café saved.' };
  }

  // A brand is chosen only for a café that has its punch card from today.
  const { data, error } = await supabase
    .from('cafes')
    .insert({ ...row, has_card: row.brand_id !== null })
    .select('id')
    .single();
  if (error) return fail({ message: dbErrorMessage(error) });
  revalidatePath('/cafes');
  revalidatePath('/brands');
  redirect(`/cafes/${data.id}`);
}
