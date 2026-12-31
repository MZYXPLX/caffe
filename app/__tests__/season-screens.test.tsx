// The Leaderboard screens (page 11, N8) drawn from the seeded world at 5 pm on 15 Dec 2026: the
// people board, the challenges, one challenge, past seasons and the season result, with their
// links. The result's opener waits on the screens it must not cover.
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ChallengeList, chipText, progressText } from '../src/components/season/ChallengeList';
import { ChallengeView } from '../src/components/season/ChallengeView';
import {
  ATTENDANCE_NOTE,
  CommunitiesBoard,
  communityMeta,
  NO_RANKS_YET,
} from '../src/components/season/CommunitiesBoard';
import { PastSeasonsView } from '../src/components/season/PastSeasonsView';
import { PeopleBoard, XP_FOOTNOTE } from '../src/components/season/PeopleBoard';
import { resultMayOpenOver } from '../src/components/season/SeasonResultOpener';
import {
  compareLine,
  RESULT_FOOTNOTE,
  resultLine,
  SeasonResultView,
} from '../src/components/season/SeasonResultView';
import {
  challengeDetailOf,
  communityBoardOf,
  pastSeasonsOf,
  seasonChallengesOf,
  seasonPeopleOf,
  seasonResultOf,
  type View,
} from '../src/data/sim/read';
import { seedWorld } from '../src/data/sim/seed';
import { lahoreMoment } from '../src/lib/lahore';
import { BOARD_START } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const world = seedWorld(BOARD_START, 0);
const view = (now = BOARD_START): View => ({ world, now, position: null });
const NOW = new Date(BOARD_START);
const JANUARY = lahoreMoment(2027, 0, 1, 10, 0);

describe('11.1 people', () => {
  test('shows the season, the top three, Ayesha and the footnote, and opens Past seasons', async () => {
    const onPast = jest.fn();
    await render(<PeopleBoard people={seasonPeopleOf(view())!} now={NOW} onPastSeasons={onPast} />);
    expect(screen.getByText('December season')).toBeOnTheScreen();
    expect(screen.getByText('Lahore · ends 31 Dec · 16 days left')).toBeOnTheScreen();
    expect(screen.getByText('Hamza Butt')).toBeOnTheScreen();
    expect(screen.getByText('Ayesha Rana (you)')).toBeOnTheScreen();
    expect(screen.getByText(XP_FOOTNOTE)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('season-past'));
    expect(onPast).toHaveBeenCalled();
  });
});

describe('11.2 communities', () => {
  const board = communityBoardOf(view());

  test('ranks by attendance, marks yours, and opens a community', async () => {
    const onOpen = jest.fn();
    await render(<CommunitiesBoard board={board} onOpen={onOpen} />);
    expect(screen.getByText('December season')).toBeOnTheScreen();
    expect(screen.getByText('Night Shift Runners (yours)')).toBeOnTheScreen();
    expect(screen.getByText('Tuesday Boards')).toBeOnTheScreen();
    expect(screen.getByText('212')).toBeOnTheScreen();
    expect(screen.getByText(ATTENDANCE_NOTE)).toBeOnTheScreen();
    expect(communityMeta(board.rows[0]!)).toBe('9 events · Oakline, Grove Coffee');
    await fireEvent.press(screen.getByLabelText(/^Number 2, Tuesday Boards,/));
    expect(onOpen).toHaveBeenCalledWith('tuesday-boards');
  });

  test('shows names without ranks before anyone is scanned this season', async () => {
    const quiet = { ...board, rows: board.rows.map((r) => ({ ...r, attended: 0 })) };
    await render(<CommunitiesBoard board={quiet} onOpen={() => {}} />);
    expect(screen.queryByText('#1')).toBeNull();
    expect(screen.getByText(NO_RANKS_YET)).toBeOnTheScreen();
  });
});

describe('11.3 challenges', () => {
  test('lists every challenge with its progress and XP, and opens one', async () => {
    const list = seasonChallengesOf(view())!;
    const onOpen = jest.fn();
    await render(<ChallengeList list={list} onOpen={onOpen} />);
    for (const c of list.challenges) {
      expect(screen.getByText(c.title)).toBeOnTheScreen();
      expect(screen.getAllByText(progressText(c)).length).toBeGreaterThan(0);
      expect(screen.getAllByText(chipText(c)).length).toBeGreaterThan(0);
    }
    await fireEvent.press(screen.getByText(list.challenges[0]!.title));
    expect(onOpen).toHaveBeenCalledWith(list.challenges[0]!.id);
  });
});

describe('11.4 one challenge', () => {
  test('shows its steps and opens a café that counts', async () => {
    const detail = challengeDetailOf(view(), 'neighbourhoods')!;
    const onCafe = jest.fn();
    await render(<ChallengeView detail={detail} now={NOW} onCafe={onCafe} />);
    expect(screen.getByText('+150 XP · ends 31 Dec')).toBeOnTheScreen();
    expect(screen.getByText('Cafés that count')).toBeOnTheScreen();
    const cafes = screen.getAllByTestId('challenge-cafe');
    expect(cafes).toHaveLength(detail.cafes.length);
    await fireEvent.press(cafes[0]!);
    expect(onCafe).toHaveBeenCalledWith(detail.cafes[0]!.cafe.id);
  });
});

describe('11.5 past seasons', () => {
  test('lists November and opens it, and links back to the board', async () => {
    const past = pastSeasonsOf(view())!;
    const onSeason = jest.fn();
    const onLink = jest.fn();
    await render(<PastSeasonsView past={past} onSeason={onSeason} onLink={onLink} />);
    expect(screen.getAllByText('Past seasons').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText(/^November/));
    expect(onSeason).toHaveBeenCalledWith(past.seasons[0]!.id);
    await fireEvent.press(screen.getByRole('tab', { name: 'Challenges' }));
    expect(onLink).toHaveBeenCalledWith('challenges');
  });
});

describe('11.6 the season is over', () => {
  const result = seasonResultOf(view(JANUARY), '2026-12')!;

  test('shows the place, the month before, the top three and the footnote', async () => {
    await render(<SeasonResultView result={result} />);
    expect(screen.getByText('December is done')).toBeOnTheScreen();
    expect(screen.getByText(resultLine(result))).toBeOnTheScreen();
    expect(resultLine(result)).toBe('Lahore · 1 to 31 Dec');
    expect(screen.getByText('#47')).toBeOnTheScreen();
    expect(screen.getByTestId('result-compare')).toHaveTextContent(
      'Your best yet, 5 places up on November.',
    );
    expect(screen.getByText('Top three')).toBeOnTheScreen();
    expect(screen.getByText(RESULT_FOOTNOTE)).toBeOnTheScreen();
  });

  test('says a lower place plainly, and a first season', () => {
    expect(compareLine({ ...result, rank: 60, best: false })).toBe('8 places down on November.');
    expect(compareLine({ ...result, rank: 51, best: false })).toBe('1 place up on November.');
    expect(compareLine({ ...result, before: null })).toBe('Your first season on the board.');
  });

  test('never opens over the counter, the preview, sign-in or itself', () => {
    expect(resultMayOpenOver('/')).toBe(true);
    expect(resultMayOpenOver('/wallet')).toBe(true);
    expect(resultMayOpenOver('/preview')).toBe(false);
    expect(resultMayOpenOver('/counter')).toBe(false);
    expect(resultMayOpenOver('/counter-setup')).toBe(false);
    expect(resultMayOpenOver('/sign-in/code')).toBe(false);
    expect(resultMayOpenOver('/leaderboard/result/2026-12')).toBe(false);
  });

  test('never opens over a web link being opened, of any kind', () => {
    for (const path of ['/f/FRND2345', '/i/margin-notes', '/l/K7P4-8QMX-2RTN']) {
      expect(resultMayOpenOver(path)).toBe(false);
    }
    expect(resultMayOpenOver('/go/event/EVNT2345')).toBe(false);
    // Screens whose names only start with the same letter are not links.
    expect(resultMayOpenOver('/communities')).toBe(true);
    expect(resultMayOpenOver('/leaderboard')).toBe(true);
    expect(resultMayOpenOver('/friends')).toBe(true);
  });
});
