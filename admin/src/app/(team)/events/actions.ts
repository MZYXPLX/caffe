'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { cancelRefusal, parseCancellation } from '@/lib/events';
import { formValues, type FormState } from '@/lib/validation/form';

/** Cancels an event, or all that are left of its run. The hosts read the reason. */
export async function cancelEvent(
  eventId: string,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });
  const parsed = parseCancellation(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });

  const { error } = await supabase.rpc('team_cancel_event', {
    p_event_id: eventId,
    p_reason: parsed.data.reason,
    p_whole_run: parsed.data.wholeRun,
  });
  revalidatePath('/events');
  revalidatePath(`/events/${eventId}`);
  return error ? fail({ message: cancelRefusal(error) }) : { attempt: prev.attempt + 1 };
}
