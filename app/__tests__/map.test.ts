// S1 step 8: the scroll-up map's rules with nothing drawn (D57, canvas 3a to 3f, C1a to C1c and
// the map guide): the order up the map with location on and off, the filters, hut colours,
// labels and the card's lines, and how a drag, a flick and the ends move the map.
import type { MapEvent } from '../src/data';
import { lotScene } from '../src/components/explore/EmptyLot';
import { POSITION } from '../src/data/invented/explore';
import {
  closedNearby,
  eventDay,
  eventHours,
  eventsAt,
  eventWhen,
  focusMeta,
  focusNote,
  focusOffer,
  goingText,
  hasDiamond,
  hutTone,
  isOpen,
  labelText,
  mapOrder,
  markedEvents,
  NO_FILTERS,
  nothingOpen,
  opensFirst,
  shownCafes,
  spokenCafe,
  statusText,
  subLine,
  timeOfDay,
  weekday,
} from '../src/lib/map/cafes';
import { toGround } from '../src/lib/map/geo';
import {
  asideAmount,
  asideShift,
  nameLeft,
  nameOnTheWay,
  clearOfBanner,
  marksAt,
  namedAmount,
  passesButtons,
  columnAt,
  columnBetween,
  columns,
  dragTo,
  frontRow,
  isWrongWay,
  pastEnd,
  labelStrength,
  markStrength,
  rowGround,
  rowStrength,
  ROW,
  swipeTo,
} from '../src/lib/map/scroll';
import {
  BAND,
  BAND_ABOVE,
  BAND_BELOW,
  bandsOfMap,
  bandsOnScreen,
  cafeCell,
  INK,
  streetBand,
  streetMap,
  streetWindow,
} from '../src/lib/map/streets';
import { besideShift } from '../src/components/map/ScrollMap';
import { lahoreMoment } from '../src/lib/lahore';
import { colors, mixColor, STREET_INK } from '../src/theme';
import { boardExplore } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

const data = boardExplore();
const off = boardExplore('locationOff');
const night = boardExplore('nothingOpen');
const cafe = (id: string) => data.cafes.find((c) => c.id === id)!;
const ids = (cafes: { id: string }[]) => cafes.map((c) => c.id);
const at = (hour: number, minute = 0) => hour * 60 + minute;
/** A Monday, so "later this week" days have fixed names. */
const MONDAY = new Date(lahoreMoment(2026, 11, 14));

describe('the order up the map', () => {
  it('stands the nearest café at the front with location on (canvas 3a)', () => {
    expect(ids(mapOrder(data))).toEqual([
      'grove-coffee',
      'fernhouse',
      'juniper',
      'lantern',
      'saltbox',
      'nightjar',
      'oakline',
      'tiller',
      'sable',
      'marigold',
      'ferrow',
    ]);
  });

  it('stands the best ranked café at the front with location off (canvas 3e)', () => {
    expect(ids(mapOrder(off)).slice(0, 4)).toEqual([
      'oakline',
      'grove-coffee',
      'ferrow',
      'lantern',
    ]);
    expect(off.cafes.every((c) => c.walkMinutes === null)).toBe(true);
  });

  it('puts cafés not ranked yet behind the ranked ones', () => {
    const fresh = {
      ...off,
      cafes: off.cafes.map((c) => (c.id === 'oakline' ? { ...c, rank: null } : c)),
    };
    expect(mapOrder(fresh).at(-1)!.id).toBe('oakline');
  });
});

describe('filters', () => {
  it('shows every café with no filter on, the closed one too', () => {
    expect(shownCafes(data, NO_FILTERS)).toHaveLength(11);
    expect(ids(shownCafes(data, NO_FILTERS))).toContain('saltbox');
  });

  it('takes closed cafés off with Open now, and the rest close up in order', () => {
    const open = ids(shownCafes(data, { ...NO_FILTERS, openNow: true }));
    expect(open).not.toContain('saltbox');
    expect(open.slice(0, 5)).toEqual([
      'grove-coffee',
      'fernhouse',
      'juniper',
      'lantern',
      'nightjar',
    ]);
  });

  it('keeps only your cards with My cards', () => {
    expect(ids(shownCafes(data, { ...NO_FILTERS, myCards: true }))).toEqual([
      'grove-coffee',
      'lantern',
      'oakline',
      'ferrow',
    ]);
  });

  it('keeps only cafés with an event this week with Events on (C1a)', () => {
    // Fernhouse has no punch card and is the nearest of the three.
    expect(ids(shownCafes(data, { ...NO_FILTERS, events: true }))).toEqual([
      'fernhouse',
      'juniper',
      'nightjar',
    ]);
    const two = boardExplore('eventsTwo');
    expect(ids(shownCafes(two, { ...NO_FILTERS, events: true }))).toEqual([
      'grove-coffee',
      'juniper',
    ]);
    expect(shownCafes(boardExplore('eventsNone'), { ...NO_FILTERS, events: true })).toEqual([]);
  });

  it('leaves nothing on the map at night with Open now on (3d)', () => {
    expect(nothingOpen(night)).toBe(true);
    expect(shownCafes(night, { ...NO_FILTERS, openNow: true })).toEqual([]);
    expect(opensFirst(closedNearby(night), night.clock)!.name).toBe('Grove Coffee');
  });
});

describe('the line under the title', () => {
  const some = (n: number) => data.cafes.slice(0, n);
  const walks = (...minutes: number[]) =>
    minutes.map((walkMinutes, i) => ({ ...data.cafes[i]!, walkMinutes }));

  it('says "nearby" only while every café shown is within a 20 min walk', () => {
    expect(subLine(data, NO_FILTERS, walks(4, 12, 20))).toBe('Gulberg III · 3 cafés nearby');
    expect(subLine(data, NO_FILTERS, walks(4, 12, 21))).toBe('Gulberg III · 3 cafés');
    expect(subLine(data, NO_FILTERS, data.cafes)).toBe('Gulberg III · 11 cafés');
    expect(subLine(data, { ...NO_FILTERS, openNow: true }, walks(9))).toBe(
      'Gulberg III · 1 café nearby',
    );
  });

  it('leaves "this week" out where a larger text would cut it (5.6, 5.7)', () => {
    expect(subLine(data, { ...NO_FILTERS, events: true }, some(2), true)).toBe(
      'Gulberg III · 2 cafés with events',
    );
  });

  it('says what else is on', () => {
    expect(subLine(data, { ...NO_FILTERS, myCards: true }, some(3))).toBe(
      'Gulberg III · 3 cafés with your card',
    );
    expect(subLine(off, NO_FILTERS, off.cafes)).toBe('Gulberg III · location is off');
    expect(subLine(night, { ...NO_FILTERS, openNow: true }, [])).toBe('Gulberg III · 3:10\u00a0am');
    expect(subLine(data, { ...NO_FILTERS, events: true }, some(2))).toBe(
      'Gulberg III · 2 cafés with events this week',
    );
    expect(subLine(data, { ...NO_FILTERS, events: true }, [])).toBe(
      'Gulberg III · no events this week',
    );
  });
});

describe('opening hours', () => {
  it('knows open from closed, past midnight too', () => {
    expect(isOpen({ opens: at(9), closes: at(18) }, at(17))).toBe(true);
    expect(isOpen({ opens: at(9), closes: at(18) }, at(18))).toBe(false);
    expect(isOpen({ opens: at(16), closes: at(25) }, at(0, 30))).toBe(true);
  });

  it('says it as the board does', () => {
    expect(statusText(cafe('grove-coffee'), at(17))).toBe('Open until 6\u00a0pm');
    expect(statusText(cafe('saltbox'), at(17))).toBe('Closed · opens 8\u00a0am');
    expect(statusText(cafe('nightjar'), at(17))).toBe('Open until 1\u00a0am');
    expect(statusText({ opens: 0, closes: at(24) }, at(3))).toBe('Open 24 hours');
    expect(timeOfDay(at(24))).toBe('12\u00a0am');
    expect(timeOfDay(at(7, 30))).toBe('7:30\u00a0am');
  });
});

describe('huts and labels', () => {
  it('is pink for a card, cyan for a challenge, white otherwise', () => {
    expect(hutTone(cafe('grove-coffee'))).toBe('pink');
    // Ayesha has two new cafés left to try: the nearest two are Juniper and Saltbox (D107).
    expect(hutTone(cafe('juniper'))).toBe('cyan');
    expect(hutTone(cafe('saltbox'))).toBe('cyan');
    expect(hutTone(cafe('nightjar'))).toBe('white');
    // A card keeps the café pink, even where a challenge counts.
    expect(hutTone({ ...cafe('grove-coffee'), challenge: true })).toBe('pink');
  });

  it('puts the small diamond on the cafés a challenge still needs (5.12, D107)', () => {
    expect(hasDiamond({ ...cafe('grove-coffee'), challenge: true })).toBe(true);
    expect(hasDiamond(cafe('grove-coffee'))).toBe(false);
    expect(hasDiamond(cafe('lantern'))).toBe(false);
    expect(hasDiamond(cafe('juniper'))).toBe(true);
    expect(hasDiamond(cafe('nightjar'))).toBe(false);
  });

  it('labels the café in focus by name, the rest with the walk or the next event', () => {
    const now = at(17);
    expect(labelText(cafe('juniper'), { now, focus: true, when: null })).toBe('Juniper');
    expect(labelText(cafe('juniper'), { now, focus: false, when: null })).toBe('Juniper · 7 min');
    expect(labelText(cafe('juniper'), { now, focus: false, when: '9\u00a0pm' })).toBe(
      'Juniper · 9\u00a0pm',
    );
    expect(labelText(cafe('saltbox'), { now, focus: true, when: null })).toBe('Saltbox · Closed');
    expect(
      labelText(
        off.cafes.find((c) => c.id === 'juniper')!,
        { now, focus: false, when: null },
      ),
    ).toBe('Juniper');
  });

  it('gives every hut spoken words, never colour alone', () => {
    expect(spokenCafe(cafe('grove-coffee'), at(17))).toBe(
      'Grove Coffee, your card, 4 min walk, open until 6\u00a0pm',
    );
    expect(spokenCafe(cafe('juniper'), at(17))).toBe(
      'Juniper, counts toward your challenge, Try 3 new cafés with a punch card, 7 min walk, open until 10\u00a0pm',
    );
    expect(spokenCafe({ ...cafe('juniper'), challenge: false }, at(17))).toBe(
      'Juniper, 7 min walk, open until 10\u00a0pm',
    );
    expect(spokenCafe(cafe('lantern'), at(17))).toBe(
      'Lantern, your card, reward ready, 9 min walk, open until 11\u00a0pm',
    );
    expect(spokenCafe({ ...cafe('saltbox'), challenge: false }, at(17))).toBe(
      'Saltbox, 10 min walk, closed, opens 8\u00a0am',
    );
  });
});

describe('the card over the map', () => {
  it('says the walk, the hours and the place in the order', () => {
    expect(focusMeta(cafe('grove-coffee'), at(17), 1, 10)).toEqual([
      '4 min walk · Open until 6\u00a0pm · 1 of 10',
    ]);
    const oakline = off.cafes.find((c) => c.id === 'oakline')!;
    expect(focusMeta(oakline, at(17), 1, 11)).toEqual([
      'Open until 11\u00a0pm · #1 in Gulberg · 1 of 11',
    ]);
    // On its own there is no order to have a place in.
    expect(focusMeta(cafe('grove-coffee'), at(17), 1, 1)).toEqual([
      '4 min walk · Open until 6\u00a0pm',
    ]);
  });

  it('gives hours nobody confirmed a line of their own (5.15)', () => {
    const general = { ...cafe('juniper'), hoursConfirmed: false };
    expect(focusMeta(general, at(17), 2, 10)).toEqual([
      '7 min walk · 2 of 10',
      'Open until 10\u00a0pm · Not confirmed',
    ]);
    expect(focusMeta(general, at(17), 1, 1, true)).toEqual([
      '7 min walk',
      'Open until 10\u00a0pm · Not confirmed',
    ]);
    expect(spokenCafe({ ...general, challenge: false }, at(17))).toBe(
      'Juniper, 7 min walk, open until 10\u00a0pm, not confirmed',
    );
  });

  it('gives the walk and the hours a line each with large text, and leaves the order out (5.11)', () => {
    expect(focusMeta(cafe('grove-coffee'), at(17), 1, 10, true)).toEqual([
      '4 min walk',
      'Open until 6\u00a0pm',
    ]);
    const oakline = off.cafes.find((c) => c.id === 'oakline')!;
    expect(focusMeta(oakline, at(17), 1, 11, true)).toEqual([
      'Open until 11\u00a0pm',
      '#1 in Gulberg',
    ]);
  });

  it('says what the punch card gives until the person holds one (5.14)', () => {
    const juniper = { ...cafe('juniper'), slots: 6, rewardText: '6 punches = 1 free drink' };
    expect(focusOffer(juniper)).toBe('6 punches = 1 free drink');
    // The café's own words may not have come with the map.
    expect(focusOffer({ ...juniper, rewardText: undefined })).toBe('6 punches = 1 reward');
    expect(focusOffer({ ...juniper, punches: 0 })).toBeNull();
    expect(focusOffer({ ...juniper, slots: null })).toBeNull();
  });

  it('names what a full card gives when it knows (5.2)', () => {
    const lantern = cafe('lantern');
    expect(focusNote({ ...lantern, rewardText: '8 punches = 1 slice of cake' })?.text).toBe(
      'Reward ready · 1 slice of cake',
    );
    expect(focusNote({ ...lantern, rewardText: null })?.text).toBe('Reward ready');
  });

  it('counts a café as new under 5 reviews, whatever its first ones say', () => {
    const few = { ...cafe('juniper'), challenge: false, reviews: 4, rating: 5, rank: null };
    expect(focusNote(few)).toEqual({ tone: 'white', text: 'New' });
  });

  it('keeps each line in its own colour: punches pink, challenges cyan, ratings white', () => {
    expect(focusNote(cafe('grove-coffee'))).toEqual({
      tone: 'pink',
      text: '2 more for your reward',
    });
    expect(focusNote(cafe('lantern'))).toEqual({
      tone: 'pink',
      text: 'Reward ready · 1 free drink',
    });
    expect(focusNote(cafe('juniper'))).toEqual({
      tone: 'cyan',
      text: 'Challenge: Try 3 new cafés with a punch card',
    });
    const juniper = { ...cafe('juniper'), challenge: false };
    expect(focusNote(juniper)).toEqual({ tone: 'white', text: '4.3 · #4 in Gulberg' });
    expect(focusNote({ ...off.cafes.find((c) => c.id === 'juniper')!, challenge: false })).toEqual({
      tone: 'white',
      text: 'Rated 4.3',
    });
  });
});

describe('events', () => {
  const margin = eventsAt(data, 'juniper')[0]!;
  const boards = eventsAt(data, 'nightjar')[0]!;

  it('says when: the time today, the day later this week', () => {
    expect(eventWhen(margin, MONDAY)).toBe('9\u00a0pm');
    expect(eventWhen(boards, MONDAY)).toBe('Thu');
    expect(eventDay(margin, MONDAY)).toBe('tonight');
    expect(weekday(5, MONDAY)).toBe('Sat');
    expect(eventHours(margin)).toBe('9 to 11\u00a0pm');
    expect(eventHours({ starts: at(11), ends: at(13) })).toBe('11\u00a0am to 1\u00a0pm');
  });

  it('counts against the places only when few are left', () => {
    expect(goingText({ going: 9, capacity: 12 })).toBe('9 of 12');
    expect(goingText({ going: 11, capacity: 30 })).toBe('11 going');
  });

  it('lists a café’s events soonest first', () => {
    const two = boardExplore('eventsTwo');
    expect(eventsAt(two, 'grove-coffee').map((e) => e.community.name)).toEqual([
      'Open Verse',
      'Second Draft',
      'Night Sketch',
    ]);
  });
});

describe('community marks on the map', () => {
  const tonight = { id: 'a', cafeId: 'x', day: 0 } as MapEvent;
  const friday = { id: 'b', cafeId: 'x', day: 2 } as MapEvent;
  const world = { events: [friday, tonight] };
  it("shows tonight's with no filter on, and the week's with Events on (D67)", () => {
    expect(markedEvents(world, NO_FILTERS, 'x')).toEqual([tonight]);
    expect(markedEvents(world, { ...NO_FILTERS, events: true }, 'x')).toEqual([tonight, friday]);
    expect(markedEvents(world, NO_FILTERS, 'y')).toEqual([]);
  });
});

describe('the scroll-up map', () => {
  it('has four columns from 384 wide and three below (3f)', () => {
    expect(columns(390)).toEqual([51, 147, 243, 339]);
    expect(columns(360)).toEqual([84, 180, 276]);
  });

  it('never puts two rows next to each other in one column', () => {
    for (const cols of [columns(390), columns(360)]) {
      for (let row = 0; row < 20; row++) {
        expect(columnAt(row, cols)).not.toBe(columnAt(row + 1, cols));
      }
    }
  });

  it('slides a row between columns as a filter closes the rows up', () => {
    const cols = columns(390);
    expect(columnBetween(2, cols)).toBe(columnAt(2, cols));
    const half = columnBetween(1.5, cols);
    expect(half).toBe((columnAt(1, cols) + columnAt(2, cols)) / 2);
  });

  it('stands each row 96px further up the map', () => {
    expect(rowGround(320, 0, 0)).toBe(320);
    expect(rowGround(320, 1, 0)).toBe(224);
    expect(rowGround(320, 3, 2.5)).toBe(272);
  });

  it('shows the front café in full and the others at half', () => {
    expect(rowStrength(320, 0, 0, 576)).toBe(1);
    expect(rowStrength(224, 1, 0, 576)).toBe(0.5);
    // Passing the front, it fades out under the card; off the map, it is not drawn.
    expect(rowStrength(368, 0, 0.5, 576)).toBeCloseTo(0.75 * 0.3);
    expect(rowStrength(-100, 5, 0, 576)).toBe(0);
    // Near the top edge, rows fade in as they arrive.
    expect(rowStrength(20, 3, 0, 576)).toBeCloseTo(0.5 * 0.5);
  });

  it('moves exactly one café per swipe once the finger has gone 12px, never past the ends', () => {
    expect(swipeTo(0, 11, 9)).toBe(0);
    expect(swipeTo(0, 12, 9)).toBe(1);
    expect(swipeTo(2, 400, 9)).toBe(3);
    expect(swipeTo(3, -12, 9)).toBe(2);
    expect(swipeTo(3, -960, 9)).toBe(2);
    expect(swipeTo(0, -60, 9)).toBe(0);
    expect(swipeTo(9, 60, 9)).toBe(9);
  });

  it('knows a swipe the wrong way at either end', () => {
    expect(pastEnd(0, -20, 9)).toBe(true);
    expect(pastEnd(0, 20, 9)).toBe(false);
    expect(pastEnd(9, 20, 9)).toBe(true);
    expect(pastEnd(4, -20, 9)).toBe(false);
  });

  it('stretches past the ends at 35% of the finger, at most half a row', () => {
    expect(dragTo(0, -96, 9, false)).toBeCloseTo(-0.35);
    expect(dragTo(0, -960, 9, false)).toBe(-0.5);
    expect(dragTo(9, 960, 9, false)).toBe(9.5);
    // With less motion there is no stretch.
    expect(dragTo(0, -96, 9, true)).toBe(0);
  });

  it('shows the hint when swiping up at the nearest café', () => {
    expect(isWrongWay(0, -10)).toBe(false);
    expect(isWrongWay(0, -20)).toBe(true);
    expect(isWrongWay(2, -20)).toBe(false);
  });

  it('stands the front row above the card, or just above the sheet', () => {
    // 226 px from the bottom of the map over a box of the usual height, higher over a taller one.
    expect(frontRow(576, 154, false)).toBe(350);
    expect(frontRow(576, 260, false)).toBe(270);
    expect(frontRow(576, 304, true)).toBe(242);
    // On a short map as high as it has to, clear of what lies over the map with its ring and its bubble.
    expect(frontRow(350, 178, false)).toBe(350 - 178 - 30);
    // Never so high that its label would leave the map: its marks go beside the label (5.11).
    expect(frontRow(400, 380, true)).toBe(112);
  });

  it('puts each café on its own cell of the streets, in its column, 96px up a row', () => {
    for (const cols of [columns(390), columns(360)]) {
      for (let row = 0; row < 25; row++) {
        const [x, y] = cafeCell(row, cols.length);
        // The cell's centre, in map units (streets.ts P): across the map and up it.
        expect(cols[0]! + (x - y) * 48).toBe(columnAt(row, cols));
        expect((x + y) * 24 + row * ROW).toBe(0);
      }
    }
  });

  it('never runs a main road through a café, in four columns or three (5.13)', () => {
    for (const count of [4, 3]) {
      for (let row = 0; row < 40; row++) {
        const [x, y] = cafeCell(row, count);
        expect([3, -1, -10, -15]).not.toContain(x);
        expect([3, -1, -10, -15]).not.toContain(x + 1);
        expect([-6, -10, -16]).not.toContain(y);
        expect([-6, -10, -16]).not.toContain(y + 1);
      }
    }
  });

  it('draws the same streets every time, in the board colours', () => {
    const a = streetMap(390, 10, 576);
    const b = streetMap(390, 10, 576);
    expect(a).toEqual(b);
    expect(a.bands.length).toBeGreaterThan(3);
    const inks = new Set(a.bands.flatMap((band) => band.scene.shapes.map((shape) => shape[1])));
    for (const ink of inks) if (ink >= 0) expect(STREET_INK[ink]).toBeDefined();
    expect(STREET_INK[INK.pad]).toBe('#0F1317');
    expect(STREET_INK[INK.wallLeft]).toBe('#13171C');
    expect(STREET_INK[INK.wallRight]).toBe('#0F1217');
    expect(STREET_INK[INK.roof]).toBe('#1A1F25');
    expect(STREET_INK[INK.road]).toBe('#0B0F14');
    expect(STREET_INK[INK.walk]).toBe('#1A2128');
    expect(STREET_INK[INK.tree]).toBe('#12211C');
  });

  it('leaves no building on a café cell, and builds on the cells a filter frees', () => {
    // Bands 0 to 2 hold rows 0 to 9 in both maps.
    const lots = (map: ReturnType<typeof streetMap>) =>
      map.bands
        .filter((band) => band.index >= 0 && band.index <= 2)
        .reduce((n, band) => n + band.scene.shapes.filter((s) => s[1] === INK.pad).length, 0);
    // Fewer cafés on the map: their cells hold lots again.
    expect(lots(streetMap(390, 3, 1000))).toBe(lots(streetMap(390, 10, 1000)) + 7);
  });

  it("keeps tonight's marks bright over a café out of focus, and later ones with it (D67)", () => {
    // One row up from the front, the café is at half strength.
    expect(rowStrength(320 - ROW, 1, 0, 576)).toBeCloseTo(0.5);
    expect(markStrength(320 - ROW, 1, 0, 576, true)).toBeCloseTo(1);
    expect(markStrength(320 - ROW, 1, 0, 576, false)).toBeCloseTo(0.5);
    // Off the map, nothing shows.
    expect(markStrength(600, 0, 0, 576, true)).toBe(0);
  });

  it('keeps labels at full strength out of focus; only the building drops to half', () => {
    expect(rowStrength(320 - ROW, 1, 0, 576)).toBeCloseTo(0.5);
    expect(labelStrength(320 - ROW, 1, 0, 576)).toBe(1);
    expect(labelStrength(320 - 2 * ROW, 2, 0, 576)).toBe(1);
    // It fades only near the top edge and as the row passes the front.
    expect(labelStrength(10, 5, 0, 576)).toBeLessThan(1);
    expect(labelStrength(320 + ROW / 2, 0, 0.5, 576)).toBeLessThan(1);
    expect(labelStrength(600, 0, 0, 576)).toBe(0);
  });

  it('mixes out-of-focus label colours 18% towards the night and keeps 4.5:1', () => {
    const channel = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    for (const ink of [colors.pink, colors.white, colors.cyan, colors.textMuted]) {
      expect(ratio(mixColor(ink, colors.bg, 0.18), colors.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('finds the bands a screen shows, with their overhang', () => {
    // At the front, the front row's ground 320 down a 576 map: band 0 and the next ones.
    expect(bandsOnScreen(320, 576)).toEqual([-1, 1]);
    // Ten rows up, the bands move up with it.
    expect(bandsOnScreen(320 + 10 * ROW, 576)).toEqual([2, 3]);
    // A band whose overhang just reaches the screen counts.
    const edge = BAND / 2 + BAND_BELOW;
    expect(bandsOnScreen(-edge, 576)[1]).toBe(0);
    expect(bandsOnScreen(-edge - 1, 576)[1]).toBe(-1);
    expect(bandsOnScreen(576 + BAND / 2 + BAND_ABOVE, 576)[0]).toBe(0);
  });

  it('draws a band on its own as it is in the whole map', () => {
    for (const [width, cafes, height] of [
      [390, 11, 576],
      [360, 40, 780],
      [390, 0, 480],
    ] as const) {
      const whole = streetMap(width, cafes, height).bands;
      const [near, far] = bandsOfMap(cafes, height);
      expect(whole.map((band) => band.index)).toEqual(
        Array.from({ length: far - near + 1 }, (_, k) => far - k),
      );
      for (const band of whole) {
        // It may reach further past the cafés than this height needs, never less far.
        const { scene } = streetBand(width, cafes, height, band.index)!;
        expect(scene.view).toEqual(band.scene.view);
        const wanted = new Set(band.scene.shapes.map(String));
        expect(scene.shapes.filter((shape) => wanted.has(String(shape)))).toEqual(
          band.scene.shapes,
        );
      }
      // The same object again, so its picture is not recorded twice.
      expect(streetBand(width, cafes, height, near)).toBe(streetBand(width, cafes, height, near));
      expect(streetBand(width, cafes, 460, near)).toBe(streetBand(width, cafes, 397, near));
    }
  });

  it('keeps every band the map can show between two places, and few of a long map', () => {
    for (const height of [480, 640, 844, 1000]) {
      for (const front of [height * 0.4, height - 256]) {
        for (const from of [-1, 7, 21]) {
          const [near, far] = streetWindow(from, from + 6, front, height, 40);
          const [first, last] = bandsOfMap(40, height);
          for (let pos = from; pos <= from + 6; pos += 0.25) {
            const [a, b] = bandsOnScreen(front + pos * ROW, height);
            expect(near).toBeLessThanOrEqual(Math.max(first, a));
            expect(far).toBeGreaterThanOrEqual(Math.min(last, b));
          }
          expect(far - near + 1).toBeLessThanOrEqual(8);
        }
      }
    }
  });

  it('has every band the screen can show, at every place, height and filter', () => {
    // Phones up to 1000 tall, both widths, a filter that leaves one café up to a long list,
    // and the front row anywhere from mid-map to the bottom (the sheet moves it up).
    for (const width of [360, 390]) {
      for (const height of [480, 640, 780, 844, 1000]) {
        for (const cafes of [0, 1, 3, 11, 40]) {
          const drawn = new Set(streetMap(width, cafes, height).bands.map((b) => b.index));
          const last = Math.max(0, cafes - 1);
          for (const front of [height * 0.4, height - 200, height]) {
            // From the stretch at the nearest café to the stretch past the furthest.
            for (let pos = -0.5; pos <= last + 0.5; pos += 0.25) {
              const [near, far] = bandsOnScreen(front + pos * ROW, height);
              for (let band = near; band <= far; band++) {
                if (!drawn.has(band)) {
                  throw new Error(
                    `band ${band} missing: width ${width}, height ${height}, ${cafes} cafés, front ${front}, pos ${pos}`,
                  );
                }
              }
            }
          }
        }
      }
    }
  });
});

describe('distances', () => {
  it('measures real coordinates in metres', () => {
    const north = { lat: POSITION.lat + 0.001, lon: POSITION.lon };
    expect(toGround(north, POSITION).north).toBeCloseTo(111.32);
    expect(toGround(north, POSITION).east).toBe(0);
  });
});

describe('marks beside the label', () => {
  it('clear the label end before they drop to its level, with a 14px gap', () => {
    // The map's top is 0 and they stand 148 over the ground. Down the stem first, then across, then down.
    const at = (ground: number) => marksAt(ground, ground, 0);
    expect(at(200)).toEqual({ down: 0, across: 0, drop: 0 });
    expect(at(156)).toEqual({ down: 0, across: 0, drop: 0 });
    expect(at(150)).toEqual({ down: 6, across: 0, drop: 0 });
    expect(at(144)).toEqual({ down: 12, across: 0, drop: 0 });
    expect(at(141)).toEqual({ down: 12, across: 0.5, drop: 0 });
    expect(at(138)).toEqual({ down: 12, across: 1, drop: 0 });
    expect(at(120)).toEqual({ down: 12, across: 1, drop: 1 });
    expect(at(60)).toEqual({ down: 12, across: 1, drop: 1 });
    // The same under "Location is off", 74 further down.
    expect(marksAt(150 + 74, 150 + 74, 74)).toEqual({ down: 6, across: 0, drop: 0 });
    // The measured label width sets the place: the marks start 14px past its end.
    const row = { marks: [{}], more: 0 } as never;
    const { dx, dy } = besideShift(row, 200, 390, { width: 120, height: 26 });
    const left = 200 - 32 / 2;
    expect(left + dx).toBe(200 - 120 / 2 + 120 + 14);
    // Level with the label's middle.
    expect(dy).toBe(12 + 32 + 13 - 16);
  });

  it('never leave a stem with nothing on it, and keep their side while the sheet changes height (8.16)', () => {
    // At every height of the café: gone from over the name means the whole stem is gone.
    for (let ground = 60; ground < 220; ground += 1) {
      const { down, across } = marksAt(ground, ground, 0);
      if (across > 0) expect(down).toBe(12);
    }
    // The sheet came up with the café at 160, and grew by 28: still over the name, down the stem.
    expect(marksAt(132, 160, 0)).toEqual({ down: 12, across: 0, drop: 0 });
    // One that came up beside the name stays there as the sheet gets shorter.
    expect(marksAt(160, 110, 0)).toEqual({ down: 12, across: 1, drop: 1 });
  });

  it('go just under the label when neither side has room (large text)', () => {
    // Three marks, 104 wide, beside a 154 wide label in the middle of a 360 map.
    const row = { marks: [{}, {}], more: 1 } as never;
    const label = { width: 154, height: 37 };
    const { dx, dy } = besideShift(row, 180, 360, label);
    const left = 180 - 104 / 2;
    // Against an edge, on the screen.
    expect([16, 360 - 16 - 104]).toContain(left + dx);
    // Their top 6px under the label's bottom.
    expect(dy).toBe(12 + 32 + 37 + 6);
  });

  it('stop short of the search and list buttons, on the other side of the name if need be', () => {
    const row = { marks: [{}], more: 0 } as never;
    const label = { width: 120, height: 26 };
    // Over the second column there is room to the right of the name, up to the buttons.
    const room = besideShift(row, 150, 390, label, true);
    expect(150 - 16 + room.dx).toBe(150 + 60 + 14);
    // At the last column the name has slid to the left of them, and its mark goes left of it.
    const left = besideShift(row, 323, 390, label, true);
    expect(323 - 16 + left.dx + 32 + 14).toBe(274 - 120);
  });
});

describe('names near the top of the map', () => {
  it('slide clear of the search and list buttons on their way past (5.1)', () => {
    // Far below them, still; level with them, all the way.
    expect(asideAmount(200, 26, 8)).toBe(0);
    expect(asideAmount(68, 26, 8)).toBeCloseTo(0.5);
    expect(asideAmount(20, 26, 8)).toBe(1);
    expect(asideAmount(20, 26, -1)).toBe(0);
    // The name's right end stops 12 px before the buttons: 274 across a map of 390.
    expect(asideShift(260, 100, 390, 16)).toBe(274 - 360);
    expect(asideShift(100, 100, 390, 16)).toBe(0);
    // Never past the map's own edge.
    expect(asideShift(60, 240, 360, 16)).toBe(-44);
  });

  it('keeps a name with its café while a filter moves it to another column', () => {
    const [wide, width, edge] = [70, 360, 16];
    const [from, x] = [66, 294];
    for (let here = from; here <= x; here += 6) {
      const { kept, aside } = nameOnTheWay(here, x, wide, width, edge);
      // Where it shows: drawn over the new column, and the row still stands at the old one.
      const left = nameLeft(x, wide, width, edge) - x + here + kept + aside;
      expect(left).toBeGreaterThanOrEqual(edge);
      expect(left + wide).toBeLessThanOrEqual(width - edge);
      expect(Math.abs(left + wide / 2 - here)).toBeLessThanOrEqual(
        Math.abs(asideShift(nameLeft(here, wide, width, edge), wide, width, edge)) + 1,
      );
    }
    // Arrived, nothing is added.
    expect(nameOnTheWay(x, x, wide, width, edge)).toEqual({
      kept: 0,
      aside: asideShift(nameLeft(x, wide, width, edge), wide, width, edge),
    });
  });

  it('bring their café with them where it passes behind the two buttons (5.1)', () => {
    // The columns of a map 390 wide, and of one 360 wide: only the last passes behind them.
    expect([51, 147, 243, 339].map((x) => passesButtons(x, 390))).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect([84, 180, 276].map((x) => passesButtons(x, 360))).toEqual([false, false, true]);
    // The name's top is 104 over the ground: off the map, no café; on it, the café too.
    expect(namedAmount(46, 0)).toBe(0);
    expect(namedAmount(98, 0)).toBeCloseTo(0.5);
    expect(namedAmount(104, 0)).toBe(1);
    expect(namedAmount(104, 74)).toBe(0);
  });

  it('do not show under "Location is off" (5.9)', () => {
    expect(clearOfBanner(40, 0)).toBe(1);
    // Without a banner the top edge of the map: a name it would cut does not show.
    expect(clearOfBanner(0, 0)).toBe(1);
    expect(clearOfBanner(-12, 0)).toBe(0);
    expect(clearOfBanner(40, 74)).toBe(0);
    expect(clearOfBanner(68, 74)).toBeCloseTo(0.5);
    expect(clearOfBanner(80, 74)).toBe(1);
  });
});

describe('the streets at the top of a screen', () => {
  it('come up out of the dark, with no hard edge, at any height', () => {
    const scene = lotScene({ width: 390, height: 844, lotY: 560, scale: 1.35 });
    const top = scene.view[1];
    const at = (from: number, to: number) =>
      scene.shapes
        .filter(([d]) => {
          const y = Number(d.split(/[ ,L]/)[1]) - top;
          return y >= from && y < to;
        })
        .map((shape) => shape[4]);
    expect(at(0, 15).length).toBeGreaterThan(0);
    expect(Math.max(...at(0, 15))).toBeLessThan(0.55);
    expect(Math.max(...at(80, 200))).toBe(1);
  });
});
