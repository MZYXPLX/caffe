// The door of an event for its hosts (11.3 to 11.8, 11.11, 11.12): the scanner and what it says, marking by hand,
// and the event's page after it. Zara Iqbal hosts Margin Notes' October read at Juniper, 9 to 11 pm, with 14
// people who have a place. `read` hands the scanner one of its simulated tickets, as the camera would.
import { AYESHA, MARGIN_NOTES, MARGIN_NOTES_EVENT } from '../../invented';
import { setTimeOfDay, skipAhead } from '../actions';
import { setConnection } from '../connection';
import { doorCodes } from '../scans';
import { updateWorld } from '../store';
import { HOUR_MS } from '../time';
import { board, fresh, minutes, type BoardRoute, type BoardSection } from './kit';
import { atTheDoor, ZARA } from './organiser';

const route = (path: string, params: Record<string, string> = {}): BoardRoute => ({
  pathname: `/organiser/[communityId]/event/[eventId]${path}`,
  params: { communityId: MARGIN_NOTES, eventId: MARGIN_NOTES_EVENT, ...params, at: fresh() },
});

const door = () => atTheDoor();
const over = (hours: number) => async () => {
  await atTheDoor(12);
  await setTimeOfDay(minutes(23, 20));
  if (hours > 0) await skipAhead(hours * HOUR_MS);
};

/** Ayesha came, was not scanned, and Zara marked her. Fatima was not there. */
const oneMarked = async () => {
  await over(0)();
  updateWorld(({ communities }) => {
    const event = communities.events.find((e) => e.id === MARGIN_NOTES_EVENT)!;
    const mark = {
      eventId: event.id,
      userId: AYESHA.id,
      how: 'hand',
      setBy: ZARA,
      tryId: null,
    } as const;
    return {
      communities: {
        ...communities,
        attendance: [...communities.attendance, { ...mark, at: event.startsAt }],
      },
    };
  });
};

/** The scanner's answer to one of its simulated tickets, by what the list calls it. */
const answer = (label: string, read: string) => board(label, door, () => route('/scan', { read }));

export const DOOR_SECTIONS: BoardSection[] = [
  {
    title: 'The door, for hosts',
    note: 'Tuesday at 9:40 pm, Zara Iqbal at the door of the October read. For 11.11 and 11.12 use a phone 360 wide, and for 11.12 set the text to its largest.',
    boards: [
      board('11.4 The scanner', door, () => route('/scan')),
      board('11.4 The scanner, a phone without a camera', door, () =>
        route('/scan', { camera: 'drawn' }),
      ),
      board('11.5 A good scan', door, () =>
        route('/scan', { read: doorCodes(MARGIN_NOTES_EVENT)[0]!.label }),
      ),
      board('11.5 A good scan, for a film: two guests, one after the other', door, () =>
        route('/scan', {
          guests: doorCodes(MARGIN_NOTES_EVENT)
            .slice(0, 2)
            .map(({ label }) => label)
            .join('|'),
        }),
      ),
      answer('11.6 The scanner, already used', 'Already used'),
      answer('11.6 The scanner, payment not confirmed', 'Payment not confirmed'),
      answer('11.6 The scanner, for another event', 'For another event'),
      answer('11.6 The scanner, out of date', 'Out of date'),
      answer('11.6 The scanner, a punch card', 'A punch card'),
      answer('11.6 The scanner, a guest who gave up their place', 'Gave up their place'),
      answer('11.6 The scanner, somebody who blocked you', 'Somebody who blocked you'),
      board('11.3 The scanner, no camera allowed', door, () => route('/scan', { camera: 'ask' })),
      board('11.3 The scanner, the camera off for good', door, () =>
        route('/scan', { camera: 'refused' }),
      ),
      board(
        '11.3 The scanner, no internet',
        async () => {
          await atTheDoor();
          await setConnection('offline');
        },
        () => route('/scan'),
      ),
      board('11.11 The scanner, 360 wide', door, () => route('/scan')),
      board('11.12 The scanner, 360 wide with the largest text', door, () => route('/scan')),
      board('11.7 Marking by hand', over(0), () => route('/mark')),
      board('11.7 Marking by hand, somebody marked', oneMarked, () => route('/mark')),
      board('11.7 Marking by hand, the next day', over(12), () => route('/mark')),
      board('11.7 Marking by hand, no longer', over(24), () => route('/mark')),
      board('11.8 The event is over', over(0), () => route('')),
      board('11.8 The event is over, the number is final', over(24), () => route('')),
    ],
  },
];
