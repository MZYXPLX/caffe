// The pages part: each person's page (7.12 to 7.32), who hid or blocked whom, what was reported,
// and who accepted the terms for meeting people. Its rules are in ../rules/pages.
import type { JoinAsk, PageAudience, PersonReportReason } from '../../types/people';

export type SimPage = {
  audience: PageAudience;
  /** `gone`: removed, and still in its place for Undo. */
  photos: { id: string; gone?: boolean }[];
  prompts: { key: string; answer: string; gone?: boolean }[];
};

/** Someone met in a hangout who is not an account in the world, with the facts of their page. */
export type SimMet = {
  name: string;
  area: string | null;
  scanned: boolean;
  /** Ids of the communities that show their name. */
  communities: string[];
  season: { xp: number; rank: number | null } | null;
  since: string;
  cafeVisits: number;
  hangouts: number;
  /** In a hangout with the person on the phone: opens a page set to "Only people in your hangouts". */
  together: boolean;
};

export type SimPeopleReport = {
  id: string;
  by: string;
  target: { kind: 'person' | 'photo'; id: string };
  reason: PersonReportReason;
  note: string;
  at: string;
};

export type PagesPart = {
  /** By person. Somebody who is not here has added nothing. */
  pages: Record<string, SimPage>;
  met: Record<string, SimMet>;
  /** People who deleted their account (7.19). */
  left: string[];
  /** By person: scans and hangouts from before the world began. */
  before: Record<string, { cafeVisits: number; hangouts: number }>;
  /** By person: the people they hid from their page's menu. */
  hidden: Record<string, string[]>;
  /** In the order they were made. */
  blocks: { by: string; id: string }[];
  reports: SimPeopleReport[];
  /** By person: the version of the terms they accepted. */
  terms: Record<string, string>;
  /** Who has seen 7.28. */
  photoAsked: string[];
  /** Requests to join the hangout of the person on the phone. */
  asks: (JoinAsk & { personId: string; answer: 'accepted' | 'declined' | null })[];
  seq: number;
};
