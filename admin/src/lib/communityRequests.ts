// Community requests as team_community_requests returns them, and the rules for answering one.

import {
  ORGANISER_NAME_MAX,
  parseCommunityForm,
  type CommunityInput,
} from './validation/community';
import {
  failed,
  requiredText,
  text,
  type FieldErrors,
  type FormSource,
  type Parsed,
} from './validation/form';

export type WaitingRequest = {
  id: string;
  name: string;
  /** One of the filters on the Communities tab. */
  kind: string;
  about: string;
  /** Without https://, for example instagram.com/example. */
  link: string;
  people: string;
  often: string;
  sent_at: string;
  answer_by: string;
  overdue: boolean;
  sender: string | null;
  /** The communities the sender already runs. */
  runs: string[];
  name_taken: boolean;
};

export type AnsweredRequest = {
  id: string;
  status: 'approved' | 'declined';
  name: string;
  sender: string | null;
  sent_at: string;
  answered_at: string;
  answered_by: string | null;
  reason: string | null;
  broke_rules: boolean;
  community_id: string | null;
};

export type CommunityRequests = { waiting: WaitingRequest[]; answered: AnsweredRequest[] };

export const REASON_MAX = 300;

export const DECLINE_CONFIRM =
  'Decline this request? The sender is told straight away, with your reason as you wrote it. Afterwards you can change only whether they can send again.';

export const ALLOW_CONFIRM =
  'Let this person send another request? The answer and its reason stay as they are. They are not told, but the app offers it from now on.';

/** "Evening Chess Nights" as "evening-chess-nights", a first suggestion for the link name. */
export function suggestSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');
}

export type ApprovalInput = CommunityInput & { display_name: string };

/** The community form, plus the name its page shows for the first organiser. */
export function parseApprovalForm(form: FormSource): Parsed<ApprovalInput> {
  const community = parseCommunityForm(form);
  const displayName = text(form, 'display_name');
  const errors: FieldErrors = community.ok ? {} : { ...community.errors };
  const nameError = requiredText(displayName, 'the name shown', ORGANISER_NAME_MAX);
  if (nameError) errors.display_name = nameError;
  if (!community.ok || failed(errors)) return { ok: false, errors };
  return { ok: true, data: { ...community.data, display_name: displayName } };
}

export function parseDeclineForm(
  form: FormSource,
): Parsed<{ reason: string; broke_rules: boolean }> {
  const errors: FieldErrors = {};
  // A browser sends a new line as two characters; the app and the database count one.
  const reason = text(form, 'reason').replace(/\r\n/g, '\n');
  const reasonError = requiredText(reason, 'the reason', REASON_MAX);
  if (reasonError) errors.reason = reasonError;
  const again = text(form, 'again');
  if (again !== 'yes' && again !== 'no') errors.again = 'Choose one.';
  if (failed(errors)) return { ok: false, errors };
  return { ok: true, data: { reason, broke_rules: again === 'no' } };
}
