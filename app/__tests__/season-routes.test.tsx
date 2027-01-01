// The Leaderboard tab in the real router (N8): the switch, one challenge, Past seasons and a
// season's result over the whole screen, and the result that opens by itself once on the 1st.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router, Stack, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import TabsLayout from '../src/app/(tabs)/_layout';
import CommunitiesLayout from '../src/app/(tabs)/communities/_layout';
import CommunityPage from '../src/app/(tabs)/communities/[id]/index';
import Communities from '../src/app/(tabs)/communities/index';
import LeaderboardLayout from '../src/app/(tabs)/leaderboard/_layout';
import Challenge from '../src/app/(tabs)/leaderboard/challenge/[id]';
import Leaderboard from '../src/app/(tabs)/leaderboard/index';
import PastSeasons from '../src/app/(tabs)/leaderboard/seasons';
import SeasonResult from '../src/app/leaderboard/result/[id]';
import { HOME_PATHS } from '../src/components/home/links';
import { SeasonResultOpener } from '../src/components/season/SeasonResultOpener';
import { CITY } from '../src/data/invented';
import { seasonEnd, seasonIdOf, seasonStart, shiftSeason } from '../src/data/sim/rules/season';
import { startOffset } from '../src/data/sim/seed';
import { seasonKey } from '../src/data/sim/time';
import { dayMonth, monthName } from '../src/lib/dates';
import { openBoard } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const app = {
  _layout: () => (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <SeasonResultOpener />
    </>
  ),
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': () => <Text>Home screen</Text>,
  '(tabs)/leaderboard/_layout': LeaderboardLayout,
  '(tabs)/leaderboard/index': Leaderboard,
  '(tabs)/leaderboard/challenge/[id]': Challenge,
  '(tabs)/leaderboard/seasons': PastSeasons,
  'leaderboard/result/[id]': SeasonResult,
  '(tabs)/communities/_layout': CommunitiesLayout,
  '(tabs)/communities/index': Communities,
  '(tabs)/communities/[id]/index': CommunityPage,
  // Explore stands in: what it was asked to bring to the front, and when.
  '(tabs)/explore': function ExploreStandIn() {
    const { focus, at } = useLocalSearchParams<{ focus?: string; at?: string }>();
    return <Text testID="explore-asked">{`${focus ?? ''} ${at ?? ''}`}</Text>;
  },
};

const settle = () => act(async () => {});

/** The season the world is in, or so many before it, as screens and routes name it. */
function seasonOf(back = 0): { month: string; id: string; lastDay: string } {
  const now = Date.now() + startOffset(Date.now());
  const season = shiftSeason(seasonKey(CITY, now), -back);
  return {
    month: monthName(new Date(seasonStart(season))),
    id: seasonIdOf(season),
    lastDay: dayMonth(new Date(seasonEnd(season) - 1)),
  };
}

describe('the Leaderboard tab', () => {
  beforeEach(async () => {
    await openBoard('11.1 Leaderboard, people');
  });

  it('switches to Challenges and opens one', async () => {
    const view = await renderRouter(app, { initialUrl: '/leaderboard' });
    await settle();
    expect(screen.getByText(`${seasonOf().month} season`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Challenges' }));
    await settle();
    await fireEvent.press(screen.getByText('Visit cafés in 5 neighbourhoods this month'));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/challenge/neighbourhoods');
    expect(screen.getByText(`+150 XP · ends ${seasonOf().lastDay}`)).toBeOnTheScreen();
  });

  it('switches to Communities and opens one', async () => {
    const view = await renderRouter(app, { initialUrl: '/leaderboard' });
    await settle();
    await fireEvent.press(
      within(screen.getByTestId('leaderboard-switch')).getByRole('tab', { name: 'Communities' }),
    );
    await settle();
    expect(screen.getByText('Night Shift Runners (yours)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(/^Number 1, Night Shift Runners/));
    await settle();
    expect(view.getPathname()).toBe('/communities/night-shift-runners');
    // N7's community page (12.3).
    expect(screen.getAllByText('Night Shift Runners').length).toBeGreaterThan(0);
  });

  it('opens on Challenges from Home\u2019s "All 3" (show=challenges)', async () => {
    await renderRouter(app, { initialUrl: HOME_PATHS.challenges });
    await settle();
    const tabs = within(screen.getByTestId('leaderboard-switch'));
    expect(tabs.getByRole('tab', { name: 'Challenges' })).toBeSelected();
    expect(screen.getByText('Visit cafés in 5 neighbourhoods this month')).toBeOnTheScreen();
  });

  it('opens the challenge Home shows, and its map button brings the café back each time', async () => {
    const view = await renderRouter(app, { initialUrl: HOME_PATHS.challenge('three-cafes') });
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/challenge/three-cafes');
    const asked = async () => {
      await fireEvent.press(screen.getByText('Show these cafés on the map'));
      await settle();
      expect(view.getPathname()).toBe('/explore');
      const [focus, at] = String(screen.getByTestId('explore-asked').props.children).split(' ');
      return { focus, at };
    };
    const first = await asked();
    // The nearest café that counts, in front: Juniper, which Ayesha has not been to.
    expect(first.focus).toBe('juniper');
    await act(async () => {
      router.navigate(HOME_PATHS.challenge('three-cafes') as Href);
    });
    await settle();
    // A second tap, a second later, asks again with a fresh `at`: the map starts afresh.
    const later = jest.spyOn(Date, 'now').mockReturnValue(Number(first.at) + 1000);
    const second = await asked();
    expect(second.focus).toBe(first.focus);
    expect(second.at).toBe(String(Number(first.at) + 1000));
    later.mockRestore();
  });

  it('opens Past seasons, then a month over the whole screen, and closes it', async () => {
    const view = await renderRouter(app, { initialUrl: '/leaderboard' });
    await settle();
    await fireEvent.press(screen.getByTestId('season-past'));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/seasons');
    const last = seasonOf(1);
    await fireEvent.press(screen.getByLabelText(new RegExp(`^${last.month}`)));
    await settle();
    expect(view.getPathname()).toBe(`/leaderboard/result/${last.id}`);
    expect(screen.getByText(`${last.month} is done`)).toBeOnTheScreen();
    expect(screen.queryByRole('tab', { name: 'Leaderboard' })).toBeNull();
    await fireEvent.press(screen.getByTestId('season-back'));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/seasons');
  });
});

describe('the season result opens by itself', () => {
  it('once, on the first open after the month ends', async () => {
    await openBoard('11.6 opens by itself on the 1st');
    const first = await renderRouter(app, { initialUrl: '/home' });
    await settle();
    await settle();
    expect(first.getPathname()).toBe(`/leaderboard/result/${seasonOf().id}`);
    expect(screen.getByText(`${seasonOf().month} is done`)).toBeOnTheScreen();
    first.unmount();

    const again = await renderRouter(app, { initialUrl: '/home' });
    await settle();
    await settle();
    expect(again.getPathname()).toBe('/home');
  });
});
