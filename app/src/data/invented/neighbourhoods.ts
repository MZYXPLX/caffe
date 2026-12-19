// Invented cafés in the neighbourhoods beyond the Explore map: Gulberg II, Model Town, DHA
// Phase 5, and (N8) Garden Town, Cantt and Johar Town. They are in the ranked lists and search (canvas 5a to 5c), not on the map, which shows
// the cafés near the customer. The names are made up; never add a real Lahore business.
import type { MapCafe } from '../types';
import { lanternModelTown } from './cafes';
import { at, made, METRES_A_MINUTE, place, rated, type CafeName } from './places';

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
export const GARDEN_TOWN = 'Garden Town';
export const CANTT = 'Cantt';
export const JOHAR_TOWN = 'Johar Town';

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

  // N8: three more neighbourhoods, so the neighbourhoods challenge can ask for five, as boards
  // 7.1, 11.3 and 11.4 draw it. Every café here has fewer than 5 reviews: "New" and unranked,
  // so the ranked lists (8.6 to 8.10) stay as they are.
  // Garden Town, to the south: Ayesha's third neighbourhood this month (Kiln House).
  far(made('Kiln House', GARDEN_TOWN), -300, -1300, {
    opens: at(8),
    closes: at(22),
    ...rated(4.5, 3),
  }),
  far(made('Quince', GARDEN_TOWN), 100, -1500, {
    opens: at(10),
    closes: at(23),
    ...rated(4.3, 2),
  }),

  // Cantt, to the north-east: the nearest neighbourhood Ayesha has not been to.
  far(made('Owlet', CANTT), 700, 600, {
    opens: at(7),
    closes: at(25),
    ...rated(4.4, 4),
  }),
  far(made('Bramblegate', CANTT), 1100, 900, {
    opens: at(9),
    closes: at(21),
    ...rated(4.2, 1),
  }),

  // Johar Town, to the south-west.
  far(made('Cinderwick', JOHAR_TOWN), -1300, -700, {
    opens: at(8),
    closes: at(23),
    ...rated(4.6, 2),
  }),
  far(made('Hollyhock', JOHAR_TOWN), -1500, -1000, {
    opens: at(11),
    closes: at(22),
    ...rated(4.1, 3),
  }),
];
