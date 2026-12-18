// The notices part: what each person lets the phone show them (7.3), and when they were asked to
// allow it (18.3). What was sent is in the inbox part.
import type { NoticeSwitches } from '../../profileTypes';

/** The phone's own answer about notifications. 'unasked' shows none, as Android 13 and iOS do. */
export type PhonePermission = 'unasked' | 'on' | 'off';

export type SimNotices = {
  switches: NoticeSwitches;
  permission: PhonePermission;
  /** Each time 18.3 was shown: at most two, ever. */
  asks: string[];
  /** When Show your name? (12.14) was answered: 18.3 then waits for the next punch. */
  nameAskedAt: string | null;
};

/** By person. Somebody who is not here has the first settings and was never asked. */
export type NoticesPart = { people: Record<string, SimNotices> };
