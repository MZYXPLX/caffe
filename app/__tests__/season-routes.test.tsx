// The Leaderboard tab in the real router (N8): the switch, one challenge, Past seasons and a
// season's result over the whole screen, and the result that opens by itself once on the 1st.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import LeaderboardLayout from '../src/app/(tabs)/leaderboard/_layout';
import Challenge from '../src/app/(tabs)/leaderboard/challenge/[id]';
import Leaderboard from '../src/app/(tabs)/leaderboard/index';
import PastSeasons from '../src/app/(tabs)/leaderboard/seasons';
import SeasonResult from '../src/app/leaderboard/result/[id]';
import { SeasonResultOpener } from '../src/components/season/SeasonResultOpener';
import { openBoard } from '../testing/world';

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
  '(tabs)/index': () => <Text>Home screen</Text>,
  '(tabs)/leaderboard/_layout': LeaderboardLayout,
  '(tabs)/leaderboard/index': Leaderboard,
  '(tabs)/leaderboard/challenge/[id]': Challenge,
  '(tabs)/leaderboard/seasons': PastSeasons,
  'leaderboard/result/[id]': SeasonResult,
  // N7 builds the community page; a stand-in here.
  'communities/[id]': () => <Text>Community page</Text>,
};

const settle = () => act(async () => {});

describe('the Leaderboard tab', () => {
  beforeEach(async () => {
    await openBoard('11.1 Leaderboard, people');
  });

  it('switches to Challenges and opens one', async () => {
    const view = await renderRouter(app, { initialUrl: '/leaderboard' });
    await settle();
    expect(screen.getByText('December season')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Challenges' }));
    await settle();
    await fireEvent.press(screen.getByText('Visit cafés in 4 neighbourhoods this month'));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/challenge/neighbourhoods');
    expect(screen.getByText('+150 XP · ends 31 Dec')).toBeOnTheScreen();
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
  });

  it('opens Past seasons, then a month over the whole screen, and closes it', async () => {
    const view = await renderRouter(app, { initialUrl: '/leaderboard' });
    await settle();
    await fireEvent.press(screen.getByTestId('season-past'));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/seasons');
    await fireEvent.press(screen.getByLabelText(/^November/));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/result/2026-11');
    expect(screen.getByText('November is done')).toBeOnTheScreen();
    expect(screen.queryByRole('tab', { name: 'Leaderboard' })).toBeNull();
    await fireEvent.press(screen.getByTestId('season-back'));
    await settle();
    expect(view.getPathname()).toBe('/leaderboard/seasons');
  });
});

describe('the season result opens by itself', () => {
  it('once, on the first open after the month ends', async () => {
    await openBoard('11.6 opens by itself on the 1st');
    const first = await renderRouter(app, { initialUrl: '/' });
    await settle();
    await settle();
    expect(first.getPathname()).toBe('/leaderboard/result/2026-12');
    expect(screen.getByText('December is done')).toBeOnTheScreen();
    first.unmount();

    const again = await renderRouter(app, { initialUrl: '/' });
    await settle();
    await settle();
    expect(again.getPathname()).toBe('/');
  });
});
