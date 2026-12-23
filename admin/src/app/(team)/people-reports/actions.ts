'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseTeamReason } from '@/lib/peopleReports';
import { formValues, type FormState } from '@/lib/validation/form';

const PAGE = '/people-reports';

/** Changes nothing and answers the reports that were on screen. A held photo shows again. */
export async function dismissPeopleReports(reportIds: string[]): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_dismiss_people_reports', { p_report_ids: reportIds });
  revalidatePath(PAGE);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

export async function liftSuspension(personId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_lift_suspension', { p_person_id: personId });
  revalidatePath(PAGE);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

export async function liftBan(personId: string): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_lift_ban', { p_person_id: personId });
  revalidatePath(PAGE);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

type TeamStep =
  | { step: 'photo'; photoId: string }
  | { step: 'prompt'; personId: string; prompt: string }
  | { step: 'suspend' | 'ban'; personId: string };

/** Removes a photo, clears an answer, suspends or bans the person, with a reason. */
export async function takeStep(
  step: TeamStep,
  reportIds: string[],
  prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const parsed = parseTeamReason(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });
  const shared = {
    p_reason: parsed.data.reason,
    p_report_ids: parsed.data.answers ? reportIds : [],
  };

  const { error } =
    step.step === 'photo'
      ? await supabase.rpc('team_remove_page_photo', { p_photo_id: step.photoId, ...shared })
      : step.step === 'prompt'
        ? await supabase.rpc('team_clear_page_prompt', {
            p_person_id: step.personId,
            p_prompt: step.prompt,
            ...shared,
          })
        : await supabase.rpc(
            step.step === 'ban' ? 'team_ban_person' : 'team_suspend_person',
            { p_person_id: step.personId, ...shared },
          );
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath(PAGE);
  return { attempt: prev.attempt + 1 };
}
