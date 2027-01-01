// Tickets in the simulated world: the codes that phones were given (docs/contracts/door.md).

/** One code of somebody's ticket. A person can have more than one that still works: two phones. */
export type SimTicket = {
  code: string;
  eventId: string;
  userId: string;
  /** Until when it works, 20 seconds longer than the phone shows it. */
  until: number;
};

export type DoorPart = { tickets: SimTicket[] };
