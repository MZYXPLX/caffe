/** "Show my card" (9.1): the pink frame around the code, and the café standing under its point. */
export const passFrame = {
  size: 300,
  radius: 28,
  /** Pink around the white tile. */
  border: 12,
  tileRadius: 17,
  /** The code in its tile, with white around it for the scanner. */
  code: 231,
  /** The square that makes the point under the frame, turned by 45 degrees, and how far it stands out. */
  point: 34,
  pointOut: 12,
  /** The time left stands this much in from the frame's edges, over it. */
  timerInset: 4,
  timerBar: 4,
  /** The least room under the frame for the café on its street. */
  street: 156,
  /** On a phone less tall than this the café is smaller, so that what stands under it stays in view. */
  room: 740,
} as const;
