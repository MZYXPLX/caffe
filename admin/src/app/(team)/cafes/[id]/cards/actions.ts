'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { parseCardCount, type MadeCards } from '@/lib/cards';
import { dbErrorMessage } from '@/lib/dbErrors';
import { formValues, type FormState } from '@/lib/validation/form';

export type MakeCardsState = FormState & { made?: MadeCards };

/** Makes a batch of one-time cards. The codes go to the page that asked, and are not kept. */
export async function makeCards(
  cafeId: string,
  prev: MakeCardsState,
  form: FormData,
): Promise<MakeCardsState> {
  const { supabase } = await requireAdmin();
  // A batch still on the screen stays there when the next one is refused.
  const fail = (patch: Partial<FormState>): MakeCardsState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    made: prev.made,
    ...patch,
  });

  const parsed = parseCardCount(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { data, error } = await supabase.rpc('team_make_cards', {
    p_cafe_id: cafeId,
    p_count: parsed.data.count,
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath(`/cafes/${cafeId}/cards`);
  return { attempt: prev.attempt + 1, made: data as unknown as MadeCards };
}

/** Withdraws a batch: every card of it that nobody used stops working. */
export async function withdrawCards(cafeId: string, batchId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_withdraw_cards', { p_batch_id: batchId });
  revalidatePath(`/cafes/${cafeId}/cards`);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
