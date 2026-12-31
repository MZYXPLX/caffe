// Tickets and the door of an event (page 11, 12.24 and 17.2): what the guest's ticket, the host's
// scanner and list, "Most visited this month" and the counter read (docs/contracts/door.md).
import type { SimulatedCode } from '../../lib/counterSource';
import type { CommunityMark, KnownEvent } from './communities';

/** A ticket's code begins with this and says nothing else: not the person, not the event. */
export const TICKET_PREFIX = 'CT1.';

/** Before the start, scanning, walking in and marking by hand open this long. */
export const DOOR_BEFORE_MS = 30 * 60_000;

/** The guest's ticket at one event. */
export type Ticket =
  | {
      state: 'ready';
      /** What the host scans. It works once and is replaced every 2 minutes. */
      code: string;
      /** Seconds the code was good for when it came. */
      freshFor: number;
      /** The guest's full name, also when it is hidden on the event's page. */
      name: string;
      event: KnownEvent;
      /** From when the host can scan it. */
      opensAt: string;
      /** The server's clock when the code came: the phone's may be wrong. */
      serverNow?: string;
      /** From the phone, without internet: it may be too old to scan. */
      saved?: boolean;
    }
  | { state: 'in'; at: string; event: KnownEvent };

/**
 * Why there is no ticket. `noTicket`: no place there, one that waits for an answer, or a host's own
 * event. `offline`: no answer, and none kept on the phone.
 */
export type TicketRefusal = 'noTicket' | 'cancelled' | 'over' | 'signedOut' | 'offline';

export type TicketAnswer = { ok: true; ticket: Ticket } | { ok: false; why: TicketRefusal };

/** Somebody with a place, in the hosts' list. `key` is made for that place and is nobody's id. */
export type DoorGuest = {
  key: string;
  /** Null for somebody the host and they do not see each other: "Guest with a ticket". */
  name: string | null;
  initials: string | null;
  picture: string | null;
  how: 'scan' | 'hand' | null;
  at: string | null;
};

/** Guests recorded, of everybody with a place. Hosts are in neither. */
export type DoorCount = { here: number; guests: number };

/** The hosts' list at the door. `people` is empty outside the hours in which hosts may see names. */
export type Door = DoorCount & {
  event: KnownEvent;
  /** From when tickets can be scanned and people marked. */
  opensAt: string;
  /** Until when people can be marked by hand: 24 hours after the end. */
  marksUntil: string;
  /** Not recorded first, then by time. */
  people: DoorGuest[];
};

/** `notHost`: they no longer run the community. */
export type DoorClosed = 'notYet' | 'over' | 'cancelled' | 'notHost';

/** What the scanner says to one reading (11.5 and 11.6). */
export type ScanAnswer =
  | ({
      kind: 'in';
      /** Null: "Guest with a ticket". */
      guest: Pick<DoorGuest, 'name' | 'initials' | 'picture'> | null;
      /** The guest's payment, while no host has said whether it came. */
      payment: { id: string } | null;
    } & DoorCount)
  | ({ kind: 'used'; at: string } & DoorCount)
  | { kind: 'otherEvent' }
  | { kind: 'gaveUp'; canLetIn: boolean }
  | { kind: 'outOfDate' }
  /** Told by the phone from the form of the code, and never sent. */
  | { kind: 'punchCard' }
  | { kind: 'offline' }
  | { kind: 'closed'; why: DoorClosed };

/** `scanned`: a scan is not taken back in the list. */
export type MarkAnswer =
  | ({ ok: true; how: 'scan' | 'hand' | null; at: string | null } & DoorCount)
  | { ok: false; why: 'scanned' | 'closed' | 'notHost' | 'gone' | 'offline' };

/** "Most visited this month" (12.24): empty until three communities have had guests. */
export type MostVisited = {
  /** "2026-10". */
  month: string;
  communities: (CommunityMark & { events: number; guests: number; yours: boolean })[];
};

/**
 * On the counter (17.2): the event whose host scanned this customer's ticket, while the café gives a
 * double punch at it and some of the first drinks are left.
 */
export type StaffEvent = {
  id: string;
  title: string;
  /** For its mark (ui/CommunityMark); the initials show where there is none, or nobody is signed in. */
  communityId?: string;
  communityName: string;
  initials: string;
  /** How many more of their drinks get 2 punches. */
  doubledLeft: number;
};

/** `tryId` is made for each reading: the same one again gets the first answer again. */
export type TicketReading = {
  code: string;
  tryId: string;
  /** The guest gave up the place, and the host lets them in. */
  letIn: boolean;
};

export type DoorSource = {
  /** Whose tickets the phone keeps: who is signed in, told without internet. */
  me(): Promise<string | null>;
  /** A new code for the ticket, or that the person is in. Rejects when no answer came. */
  openTicket(eventId: string): Promise<TicketAnswer>;
  /** Whether the person was scanned or marked. As light as can be. Rejects when no answer came. */
  ticketState(eventId: string): Promise<{ in: boolean; at: string | null }>;
  /** Calls back when the server says that something about the person's ticket changed. */
  watchTicket(eventId: string, onChange: () => void): () => void;
  /** Null for somebody who does not run it. */
  door(eventId: string): Promise<Door | null>;
  doorCount(eventId: string): Promise<DoorCount | null>;
  /** One reading of a ticket. Rejects when no answer came: the same reading can then be sent again. */
  scan(eventId: string, reading: TicketReading): Promise<ScanAnswer>;
  /** Marks somebody with a place, or takes the mark back. Twice is as once. Rejects as `scan`. */
  mark(eventId: string, key: string, came: boolean): Promise<MarkAnswer>;
  mostVisited(): Promise<MostVisited | null>;
  /** What the host's scanner offers in place of a camera. Only the invented world has any. */
  simulatedCodes?: (eventId: string) => SimulatedCode[];
};

const no = async () => null;

/** Knows nothing: what a production build reads until the server source exists. */
export const emptyDoor: DoorSource = {
  me: no,
  openTicket: async () => ({ ok: false, why: 'noTicket' }),
  ticketState: async () => ({ in: false, at: null }),
  watchTicket: () => () => {},
  door: no,
  doorCount: no,
  scan: async () => ({ kind: 'offline' }),
  mark: async () => ({ ok: false, why: 'offline' }),
  mostVisited: no,
};
