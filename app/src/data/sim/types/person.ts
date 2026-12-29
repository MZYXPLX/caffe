// The person part: each person's photo, what they let the phone show them (7.3), and when they were
// asked to allow it (18.3). What was sent is in the inbox part.
import type { NoticeSwitches } from '../../types/account';

/** The phone's own answer about notifications. 'unasked' shows none, as Android 13 and iOS do. */
export type PhonePermission = 'unasked' | 'on' | 'off';

export type SimPerson = {
  photo: string | null;
  switches: NoticeSwitches;
  permission: PhonePermission;
  /** Each time 18.3 was shown: at most two, ever. */
  asks: string[];
  /** The cafés they asked for a punch card at. */
  cardAsks?: string[];
};

/** By account. Somebody who is not here has the first settings and was never asked. */
export type PersonPart = { people: Record<string, SimPerson> };
