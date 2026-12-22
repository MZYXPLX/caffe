// Deleting a person's account on request. The rules match team_delete_account, and the words are
// the page's own.

import { normalisePkMobile, pkMobileError } from '../phone';
import { failed, text, type FieldErrors, type FormSource, type Parsed } from './form';

export const NOTE_MAX = 200;

export const DELETION_SOURCES = ['whatsapp', 'email'] as const;
export type DeletionSource = (typeof DELETION_SOURCES)[number];

export const DELETION_SOURCE_LABELS: Record<DeletionSource, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
};

/** What team_find_account returns that the page uses. */
export type FoundAccount = {
  user_id: string;
  /** The first name, or null when they never gave one. */
  name: string | null;
  joined_at: string;
  losses: {
    cards: number;
    rewards: { count: number };
    reviews: number;
    communities: number;
    events: number;
    blocked_by: { kind: 'cafe' | 'community'; name: string } | null;
  };
};

/** A row of team_account_deletions. */
export type AccountDeletion = {
  id: string;
  deleted_at: string;
  /** Null once the team member has deleted their own account. */
  deleted_by: string | null;
  source: DeletionSource;
  note: string;
};

export type DeletionInput = { source: DeletionSource; note: string };

export const NOT_FOUND =
  'No Commotion account uses this number. It may already be deleted, or they may have signed up with a different number.';
export const ALREADY_DELETED =
  'This account has already been deleted. There is nothing more to do.';
export const NOTE_NAMES =
  'Leave the person’s name and number out of the note. This record must not say whose account it was.';

function isSource(value: string): value is DeletionSource {
  return (DELETION_SOURCES as readonly string[]).includes(value);
}

export function parseFindForm(form: FormSource): Parsed<{ phone: string }> {
  const raw = text(form, 'phone');
  const phone = normalisePkMobile(raw);
  if (phone) return { ok: true, data: { phone } };
  const error = raw === '' ? 'Enter their mobile number.' : pkMobileError(raw);
  return { ok: false, errors: { phone: error ?? 'Type 10 digits starting with 3.' } };
}

export function parseDeletionForm(form: FormSource): Parsed<DeletionInput> {
  const errors: FieldErrors = {};
  const source = text(form, 'source');
  if (!isSource(source)) errors.source = 'Choose how they asked.';

  // A browser sends a new line as two characters; the database counts one.
  const note = text(form, 'note').replace(/\r\n/g, '\n');
  if (note.length > NOTE_MAX) {
    errors.note = `Keep the note to ${NOTE_MAX} characters or fewer. It has ${note.length}.`;
  }

  if (failed(errors) || !isSource(source)) return { ok: false, errors };
  return { ok: true, data: { source, note } };
}

/** What goes with the account, one row each, zeros included. */
export function lossRows(losses: FoundAccount['losses']): { label: string; count: number }[] {
  return [
    { label: 'Punch cards', count: losses.cards },
    { label: 'Rewards not used yet', count: losses.rewards.count },
    { label: 'Reviews', count: losses.reviews },
    { label: 'Community memberships', count: losses.communities },
    { label: 'Places at coming events', count: losses.events },
  ];
}

/** What has to happen before this account can go, or null when nothing stands in the way. */
export function blockedMessage(losses: FoundAccount['losses']): string | null {
  const blocked = losses.blocked_by;
  if (!blocked) return null;
  return blocked.kind === 'cafe'
    ? `This account cannot be deleted yet. They are the only owner of ${blocked.name}. Add another owner on the café’s page first, then find this number again.`
    : `This account cannot be deleted yet. They are the only person running ${blocked.name}. Add another organiser on the community’s page first, then find this number again.`;
}
