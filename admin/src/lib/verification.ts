// Requests to verify a person as the server returns them (docs/contracts/verification.md), and the
// rules for answering one.

import { failed, text, type FieldErrors, type FormSource, type Parsed } from './validation/form';

export type Turn = 'straight' | 'left' | 'right';

export type WaitingRequest = {
  id: string;
  name: string;
  sent_at: string;
  says_woman: boolean;
  /** The person is verified already and wants another picture. */
  new_picture: boolean;
  /** How many requests they sent before this one. */
  earlier: number;
  video_there: boolean;
};

export type ReviewScope = 'all' | 'women' | 'others';

export type VerificationQueue = { scope: ReviewScope; waiting: WaitingRequest[] };

export type VideoView = { by: string | null; at: string };

export type EarlierRequest = {
  id: string;
  sent_at: string;
  state: keyof typeof EARLIER_STATES;
  turns: Turn[];
  says_woman: boolean;
  woman: boolean | null;
  reason: string | null;
  note: string;
  decided_at: string;
  decided_by: string | null;
  views: VideoView[];
};

export type VerificationRequest = {
  id: string;
  person: { id: string; name: string; initials: string; since: string; suspended: boolean };
  sent_at: string;
  says_woman: boolean;
  turns: Turn[];
  seconds: number;
  video: { there: boolean };
  picture: { path: string; there: boolean };
  picture_in_use: string | null;
  views: VideoView[];
  earlier: EarlierRequest[];
  reasons: { key: string; text: string }[];
};

export type UndeletedFile = {
  id: number;
  kind: 'video' | 'picture';
  since: string;
  tries: number;
  last_error: string | null;
  late: boolean;
};

export type VerificationNumbers = {
  waiting: number;
  oldest_at: string | null;
  days: { day: string; seen: number; started: number; finished: number; not_now: number }[];
  not_deleted: UndeletedFile[];
};

export type DueFile = { id: number; bucket: string; path: string };

export const VIDEO_BUCKET = 'verification-videos';
export const PICTURE_BUCKET = 'verification-pictures';

/** How long a link works. The video is short, and a reload gives a new link and a new line in the log. */
export const VIDEO_LINK_SECONDS = 120;
export const PICTURE_LINK_SECONDS = 600;

export const NOTE_MAX = 300;

export const EARLIER_STATES = {
  approved: 'Approved, in use now',
  replaced: 'Approved, replaced since',
  declined: 'Declined',
} as const;

export const APPROVE_CONFIRM =
  'Approve this person? They can join and start events and hangouts, and the video is deleted. This cannot be undone here.';
export const DECLINE_CONFIRM =
  'Decline this request? The person reads your reason and can try again. The video and the picture are deleted.';

/** "Straight, then to their right, then to their left". */
export function turnsLabel(turns: Turn[]): string {
  return turns
    .map((turn, index) => {
      const words = turn === 'straight' ? 'straight' : `to their ${turn}`;
      return index === 0 ? words.charAt(0).toUpperCase() + words.slice(1) : `then ${words}`;
    })
    .join(', ');
}

/** "3 hours 20 minutes" since the request was sent. */
export function waitedFor(sentAt: string, now = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(sentAt).getTime()) / 60_000));
  if (minutes < 1) return 'less than a minute';
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return [count(days, 'day'), hours ? count(hours, 'hour') : ''].join(' ').trim();
  if (hours > 0) return [count(hours, 'hour'), rest ? count(rest, 'minute') : ''].join(' ').trim();
  return count(rest, 'minute');
}

/** The filter in the address: only those who say they are a woman, only the others, or everybody. */
export function womanFilter(show: string | string[] | undefined): boolean | undefined {
  return show === 'women' ? true : show === 'others' ? false : undefined;
}

/** The reviewer confirms or corrects what the person said. */
export function parseApproval(form: FormSource): Parsed<{ woman: boolean }> {
  const woman = text(form, 'woman');
  if (woman !== 'yes' && woman !== 'no') {
    return { ok: false, errors: { woman: 'Choose yes or no.' } };
  }
  return { ok: true, data: { woman: woman === 'yes' } };
}

export function parseDecline(form: FormSource): Parsed<{ reason: string; note: string }> {
  const errors: FieldErrors = {};
  const reason = text(form, 'reason');
  // A browser sends a new line as two characters; the database counts one.
  const note = text(form, 'note').replace(/\r\n/g, '\n');
  if (!reason) errors.reason = 'Choose a reason.';
  if (note.length > NOTE_MAX) errors.note = `Keep the note to ${NOTE_MAX} characters or fewer.`;
  else if (reason === 'other' && !note) errors.note = 'Write what the reason is.';
  if (failed(errors)) return { ok: false, errors };
  return { ok: true, data: { reason, note } };
}

type Failure = { message: string } | null;

/** The two things of the Supabase client that deleting needs. */
export type FileDeleter = {
  remove(bucket: string, paths: string[]): Promise<{ error: Failure }>;
  checked(
    ids: number[],
    error: string | undefined,
  ): Promise<{ data: number | null; error: Failure }>;
};

/** Deletes the files and lets the server look. How many are still there; those stay on its list. */
export async function deleteFiles(files: DueFile[], deleter: FileDeleter): Promise<number> {
  let left = 0;
  for (const bucket of new Set(files.map((file) => file.bucket))) {
    const mine = files.filter((file) => file.bucket === bucket);
    let failure: string | undefined;
    try {
      failure = (
        await deleter.remove(
          bucket,
          mine.map((file) => file.path),
        )
      ).error?.message;
    } catch (thrown) {
      failure = thrown instanceof Error ? thrown.message : 'The request to storage failed';
    }
    const after = await deleter.checked(
      mine.map((file) => file.id),
      failure,
    );
    left += after.error ? mine.length : (after.data ?? 0);
  }
  return left;
}
