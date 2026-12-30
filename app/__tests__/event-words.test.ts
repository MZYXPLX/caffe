// What an event is called, and where it is said to be, for somebody who may not know its café: the rules of
// docs/contracts/events-access.md, "What a title gives away", as supabase/tests/260_event_words_told.test.sql
// has them for the server.
import { readFileSync } from 'fs';
import { join } from 'path';

import { eventBy, namesPlace, ORDINARY_WORDS, saysTime } from '../src/data/eventDay';
import { CITY_CAFES } from '../src/data/invented';
import { nearEventsOf } from '../src/data/sim/read';
import {
  announcementTells,
  placeWarnings,
  shownArea,
  shownTitle,
} from '../src/data/sim/rules/eventAccess';
import { shownAreaOf } from '../src/data/sim/rules/hangouts';
import type { SimCommunityEvent, World } from '../src/data/sim/types';
import { BOARD_START, homeView } from '../testing/world';

const world0: World = homeView('ayesha').world;
const TONIGHT = world0.communities.events.find((e) => e.id === 'margin-notes')!;

/** Margin Notes' event of tonight as it is here, with others beside it. */
const withEvents = (...events: SimCommunityEvent[]): World => ({
  ...world0,
  communities: {
    ...world0.communities,
    events: [
      ...world0.communities.events.filter((e) => !events.some((x) => x.id === e.id)),
      ...events,
    ],
  },
});

test('the server has the same ordinary words', () => {
  const file = '../../supabase/migrations/20270126170000_event_titles.sql';
  const list = readFileSync(join(__dirname, file), 'utf8').split('$words$')[1]!;
  expect([...ORDINARY_WORDS]).toEqual(list.trim().split(/\s+/));
});

test.each([
  ['Sorrel & Rye', 'Sorrel mornings', true],
  ['Sorrel & Rye', "SORREL'S night", true],
  ['Sorrel & Rye', 'Rye bread for all', false],
  ['The Old Mill', 'Mill at night', true],
  ['The Old Mill', 'Old books', false],
  ['Winter Garden', 'Winter read', false],
  ['Winter Garden', 'Evening at Winter Garden', true],
  ['Tea House', 'Tea and poems', false],
  ['Zoé’s Kitchen', 'Zoe reads', true],
  ['Zoé’s Kitchen', 'Kitchen stories', false],
])('%s in "%s": %s', (name, title, named) => expect(namesPlace(title, [name])).toBe(named));

test.each(['Doors 7', '7-9 this evening', '7 to 9', 'after 7', '7 baje', '7ish', 'See you @7'])(
  '"%s" says a time',
  (text) => expect(saysTime(text)).toBe(true),
);
test.each(['seven thirty', '1900 hrs', '19h', 'شام 7 بجے', 'Chapters 7 to 9, from 7 to 9'])(
  '"%s" says one too',
  (text) => expect(saysTime(text)).toBe(true),
);
test.each(['Bring 2 books', 'It lasts 2 hours', 'We are 7 already', 'Read chapter 19 before'])(
  '"%s" says none',
  (text) => expect(saysTime(text)).toBe(false),
);
test.each(['Look at page 12', 'We read chapters 7 to 9', 'One more thing: a mug'])(
  'nor does "%s"',
  (text) => expect(saysTime(text)).toBe(false),
);

describe('the title', () => {
  test('is always the community’s name where it gives the café away', () => {
    expect(eventBy('Fernhouse Readers')).toBe('An event by Fernhouse Readers');
    const event = { ...TONIGHT, cafeId: 'fernhouse', title: 'Fernhouse by candle' };
    expect(shownTitle(world0, event)).toBe('An event by Margin Notes');
  });

  test('is checked against every café of the run', () => {
    const run = { ...TONIGHT, seriesId: 'run-1', title: 'Fernhouse mornings', cafeId: 'lantern' };
    const next = { ...run, id: 'next', cafeId: 'fernhouse' };
    expect(shownTitle(withEvents(run), run)).toBe('Fernhouse mornings');
    expect(shownTitle(withEvents(run, next), run)).toBe('An event by Margin Notes');
  });

  test('and against a café that is asked to take it over, as an announcement is', () => {
    const change = {
      cafeId: 'fernhouse',
      startsAt: TONIGHT.startsAt,
      endsAt: TONIGHT.endsAt,
      requestedAt: TONIGHT.startsAt,
      answerBy: TONIGHT.endsAt,
    };
    const event = { ...TONIGHT, title: 'Fernhouse mornings', change };
    const world = withEvents(event);
    expect(shownTitle(world, event)).toBe('An event by Margin Notes');
    const said = { communityId: event.communityId, eventId: null, text: 'Soon at Fernhouse' };
    expect(announcementTells(world, said)).toBe(true);
    expect(announcementTells(withEvents({ ...event, change: null }), said)).toBe(
      world0.communities.events.some(
        (e) => e.communityId === event.communityId && e.cafeId === 'fernhouse',
      ),
    );
  });
});

describe('the neighbourhood', () => {
  test('is said as for hangouts, whichever café it is', () => {
    for (const { id, area, city } of CITY_CAFES) {
      expect(shownArea(id)).toBe(shownAreaOf(area) ?? city);
      expect(placeWarnings(`A walk in ${area}`, id)).toEqual(
        shownAreaOf(area) === area ? [] : ['cafe'],
      );
    }
  });

  test('and is never one with fewer than three cafés', () => {
    const cafesIn = (area: string) => CITY_CAFES.filter((c) => c.area === area).length;
    const areas = new Set(CITY_CAFES.map((c) => c.area));
    const verification = { ...world0.verification, people: {} };
    const said = nearEventsOf({ ...world0, verification }, BOARD_START).map((e) => e.area);
    expect(said.length).toBeGreaterThan(0);
    for (const area of said) if (area && areas.has(area)) expect(cafesIn(area)).toBeGreaterThan(2);
  });
});
