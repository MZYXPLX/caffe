'use server';

import { revalidatePath } from 'next/cache';

import { requireAdmin } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { parseFlagAnswer } from '@/lib/flags';
import { parseTeamReason, PHOTO_LINK_SECONDS, type ChatReportCopy } from '@/lib/peopleReports';
import { formValues, type FormState } from '@/lib/validation/form';

const PAGE = '/people-reports';

/** Changes nothing and answers the reports that were on screen. A held photo shows again. */
export async function dismissPeopleReports(reportIds: string[]): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('team_dismiss_people_reports', { p_report_ids: reportIds });
  revalidatePath(PAGE);
  return error ? { attempt: 1, message: dbErrorMessage(error) } : { attempt: 1 };
}

/** Dismisses the reports of a community or an event, or marks them as dealt with, with a note. */
export async function answerCommunityReports(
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

  // The two answers and the note are those of a flag.
  const parsed = parseFlagAnswer(form);
  if (!parsed.ok) return fail({ errors: parsed.errors });
  const { error } = await supabase.rpc('team_answer_community_reports', {
    p_report_ids: reportIds,
    p_answer: parsed.data.answer,
    p_note: parsed.data.note,
  });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath(PAGE);
  return { attempt: prev.attempt + 1 };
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

export type OpenedCopy = {
  copy?: ChatReportCopy;
  /** Links to the photos in it, by path. */
  links?: Record<string, string>;
  message?: string;
};

/** Opens what a report copied from a chat. The database writes down who did, each time. */
export async function openChatReport(reportId: string): Promise<OpenedCopy> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_open_chat_report', { p_report_id: reportId });
  if (error) return { message: dbErrorMessage(error) };
  const copy = data as unknown as ChatReportCopy;
  const paths = copy.messages.flatMap(({ photo }) => (photo ? [photo.path] : []));
  const links: Record<string, string> = {};
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage
      .from('chat-photos')
      .createSignedUrls(paths, PHOTO_LINK_SECONDS);
    for (const link of signed ?? []) {
      if (link.path && link.signedUrl) links[link.path] = link.signedUrl;
    }
  }
  return { copy, links };
}

type TeamStep =
  | { step: 'photo'; photoId: string }
  | { step: 'message'; messageId: string }
  | { step: 'hangout'; hangoutId: string }
  | { step: 'prompt'; personId: string; prompt: string }
  | { step: 'suspend' | 'ban'; personId: string };

/** Removes a photo or a message, ends a hangout, clears an answer, suspends or bans the person, with a reason. */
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
      : step.step === 'message'
        ? await supabase.rpc('team_remove_chat_message', {
            p_message_id: step.messageId,
            ...shared,
          })
        : step.step === 'hangout'
          ? await supabase.rpc('team_end_hangout', { p_hangout_id: step.hangoutId, ...shared })
          : step.step === 'prompt'
            ? await supabase.rpc('team_clear_page_prompt', {
                p_person_id: step.personId,
                p_prompt: step.prompt,
                ...shared,
              })
            : await supabase.rpc(step.step === 'ban' ? 'team_ban_person' : 'team_suspend_person', {
                p_person_id: step.personId,
                ...shared,
              });
  if (error) return fail({ message: dbErrorMessage(error) });

  revalidatePath(PAGE);
  return { attempt: prev.attempt + 1 };
}
