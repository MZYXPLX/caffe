// D73: within 150 m the punch card opens at a café with an event on, even while the café shows as closed.
import { POSITION, spotAt } from '../src/data/invented';
import { exploreOf, type View } from '../src/data/sim/read';
import { seedWorld } from '../src/data/sim/seed';
import { cafeButtons, hoursStatus, isHere } from '../src/lib/cafe';
import { lahoreMoment } from '../src/lib/lahore';
import { BOARD_START } from '../testing/world';

/** The world at a time on the board day (Juniper closes 10 pm; the read is 9 to 11). */
const at = (hour: number, minute = 0, place = spotAt('juniper')) => {
  const now = lahoreMoment(2026, 11, 15, hour, minute);
  const view: View = { world: seedWorld(BOARD_START, 0), now, position: place };
  return exploreOf(view).cafes.find((c) => c.id === 'juniper')!;
};

it('shows the card while Juniper is closed and the event is on, and after it', () => {
  const juniper = at(22, 15);
  expect(hoursStatus(juniper, 22 * 60 + 15)).toBe('closed');
  expect(cafeButtons(spotAt('juniper'), juniper)[0]).toBe('showCard');
  expect(cafeButtons(spotAt('juniper'), at(23, 30))[0]).toBe('showCard');
});

it('still routes from further than 150 m, event or not', () => {
  expect(isHere(POSITION, at(22, 15))).toBe(false);
  expect(cafeButtons(POSITION, at(22, 15))[0]).toBe('route');
});
