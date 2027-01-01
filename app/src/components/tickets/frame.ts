/** Your ticket (11.1): the white bubble around the code, and the café standing under its point. */
export const ticketFrame = {
  size: 300,
  radius: 24,
  /** The code itself. The same on every phone and with any text size: no camera reads a small one (11.10). */
  code: 225,
  /** The square that makes the point under the bubble, turned by 45 degrees, and how far it stands out. */
  point: 32,
  pointOut: 11,
  /** The time left stands this much in from the bubble's edges, over it. */
  timerInset: 4,
  timerBar: 4,
  /** The least room under the bubble for the café on its street. */
  street: 156,
  face: 64,
  /** On a phone less tall than this the café is smaller, so that the name under it stays in view. */
  room: 740,
} as const;

/** How wide the bubble is on a screen this wide: it gets narrower, and the code in it does not. */
export const ticketWidth = (width: number, gutter: number) =>
  Math.min(ticketFrame.size, width - 2 * gutter);

/** A phone too low for all of it as it is drawn: everything stands closer, and the café is small. */
export const isLowTicket = (height: number) => height < ticketFrame.room;

/** How large the café is drawn against the board's. */
export const ticketStreet = (height: number, large: boolean) =>
  isLowTicket(height) ? 0.34 : large ? 0.65 : 1;

/**
 * The least room under the bubble. On a low phone with the usual text all of the ticket is in view: there
 * it is only the bubble's point, and the café stands in what the words leave.
 */
export const ticketGround = (height: number, large: boolean) =>
  isLowTicket(height) && !large
    ? ticketFrame.pointOut + 8
    : ticketFrame.street * ticketStreet(height, large);

/** The event's title: smaller where all of the ticket has to be in view on a low phone. */
export const ticketTitle = (height: number, large: boolean) =>
  isLowTicket(height) && !large ? 'section' : 'code';
