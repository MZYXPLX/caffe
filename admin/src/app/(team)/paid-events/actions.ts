'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { formValues, type FormState } from '@/lib/validation/form';
import { parseChange } from '@/lib/verification';

const PAGE = '/paid-events';

type Step = 'allow' | 'stop' | 'lift';

/** The switch of an organiser, or lifting a stop. The note is for the team. */
export async function decidePaidEvents(
  personId: string,
  step: Step,
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });
  const parsed = parseChange(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });
  const { note } = parsed.data;

  const { error } =
    step === 'lift'
      ? await supabase.rpc('team_lift_paid_stop', { p_person_id: personId, p_note: note })
      : await supabase.rpc('team_allow_paid_events', {
          p_person_id: personId,
          p_allowed: step === 'allow',
          p_note: note,
        });
  if (error) return fail({ message: dbErrorMessage(error) });
  revalidatePath(PAGE);
  return { attempt: prev.attempt + 1 };
}

/** Closes the reports on a payment. Nothing changes for either side. */
export async function closePaymentReports(
  paymentId: string,
  reportIds: string[],
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_dismiss_people_reports', { p_report_ids: reportIds });
  revalidatePath(`${PAGE}/${paymentId}`);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}
