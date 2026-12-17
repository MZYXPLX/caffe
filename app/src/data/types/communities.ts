// Communities and their events (page 12).
import type { Cafe } from './cafes';

/** The next event the customer is going to. */
export type NextEvent = {
  id: string;
  title: string;
  community: string;
  cafe: Cafe;
  startsAt: string;
};

/** A community event at a partner café, as the Explore map shows it. */
export type MapEvent = {
  id: string;
  cafeId: string;
  community: { id: string; name: string; kind: string };
  /** Days from today: 0 is today. */
  day: number;
  /** Minutes after midnight. */
  starts: number;
  ends: number;
  going: number;
  /** Places, 4 to 60 (CLAUDE.md, Events). */
  capacity: number;
};
