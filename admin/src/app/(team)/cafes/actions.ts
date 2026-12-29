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

  const parsed = parseCafeForm(form, cafeId !== null);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const row = {
    ...parsed.data,
    location: toEwkt(parsed.data.location),
    hours: parsed.data.hours as Json,
  };

  if (cafeId) {
    const { error } = await supabase
      .from('cafes')
      .update(row)
      .eq('id', cafeId)
      .select('id')
      .single();
    if (error) return fail({ message: dbErrorMessage(error) });
    revalidatePath('/cafes');
    revalidatePath(`/cafes/${cafeId}`);
    return { attempt: prev.attempt + 1, values, notice: 'Café saved.' };
  }

  // This form is for cafés with a punch card: it asks for the brand.
  const { data, error } = await supabase
    .from('cafes')
    .insert({ ...row, has_card: true })
    .select('id')
    .single();
  if (error) return fail({ message: dbErrorMessage(error) });
  revalidatePath('/cafes');
  revalidatePath('/brands');
  redirect(`/cafes/${data.id}`);
}
