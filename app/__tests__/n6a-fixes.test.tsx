// N6a fixes: Home's next event opens the event page (12.6) in the real router, and "Lost this
// number?" on sign-in has a page to open.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import CommunitiesLayout from '../src/app/(tabs)/communities/_layout';
import Communities from '../src/app/(tabs)/communities/index';
import EventPage from '../src/app/(tabs)/communities/event/[id]';
import Home from '../src/app/(tabs)/index';
import Help from '../src/app/profile/help';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/supabase', () => ({ checkServer: () => new Promise(() => {}) }));

const settle = () => act(async () => {});

describe('N6a fixes in the router', () => {
  it("opens the next event's page from Home, inside the Communities tab", async () => {
    const view = await renderRouter(
      {
        _layout: () => <Stack screenOptions={{ headerShown: false }} />,
        '(tabs)/_layout': TabsLayout,
        '(tabs)/index': Home,
        '(tabs)/communities/_layout': CommunitiesLayout,
        '(tabs)/communities/index': Communities,
        '(tabs)/communities/event/[id]': EventPage,
        '(tabs)/communities/[id]/index': () => <Text>Community</Text>,
        '(tabs)/communities/[id]/settings': () => <Text>Settings</Text>,
        '(tabs)/communities/report': () => <Text>Report</Text>,
        '(tabs)/explore': () => <Text>Explore</Text>,
        '(tabs)/wallet': () => <Text>Wallet</Text>,
        '(tabs)/leaderboard': () => <Text>Leaderboard</Text>,
      },
      { initialUrl: '/' },
    );
    await settle();
    await fireEvent.press(screen.getByTestId('home-event'));
    await settle();
    expect(view.getPathname()).toMatch(/^\/communities\/event\/[\w-]+$/);
    expect(screen.getByTestId('event-page')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Communities' })).toBeSelected();
  });

  it('has a Help page for "Lost this number?"', async () => {
    const view = await renderRouter(
      { _layout: () => <Stack screenOptions={{ headerShown: false }} />, 'profile/help': Help },
      { initialUrl: '/profile/help' },
    );
    await settle();
    expect(view.getPathname()).toBe('/profile/help');
    expect(screen.getByText('Help')).toBeOnTheScreen();
  });
});
