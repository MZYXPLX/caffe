// What the box over the map shows where it has no room for all of it: a very small phone with large text
// (5.11). It never cuts a line: its lines first move closer, and then the ones that matter least go, whole.
// The sheet and the page still have them, and a screen reader still says them.

/** One part of the box. */
export type BoxPart = {
  key: string;
  /** How tall it is, once it has been measured. */
  tall: number | undefined;
  /** How much it matters: 0 always shows, and the highest number is the first to go. */
  rank: number;
  /** It stands in the row of the part before it: with no gap of its own, and never without it. */
  inRow?: boolean;
};

/** The room around the parts and between them: as drawn, and moved closer. */
export const BOX_USUAL = { top: 8, gap: 6, bottom: 18 } as const;
export const BOX_CLOSE = { top: 2, gap: 2, bottom: 12 } as const;

export type BoxFit = { close: boolean; out: ReadonlySet<string> };

const NONE: ReadonlySet<string> = new Set();
/** All of it, as drawn. */
export const WHOLE: BoxFit = { close: false, out: NONE };

function needs(parts: readonly BoxPart[], around: { top: number; gap: number; bottom: number }) {
  const rows = parts.filter((part) => !part.inRow).length;
  const words = parts.reduce((sum, part) => sum + (part.tall ?? 0), 0);
  return around.top + words + Math.max(0, rows - 1) * around.gap + around.bottom;
}

/** What of the box shows in `room`. Until every part is measured, all of it does. */
export function fitBox(parts: readonly BoxPart[], room: number): BoxFit {
  if (parts.some((part) => part.tall === undefined)) return WHOLE;
  if (needs(parts, BOX_USUAL) <= room) return WHOLE;
  // The most important first, and after one that has no room a smaller one may still have it.
  const kept = parts.filter((part) => part.rank === 0);
  for (const part of parts.filter((one) => one.rank > 0).sort((a, b) => a.rank - b.rank)) {
    if (part.inRow && !kept.includes(parts[parts.indexOf(part) - 1]!)) continue;
    if (needs([...kept, part], BOX_CLOSE) <= room) kept.push(part);
  }
  return {
    close: true,
    out: new Set(parts.filter((part) => !kept.includes(part)).map((part) => part.key)),
  };
}
