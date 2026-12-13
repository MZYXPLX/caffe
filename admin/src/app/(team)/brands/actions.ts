'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseBrandForm } from '@/lib/validation/brand';
import { formValues, type FormState } from '@/lib/validation/form';

/** Adds a brand (brandId null) or saves changes to one. Runs as the signed-in admin. */
export async function saveBrand(
  brandId: string | null,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseBrandForm(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = brandId
    ? await supabase.from('brands').update(parsed.data).eq('id', brandId).select('id').single()
    : await supabase.from('brands').insert(parsed.data).select('id').single();
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath('/brands');
  revalidatePath('/cafes');
  redirect('/brands');
}
