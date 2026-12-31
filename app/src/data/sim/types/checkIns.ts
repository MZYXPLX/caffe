// The check-ins part: who is at which café, and who let their friends see it. Its rules are in
// ../rules/checkIns.

export type SimCheckIn = {
  /** Made on the phone. */
  id: string;
  userId: string;
  cafeId: string;
  at: string;
  /** Two hours later: the visit is over, and so is showing it. */
  until: string;
  leftAt: string | null;
  /** Null until they answered. */
  share: boolean | null;
};

/** Oldest first; none is older than 30 days. */
export type CheckInsPart = { checkIns: SimCheckIn[] };
