// Reports about people as team_people_reports returns them (docs/contracts/people.md), and the rules
// for answering one.

import {
  failed,
  requiredText,
  text,
  type FieldErrors,
  type FormSource,
  type Parsed,
} from './validation/form';

export type ReportKind =
  'person' | 'photo' | 'hangout' | 'message' | 'payment' | 'community' | 'event';

export type PagePhoto = { id: string; path: string; held?: boolean };
export type PagePrompt = { key: string; prompt: string; answer: string };

/** What was reported, as it was at that moment. Which parts it has depends on the kind. */
export type ReportSnapshot = {
  name: string;
  id?: string;
  path?: string;
  photos?: PagePhoto[];
  prompts?: PagePrompt[];
  /** A message: the kind of chat, and whether a photo is with it. Its words are not here. */
  chat?: 'friends' | 'group';
  photo?: boolean;
  /** A hangout (docs/contracts/hangouts.md): what was planned. Where it is, is not here. */
  title?: string;
  starts_at?: string;
  area?: string | null;
  city?: string;
  women_only?: boolean;
  /** How many it is for and how many were going, both without the starter. */
  people?: number;
  going?: number;
  /** A community or an event: the community's page here, and the words on its page in the app. */
  community_id?: string;
  about?: string;
  whatsapp?: string | null;
  /** An event: whose it is and where. Its day is `starts_at`. */
  community?: string;
  cafe?: string;
};

/** The copy a report about a message made, from team_open_chat_report (docs/contracts/chat.md). */
export type ChatReportCopy = {
  id: string;
  messages: {
    reported: boolean;
    /** Null when they left Commotion. */
    from: { id: string; name: string } | null;
    at: string;
    text: string;
    photo: { path: string; width: number; height: number } | null;
    state: 'ok' | 'deleted' | 'removed';
  }[];
  /** Everybody who opened it, the last one first. */
  opened: { by: string | null; at: string }[];
};

export type PeopleReport = {
  id: string;
  reason: string;
  note: string;
  created_at: string;
  answer_by: string;
  snapshot: ReportSnapshot;
};

export type ReportedThing = {
  kind: ReportKind;
  thing: string;
  /** The name when it was reported. */
  name: string;
  /** Null when they left Commotion. */
  person: { id: string; name: string; suspended: boolean } | null;
  answer_by: string;
  overdue: boolean;
  unsafe: boolean;
  /** Two people reported the photo, so others do not see it for now. */
  held: boolean;
  reports: PeopleReport[];
  page: { photos: PagePhoto[]; prompts: PagePrompt[] } | null;
};

export type AnsweredPeopleReport = {
  id: string;
  kind: ReportKind;
  status: keyof typeof PEOPLE_ANSWERS;
  reason: string;
  name: string;
  /** What the team wrote with the answer, for a community or an event. */
  note: string;
  answered_at: string;
  answered_by: string | null;
};

export type SuspendedPerson = {
  person_id: string;
  name: string;
  reason: string;
  since: string;
  by: string | null;
};

/** From team_bans (docs/contracts/erase-and-ban.md). */
export type BannedPerson = {
  person_id: string;
  name: string;
  reason: string;
  since: string;
  by: string | null;
  /** They deleted their account, and it is not erased yet. */
  deleted: boolean;
};

export type PeopleReports = {
  open: ReportedThing[];
  answered: AnsweredPeopleReport[];
  suspended: SuspendedPerson[];
};

export const REPORT_KINDS = {
  person: 'A person',
  photo: 'A photo',
  hangout: 'A hangout',
  message: 'A message',
  payment: 'A payment',
  community: 'A community',
  event: 'An event',
} as const;

export const PEOPLE_ANSWERS = {
  dismissed: 'Dismissed, nothing changed',
  actioned: 'Dealt with',
  photo_removed: 'Photo removed',
  prompt_cleared: 'Answer removed',
  suspended: 'Person suspended',
  banned: 'Person banned',
  hangout_removed: 'Hangout removed',
  message_removed: 'Message removed',
} as const;

export const PEOPLE_REASON_MAX = 300;

/** How long a link to a photo works. Long enough to go through the page once. */
export const PHOTO_LINK_SECONDS = 600;

export const REMOVE_PHOTO_CONFIRM =
  'Remove this photo? Nobody sees it any more, every open report on it is answered, and its owner reads your reason as you wrote it. This cannot be undone.';
export const REMOVE_MESSAGE_CONFIRM =
  'Remove this message? Nobody in the chat sees it any more, every open report on it is answered, and its writer reads your reason as you wrote it. This cannot be undone.';
export const END_HANGOUT_CONFIRM =
  'End this hangout? Everybody going or waiting is told that it is cancelled, its chat closes, every open report on it is answered, and the person who started it reads your reason as you wrote it. This cannot be undone.';
export const CLEAR_PROMPT_CONFIRM =
  'Remove this answer? The person reads your reason as you wrote it, and can write a new answer.';
export const SUSPEND_CONFIRM =
  'Suspend this person from hangouts, photos and messages? They read your reason as you wrote it. You can lift it again.';

export const BAN_CONFIRM =
  'Ban this person? They are signed out at once, lose their places at events to come and cannot come back with the same sign-in. Their reviews stay. You can lift it again.';

/**
 * Whom a report is about. Somebody who deleted their account can still be banned: their id is the
 * reported thing, or the folder of the reported photo.
 */
export function personId(item: ReportedThing): string | null {
  if (item.person) return item.person.id;
  if (item.kind === 'person') return item.thing;
  return item.reports[0]?.snapshot.path?.split('/')[0] ?? null;
}

/** What was planned, from the last report about the hangout, in one line. */
export function hangoutLine({ snapshot }: PeopleReport): string {
  const { area, city, women_only, people, going } = snapshot;
  const parts = [[area, city].filter(Boolean).join(', '), `${going ?? 0} of ${people ?? 0} going`];
  if (women_only) parts.push('women only');
  return parts.join(' · ');
}

/** Whose event it is, where, and for whom, from a report about it, in one line. */
export function eventLine({ snapshot }: PeopleReport): string {
  const { community, cafe, women_only } = snapshot;
  return [community, cafe, women_only ? 'women only' : null].filter(Boolean).join(' · ');
}

/** The photo of each report and the photos on each page, each path once. */
export function photoPaths(open: ReportedThing[]): string[] {
  const paths = open.flatMap((item) => [
    ...item.reports.flatMap(({ snapshot }) => [
      ...(snapshot.path ? [snapshot.path] : []),
      ...(snapshot.photos ?? []).map((photo) => photo.path),
    ]),
    ...(item.page?.photos ?? []).map((photo) => photo.path),
  ]);
  return [...new Set(paths)];
}

/** Photos and answers that were on the page when it was reported and are not there now. */
export function goneSince(item: ReportedThing): { photos: PagePhoto[]; prompts: PagePrompt[] } {
  const photosNow = new Set((item.page?.photos ?? []).map((photo) => photo.path));
  const promptsNow = new Set((item.page?.prompts ?? []).map((p) => `${p.key} ${p.answer}`));
  const photos = new Map<string, PagePhoto>();
  const prompts = new Map<string, PagePrompt>();
  for (const { snapshot } of item.reports) {
    for (const photo of snapshot.photos ?? []) {
      if (!photosNow.has(photo.path)) photos.set(photo.path, photo);
    }
    for (const prompt of snapshot.prompts ?? []) {
      const key = `${prompt.key} ${prompt.answer}`;
      if (!promptsNow.has(key)) prompts.set(key, prompt);
    }
  }
  return { photos: [...photos.values()], prompts: [...prompts.values()] };
}

/** The reason the person reads, and whether this answers the reports that are on screen too. */
export function parseTeamReason(form: FormSource): Parsed<{ reason: string; answers: boolean }> {
  const errors: FieldErrors = {};
  // A browser sends a new line as two characters; the app and the database count one.
  const reason = text(form, 'reason').replace(/\r\n/g, '\n');
  const reasonError = requiredText(reason, 'the reason', PEOPLE_REASON_MAX);
  if (reasonError) errors.reason = reasonError;
  if (failed(errors)) return { ok: false, errors };
  return { ok: true, data: { reason, answers: text(form, 'answers') !== 'no' } };
}
