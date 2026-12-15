// Invented cafés in the neighbourhoods beyond the Explore map: Gulberg II, Model Town and DHA
// Phase 5. They are in the ranked lists and search (canvas 5a to 5c), not on the map, which shows
// the cafés near the customer. The names are made up; never add a real Lahore business.
import type { MapCafe } from '../types';
import { lanternModelTown } from './cafes';
import { at, made, place, rated, type CafeName } from './places';

/** An invented walking pace, in metres a minute, for cafés too far for the map. */
const METRES_A_MINUTE = 78;

/** A café so many metres from the customer, with the walk that far takes. */
function far(
  cafe: CafeName,
  east: number,
  north: number,
  facts: Omit<Parameters<typeof place>[3], 'walkMinutes'>,
): MapCafe {
  const walkMinutes = Math.round(Math.hypot(east, north) / METRES_A_MINUTE);
  return place(cafe, east, north, { ...facts, walkMinutes });
}

export const GULBERG_II = 'Gulberg II';
export const MODEL_TOWN = 'Model Town';
export const DHA_PHASE_5 = 'DHA Phase 5';

export const FARTHER: MapCafe[] = [
  // Gulberg II, to the north: five cafés, one too new to rank (canvas 5b).
  far(made('Larkspur', GULBERG_II), 700, 1700, {
    opens: at(8),
    closes: at(22),
    ...rated(4.6, 64),
  }),
  far(made('Copperleaf', GULBERG_II), 1100, 1500, {
    opens: at(9),
    closes: at(23),
    slots: 8,
    ...rated(4.4, 38),
  }),
  far(made('Halfmoon', GULBERG_II), 400, 2100, {
    opens: at(10),
    closes: at(24),
    ...rated(4.2, 22),
  }),
  far(made('Pebblestone', GULBERG_II), 1300, 2000, {
    opens: at(7),
    closes: at(15),
    slots: 10,
    ...rated(4, 15),
  }),
  far(made('Thistle', GULBERG_II), 900, 2300, {
    opens: at(8),
    closes: at(20),
    ...rated(4.7, 3),
  }),

  // Model Town, to the south-west, with Ferrow (on the map). Lantern's second café shares the
  // customer's Lantern card, so its reward is ready here too (D48).
  far(lanternModelTown, -2200, -3200, {
    opens: at(8),
    closes: at(23),
    slots: 8,
    punches: 8,
    ...rated(4.3, 52),
  }),
  far(made('Brambling', MODEL_TOWN), -1700, -3400, {
    opens: at(9),
    closes: at(21),
    ...rated(4.2, 30),
  }),
  far(made('Dovecote', MODEL_TOWN), -2500, -2700, {
    opens: at(10),
    closes: at(22),
    ...rated(4.4, 2),
  }),

  // DHA Phase 5, to the south-east: a long way on foot.
  far(made('Tidewater', DHA_PHASE_5), 4800, -5200, {
    opens: at(8),
    closes: at(24),
    ...rated(4.5, 71),
  }),
  far(made('Kestrel', DHA_PHASE_5), 5300, -4700, {
    opens: at(9),
    closes: at(23),
    slots: 8,
    ...rated(4.3, 44),
  }),
  far(made('Wrenfield', DHA_PHASE_5), 5000, -5800, {
    opens: at(8),
    closes: at(19),
    ...rated(4.1, 12),
  }),
];
