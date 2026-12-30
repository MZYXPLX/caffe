// The line above the map and the list behind it (docs/LAUNCH-FLOWS.md, flow 3): which of what is on in
// the city is around the person. One function for both, so that they cannot differ.
import { areaGroup } from '../lib/areas';
import type { NearEvent, NearHangout, NearHangouts } from './types/hangouts';

export type NearRow =
  { kind: 'hangout'; hangout: NearHangout } | { kind: 'event'; event: NearEvent };

export type NearLine = {
  /** Hangouts that are on now. */
  now: number;
  /** All the hangouts of the next 7 days, with the ones that are on now. */
  week: number;
  /** Events of the next 7 days; none for verified people. */
  events: number;
  /** "Gulberg", for "in Gulberg"; null where the person's part of the city is not known. */
  group: string | null;
  /** On now first, then the soonest: exactly what was counted. */
  rows: NearRow[];
};

/**
 * `area`: the neighbourhood the phone is in, or the person's own with location off. Around it is its
 * whole group. Something that names no area may be anywhere, so it counts only where `area` is not known
 * either: then the line is about the whole city.
 */
export function nearLine(near: NearHangouts, area: string | null): NearLine {
  const known = area && near.groups.find((g) => g.group === area || g.areas.includes(area));
  const group = known ? known.group : area && areaGroup(area);
  const isNear = (one: { group: string | null }) => group === null || one.group === group;
  const hangouts = near.hangouts.filter(isNear);
  const events = near.events.filter(isNear);
  const dayOf = (row: NearRow) =>
    row.kind === 'event' ? row.event.day : row.hangout.now ? '' : row.hangout.day;
  const rows: NearRow[] = [
    ...hangouts.map((hangout) => ({ kind: 'hangout' as const, hangout })),
    ...events.map((event) => ({ kind: 'event' as const, event })),
  ];
  return {
    now: hangouts.filter((h) => h.now).length,
    week: hangouts.length,
    events: events.length,
    group,
    // The order of the answer stays within a day.
    rows: rows.sort((a, b) => dayOf(a).localeCompare(dayOf(b))),
  };
}
