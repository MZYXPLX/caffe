// The pages part: each person's page (7.12 to 7.32), who hid or blocked whom, what was reported,
// and who accepted the terms for meeting people. Its rules are in ../rules/pages.
import type { OpenPage, PageAudience, PersonReportReason, PhotoPile } from '../../types/people';

export type SimPage = {
  audience: PageAudience;
  /** The coffee pile first. `gone`: removed, and still in its place for Undo. */
  photos: { id: string; pile: PhotoPile; gone?: boolean }[];
  prompts: { key: string; answer: string; gone?: boolean }[];
};

/** Someone met in a hangout who is not an account in the world, with the facts of their page. */
export type SimMet = Pick<OpenPage, 'name' | 'scanned' | 'since' | 'coffee' | 'activities'> & {
  /** Whether they have a profile picture. */
  pictured: boolean;
  /** Their exact neighbourhood: the page says its group. */
  area: string | null;
  /** The communities that show their name, and how many events of each they went to. */
  communities: [id: string, events: number][];
};

/** What somebody did before the world began. `communities`: events of each, by its id. */
export type SimBefore = Pick<OpenPage, 'coffee' | 'activities'> & {
  communities: Record<string, number>;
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
  /** By person: their numbers from before the world began. */
  before: Record<string, SimBefore>;
  /** By person: the people they hid from their page's menu. */
  hidden: Record<string, string[]>;
  /** In the order they were made. */
  blocks: { by: string; id: string }[];
  reports: SimPeopleReport[];
  /** By person: the version of the terms they accepted. */
  terms: Record<string, string>;
  /** Who has seen 7.28. */
  photoAsked: string[];
  seq: number;
};
