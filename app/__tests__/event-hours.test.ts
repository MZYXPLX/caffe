// When an event may be held at a café (13.5), past midnight too: the same cases as the server's own test of
// `private.inside_cafe_hours`, so that the picker offers what the server takes.
import { endChoices, startChoices } from '../src/components/organiser/when';
import { weekHoursOf } from '../src/data/live/eventLife';
import { insideHours, type CafeHours } from '../src/lib/eventHours';
import { lahoreMoment } from '../src/lib/lahore';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
type Span = [string, string];
/** A café with these hours on every day but the ones left out. */
const cafe = (spans: Span[], without: string[] = []): CafeHours => ({
  opens: 0,
  closes: 0,
  week: weekHoursOf(
    Object.fromEntries(DAYS.filter((day) => !without.includes(day)).map((day) => [day, spans])),
  ),
});
/** 1 January 2027 is a Friday. */
const at = (date: number, hour: number, minute = 0) => lahoreMoment(2027, 0, date, hour, minute);

const DAY_AND_NIGHT: Span[] = [['00:00', '00:00']];
const LATE: Span[] = [['09:00', '02:00']];
const DAYTIME: Span[] = [['09:00', '23:00']];

it.each([
  ['open day and night: 10 pm to 1 am', cafe(DAY_AND_NIGHT), at(1, 22), at(2, 1), true],
  ['from Sunday to Monday', cafe(DAY_AND_NIGHT), at(3, 23), at(4, 2), true],
  ['a whole day', cafe(DAY_AND_NIGHT), at(1, 0), at(2, 0), true],
  ['closed on Saturday: until midnight', cafe(DAY_AND_NIGHT, ['sat']), at(1, 22), at(2, 0), true],
  ['and no longer', cafe(DAY_AND_NIGHT, ['sat']), at(1, 22), at(2, 0, 30), false],
  ['closed on Friday', cafe(DAY_AND_NIGHT, ['fri']), at(1, 22), at(2, 1), false],
  ['open until 2: until 2', cafe(LATE), at(1, 22), at(2, 2), true],
  ['not over the hours it is closed', cafe(LATE), at(1, 22), at(2, 2, 30), false],
  ['after midnight by the day before', cafe(LATE), at(2, 0, 30), at(2, 1, 30), true],
  ['open until 11 pm: until 11 pm', cafe(DAYTIME), at(1, 21), at(1, 23), true],
  ['not past midnight', cafe(DAYTIME), at(1, 21), at(2, 1), false],
  [
    'until midnight, and again from midnight to 2: one stretch',
    cafe([
      ['00:00', '02:00'],
      ['09:00', '00:00'],
    ]),
    at(1, 22),
    at(2, 2),
    true,
  ],
  [
    'a break is a break',
    cafe([
      ['09:00', '14:00'],
      ['16:00', '22:00'],
    ]),
    at(1, 13),
    at(1, 17),
    false,
  ],
  ['hours nobody knows stop nothing', cafe([]), at(1, 22), at(2, 4), true],
])('%s', (_, hours, start, end, fits) => {
  expect(insideHours(hours, start, end)).toBe(fits);
});

it('says the same where a café has one pair of hours for every day', () => {
  expect(insideHours({ opens: 0, closes: 24 * 60 }, at(1, 22), at(2, 1))).toBe(true);
  expect(insideHours({ opens: 9 * 60, closes: 23 * 60 }, at(1, 22), at(2, 1))).toBe(false);
});

it('the picker offers the hours past midnight at a café that never closes', () => {
  const day = at(1, 0);
  const open = cafe(DAY_AND_NIGHT);
  expect(startChoices(day, open, day - 1).every((choice) => choice.open)).toBe(true);
  const ends = endChoices(at(1, 22), open);
  expect(ends.at(-1)).toMatchObject({ at: at(2, 2), open: true });
  expect(ends.every((choice) => choice.open)).toBe(true);
});
