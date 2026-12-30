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
  /**
   * Started at a café from this check-in, and on at once (LAUNCH-FLOWS.md, flow 9). `until`: two hours
   * later, or when its starter left. Null for a planned one.
   */
  now: { checkInId: string; until: string } | null;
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
  /** Somebody else gets the last place at the moment the person on the phone asks for it. */
  lastPlaceGoes?: true;
};

/**
 * An invented hangout that is on whenever somebody looks: a new one every two hours, `from` this many
 * milliseconds past. It is in `hangouts` once somebody did something with it (../rules/hangoutTie).
 */
export type SimRegular = Pick<SimHangout, 'by' | 'title' | 'people' | 'womenOnly' | 'guests'> & {
  id: string;
  cafeId: string;
  from: number;
};

export type HangoutsPart = {
  hangouts: SimHangout[];
  regulars: SimRegular[];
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
