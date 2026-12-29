'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseBrandForm } from '@/lib/validation/brand';
import { formValues, text, type FormState } from '@/lib/validation/form';

/**
 * Gives these cafés their punch card, all or none: with the brand chosen, or with the new one typed in.
 * The server dates it and tells everybody who asked.
 */
export async function giveCard(
  cafeIds: string[],
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const state: FormState = { attempt: prev.attempt + 1, values: formValues(form) };

  const brandId = text(form, 'brand_id');
  const brand = brandId ? null : parseBrandForm(form);
  if (brand && !brand.ok) return { ...state, errors: brand.errors };

  const { data, error } = await supabase.rpc('team_give_card', {
    p_cafe_ids: cafeIds,
    ...(brand
      ? {
          p_brand_name: brand.data.name,
          p_card_slots: brand.data.card_slots,
          p_reward_text: brand.data.reward_text,
        }
      : { p_brand_id: brandId }),
  });
  if (error) return { ...state, message: dbErrorMessage(error) };

  for (const path of ['/cafes', '/card-requests', '/brands']) revalidatePath(path);
  const { told } = data as unknown as { told: number };
  const [only] = cafeIds;
  redirect(cafeIds.length === 1 ? `/cafes/${only}?told=${told}` : `/cafes?card=with&told=${told}`);
}
