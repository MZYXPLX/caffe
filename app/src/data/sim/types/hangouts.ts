// The hangouts part: every hangout with who is in it and who asked, as the server keeps them
// (docs/contracts/hangouts.md). Its rules are in ../rules/hangouts, its chats in the chats part.
import type { PersonReportReason } from '../../types/people';

export type SimHangoutPlace =
  { kind: 'cafe'; cafeId: string } | { kind: 'elsewhere'; name: string; area: string };

export type SimHangout = {
  id: string;
  by: string;
  title: string;
  startsAt: string;
  people: number;
  womenOnly: boolean;
  place: SimHangoutPlace;
  chatId: string;
  cancelledAt: string | null;
  /** In the order they were accepted. */
  guests: string[];
  /** In the order they asked. */
  waiting: string[];
  /** Declined, or taken out: they cannot ask again. */
  declined: string[];
};

export type HangoutsPart = {
  hangouts: SimHangout[];
  reports: {
    hangoutId: string;
    by: string;
    /** Null: the hangout. */
    personId: string | null;
    reason: PersonReportReason;
    note: string;
  }[];
  /** Nobody asks or answers by themselves, so that a board stays as it opened. */
  quiet: boolean;
  seq: number;
};
