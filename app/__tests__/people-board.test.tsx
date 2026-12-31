// J2, board 11.1 and D99: the people under the top three. A list that scrolls, up to 49 above you and
// 50 below, that opens at your own row, on every size of board and phone.
import { fireEvent, render, screen } from '@testing-library/react-native';

import { listLine, PeopleBoard } from '../src/components/season/PeopleBoard';
import { seasonPeopleOf, type BoardJson } from '../src/data/live/leaderboard';
import { seasonPeopleOf as simPeopleOf } from '../src/data/sim/read';
import { seedWorld } from '../src/data/sim/seed';
import { signInAs } from '../src/data/sim/rules/auth';
import { lahoreMoment } from '../src/lib/lahore';
import { BOARD_START } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
beforeEach(() => {
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
});

const NOW = new Date(lahoreMoment(2026, 11, 15, 17));
const JANUARY = new Date(lahoreMoment(2027, 0, 1, 10));

/** What the server answers for so many people with you at `rank`; null is no XP yet. */
function board(count: number, rank: number | null): BoardJson {
  const place = (n: number) => ({
    rank: n,
    name: `Person ${n}`,
    xp: 5000 - n * 10,
    you: n === rank,
  });
  const all = Array.from({ length: count }, (_, i) => place(i + 1));
  const at = rank ?? count + 1;
  return {
    season: '2026-12',
    city: 'Lahore',
    people: count,
    top: all.slice(0, 3),
    you: {
      name: 'Ayesha',
      rank,
      xp: rank ? 5000 - rank * 10 : 0,
      ahead: rank && rank > 1 ? { rank: rank - 1, xp: 10 } : null,
    },
    list: all.filter((p) => p.rank > 3 && p.rank >= at - 49 && p.rank <= at + 50),
  };
}
const show = (json: BoardJson, now = NOW) =>
  render(<PeopleBoard people={seasonPeopleOf(json, now)} now={now} onPastSeasons={() => {}} />);
type ListProps = {
  data: { rank?: number }[];
  initialScrollIndex?: number;
  getItemLayout: (data: unknown, index: number) => { length: number; offset: number };
};
const list = () => screen.getByTestId('season-list').props as ListProps;

describe('the list under the top three', () => {
  test.each([
    // people, you, first and last place in the list, the line over it
    [1, 1, null, null, null],
    [3, 2, null, null, null],
    [5, 2, 4, 5, '2 others'],
    [5, 5, 4, 5, '1 above you'],
    [4, 4, 4, 4, null],
    [60, 1, 4, 51, '48 others'],
    [60, 4, 4, 54, '50 below you'],
    [60, 47, 4, 60, '43 above you, 13 below'],
    [60, 60, 11, 60, '49 above you'],
    [60, null, 12, 60, '49 above you'],
    [140, 47, 4, 97, '43 above you, 50 below'],
    [140, 100, 51, 140, '49 above you, 40 below'],
    [2, null, null, null, null],
  ])('of %i people with you at %s', async (count, rank, first, last, line) => {
    const json = board(count, rank);
    await show(json);
    const places = list().data.flatMap((p) => p.rank ?? []);
    expect(places[0] ?? null).toBe(first);
    expect(places.at(-1) ?? null).toBe(last);
    expect(places.some((p) => p <= 3)).toBe(false);
    if (line) expect(screen.getByText(line)).toBeOnTheScreen();
    else expect(screen.queryByTestId('season-line')).toBeNull();
    // You are on the screen, wherever you are, and once.
    if (rank === null) expect(screen.getByText('Check in once to join')).toBeOnTheScreen();
    else expect(screen.getAllByText(`Person ${rank} (you)`)).toHaveLength(1);
  });

  it('opens at your row with two above it, and draws only the rows near it', async () => {
    await show(board(140, 47));
    const { data, initialScrollIndex, getItemLayout } = list();
    expect(data[initialScrollIndex!]).toMatchObject({ rank: 45 });
    expect(screen.getByTestId('season-place-45')).toBeOnTheScreen();
    expect(screen.queryByTestId('season-place-4')).toBeNull();
    expect(screen.queryByTestId('season-place-97')).toBeNull();
    // 52 and 60 high as drawn, 6 apart, and the rows after yours start below it.
    expect(getItemLayout(null, 42)).toMatchObject({ length: 58, offset: 42 * 58 });
    expect(getItemLayout(null, 43)).toMatchObject({ length: 66, offset: 43 * 58 });
    expect(getItemLayout(null, 44)).toMatchObject({ length: 58, offset: 43 * 58 + 66 });
    expect(screen.getByTestId('season-you')).toHaveStyle({ height: 60 });
    expect(screen.getByTestId('season-place-46')).toHaveStyle({ height: 52 });
  });

  it('keeps the top three out of the list, and in it only without the room', async () => {
    await show(board(140, 47));
    const inList = () => {
      let at = screen.getByTestId('season-top').parent;
      while (at && at.props.testID !== 'season-list') at = at.parent;
      return at !== null;
    };
    expect(inList()).toBe(false);
    await screen.unmount();
    for (const phone of [
      { width: 360, height: 640, scale: 3, fontScale: 1 },
      { width: 360, height: 800, scale: 3, fontScale: 2 },
    ]) {
      mockWindow = phone;
      await show(board(140, 47));
      expect(inList()).toBe(true);
      await screen.unmount();
    }
  });

  it('works at 360 wide with the largest text: whole words on two lines, one row after another', async () => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    await show(board(140, 47));
    expect(screen.getByText('43 above you, 50 below')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Number 47, Person 47 (you), 4,530 XP, 10 XP behind #46'),
    ).toHaveStyle({ height: (40 + 36 + 20) * 2 + 20 });
    expect(screen.getByText('Person 46').props.numberOfLines).toBe(2);
    // The top three scroll with the list, so its rows start under them.
    const head = screen.getByTestId('season-top').parent!;
    await fireEvent(head, 'layout', { nativeEvent: { layout: { height: 700 } } });
    expect(list().getItemLayout(null, 0).offset).toBe(700);
    expect(list().getItemLayout(null, 1).offset).toBe(700 + 138 + 6);
  });

  it('shows a past month as it ended, and asks nobody to check in to it', async () => {
    await show(board(60, 47), JANUARY);
    expect(screen.getByText('Lahore · ended 31 Dec')).toBeOnTheScreen();
    expect(screen.getByText('43 above you, 13 below')).toBeOnTheScreen();
    await screen.unmount();
    await show(board(60, null), JANUARY);
    expect(screen.queryByText('Check in once to join')).toBeNull();
    expect(screen.getByText('49 others')).toBeOnTheScreen();
    await screen.unmount();
    await show(board(0, null), JANUARY);
    expect(screen.getByText('Nobody earned XP that month.')).toBeOnTheScreen();
  });
});

describe('in the invented world', () => {
  const world = seedWorld(BOARD_START, 0);
  const people = (who: string, season?: string, now = BOARD_START) =>
    simPeopleOf(
      { world: { ...world, auth: signInAs(world.auth, who, BOARD_START) }, now, position: null },
      season,
    );

  it('is the same list as the server gives', () => {
    const ayesha = people('ayesha');
    expect(ayesha.list.map((p) => p.rank)).toEqual(Array.from({ length: 85 }, (_, i) => i + 4));
    expect(listLine(ayesha)).toBe('43 above you, 41 below');
    const hina = people('hina');
    expect(hina.you).toMatchObject({ kind: 'notYet' });
    expect(hina.list).toHaveLength(49);
    expect(hina.list.at(-1)!.rank).toBe(88);
  });

  it('keeps a past month as it ended', () => {
    const past = people('ayesha', '2026-12', JANUARY.getTime());
    expect(past).toMatchObject({ id: '2026-12', month: 'December', daysLeft: 0 });
    expect(past.you).toMatchObject({ kind: 'ranked', place: { rank: 47 } });
    expect(people('hina', '2026-12', JANUARY.getTime()).you).toBeNull();
  });
});
