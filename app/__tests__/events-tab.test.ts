// Which event is on top of the Communities tab and which are in the rest of the week (12.1, 12.2).
import { dayOnlyCafe, endOfDay } from '../src/data/eventDay';
import { eventsTabOf } from '../src/data/eventsTab';
import type { EventCard } from '../src/data/types';

/** Tuesday 15 December 2026 in Lahore, which is five hours ahead all year. */
const at = (day: number, hour: number, minute = 0) =>
  Date.UTC(2026, 11, 15 + day, hour - 5, minute);
const NOW = at(0, 17);

function event(
  id: string,
  from: number,
  more: Partial<EventCard> & { by?: string; hours?: number } = {},
): EventCard {
  const { by = 'Tuesday Boards', hours = 2, ...rest } = more;
  return {
    id,
    title: id,
    community: { id: by, name: by },
    cafe: { ...dayOnlyCafe('Gulberg III', 'corner'), id: 'grove', name: 'Grove Coffee' },
    startsAt: new Date(from).toISOString(),
    endsAt: new Date(from + hours * 3_600_000).toISOString(),
    phase: 'upcoming',
    going: 3,
    capacity: 10,
    placesLeft: 7,
    mine: { status: 'none' },
    ...rest,
  } as EventCard;
}

/** As somebody who is not verified has it: the day and no more. */
const locked = (id: string, day: number, by: string): EventCard => {
  const from = at(day, 0);
  return event(id, from, {
    by,
    dayOnly: true,
    endsAt: endOfDay(new Date(from).toISOString()),
  } as Partial<EventCard> & { by: string });
};

const nobody = () => false;
const ids = ({ top, week }: { top: EventCard | null; week: EventCard[] }) => [
  top?.id ?? null,
  week.map((e) => e.id),
];

test('the next to start today is on top, the rest of the week under it, for somebody in nothing', () => {
  const events = [
    event('friday', at(3, 18)),
    event('late', at(0, 21)),
    event('soon', at(0, 19)),
    event('tomorrow', at(1, 11)),
  ];
  expect(ids(eventsTabOf(events, nobody, NOW))).toEqual(['soon', ['late', 'tomorrow', 'friday']]);
});

test('your own of today comes before one that starts sooner; your own of tomorrow does not', () => {
  const events = [
    event('soon', at(0, 19)),
    event('mine', at(0, 21), { by: 'Margin Notes' }),
    event('mine tomorrow', at(1, 11), { by: 'Open Verse' }),
  ];
  const inBoth = (id: string) => ['Margin Notes', 'Open Verse'].includes(id);
  expect(ids(eventsTabOf(events, inBoth, NOW))).toEqual(['mine', ['soon', 'mine tomorrow']]);
  expect(ids(eventsTabOf(events, (id) => id === 'Open Verse', NOW))[0]).toBe('soon');
});

test('a place counts as yours, also one that is held; a place in the queue or an answer to come does not', () => {
  const top = (status: string) => {
    const mine = { status } as EventCard['mine'];
    return eventsTabOf([event('soon', at(0, 19)), event('b', at(0, 21), { mine })], nobody, NOW)
      .top!.id;
  };
  expect(['going', 'held', 'waitlist', 'pending', 'declined'].map(top)).toEqual([
    'b',
    'b',
    'soon',
    'soon',
    'soon',
  ]);
});

test('it stays on top while it is on, and goes when it is over', () => {
  const events = [
    event('on', at(0, 16), { by: 'Margin Notes', phase: 'now' }),
    event('next', at(0, 20), { by: 'Margin Notes' }),
  ];
  const tab = (now: number) => ids(eventsTabOf(events, () => true, now));
  expect(tab(NOW)).toEqual(['on', ['next']]);
  expect(tab(at(0, 17, 59))).toEqual(['on', ['next']]);
  expect(tab(at(0, 18))).toEqual(['next', []]);
  expect(tab(at(0, 22))).toEqual([null, []]);
});

test('one that began before midnight is still today’s', () => {
  const events = [event('night', at(0, 23)), event('morning', at(1, 9))];
  expect(ids(eventsTabOf(events, nobody, at(1, 0, 30)))).toEqual(['night', ['morning']]);
});

test('nothing today: the first day that has one, chosen the same way, however far it is', () => {
  const events = [
    event('friday early', at(3, 15)),
    event('friday mine', at(3, 19), { by: 'Margin Notes' }),
    event('saturday', at(4, 12), { by: 'Margin Notes' }),
  ];
  const mine = (id: string) => id === 'Margin Notes';
  expect(ids(eventsTabOf(events, mine, NOW))).toEqual([
    'friday mine',
    ['friday early', 'saturday'],
  ]);
  expect(ids(eventsTabOf([event('far', at(20, 15))], nobody, NOW))).toEqual(['far', []]);
});

test('the week is seven days, today the first, and has nothing cancelled in it', () => {
  const events = [
    event('today', at(0, 19)),
    event('called off', at(1, 19), { phase: 'cancelled' }),
    event('last evening', at(6, 23)),
    event('eighth day', at(7, 0)),
  ];
  expect(ids(eventsTabOf(events, nobody, NOW))).toEqual(['today', ['last evening']]);
  expect(ids(eventsTabOf([event('off', at(0, 19), { phase: 'cancelled' })], nobody, NOW))).toEqual([
    null,
    [],
  ]);
});

test('who knows only the day gets the order of the names, and the same answer all day', () => {
  const events = [
    locked('w', 1, 'Second Draft'),
    locked('t', 0, 'Tuesday Boards'),
    locked('m', 0, 'Margin Notes'),
    locked('a', 1, 'Open Verse'),
  ];
  const all = ['m', ['t', 'a', 'w']];
  for (const hour of [0, 9, 17, 23]) {
    expect(ids(eventsTabOf(events, nobody, at(0, hour, 1)))).toEqual(all);
  }
  expect(ids(eventsTabOf(events, (id) => id === 'Tuesday Boards', NOW))).toEqual([
    't',
    ['m', 'a', 'w'],
  ]);
  expect(ids(eventsTabOf(events, nobody, at(1, 0)))).toEqual(['a', ['w']]);
});
