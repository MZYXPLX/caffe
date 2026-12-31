// What came with the last server parts of communities, in the app as it is now (pushes do not work
// yet): following, what a community may tell you, and an organiser's photos. In the whole app and in
// the first version, on a small phone at the usual text size and at 200%.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import CommunitySettingsScreen from '../src/app/communities/[id]/settings';
import EditPageScreen from '../src/app/organiser/[communityId]/edit';
import { currentWorld } from '../src/data/sim/store';
import { setFirstVersion } from '../src/lib/firstVersion';
import { openBoard } from '../testing/world';

let mockWindow = { width: 360, height: 640, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/communities',
  useLocalSearchParams: () => mockParams,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const ME = 'ayesha';
const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));
async function show(label: string, Screen: () => React.ReactElement | null) {
  const route = await openBoard(label);
  mockParams = route.params ?? {};
  await render(<Screen />);
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}
const mine = () =>
  currentWorld()!.communities.memberships.find(
    (m) => m.userId === ME && m.communityId === 'margin-notes',
  );
const photos = () =>
  currentWorld()!.communities.communities.find((c) => c.id === 'margin-notes')!.photos;

afterEach(() => setFirstVersion(false));

describe.each([
  ['the whole app', false, 1],
  ['the whole app at 200%', false, 2],
  ['the first version', true, 1],
  ['the first version at 200%', true, 2],
])('%s', (_name, first, fontScale) => {
  beforeEach(() => {
    jest.clearAllMocks();
    setFirstVersion(first);
    mockWindow = { width: 360, height: 640, scale: 3, fontScale };
  });

  it('Follow, and what it brings is said without a word of a push', async () => {
    await show('12.3 Community page', CommunityScreen);
    expect(
      screen.getByText(
        'Join to count as a member. Follow to see its events in your notifications.',
      ),
    ).toBeOnTheScreen();
    await tap('follow');
    expect(mine()?.kind).toBe('follower');
    await tap('following');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/[id]/settings',
      params: { id: 'margin-notes' },
    });
  });

  it('two switches for this community, one name for all, and Leave', async () => {
    await show('12.9 Your settings for one community', CommunitySettingsScreen);
    expect(screen.getByText('Notifications')).toBeOnTheScreen();
    expect(screen.getByText('Only for Margin Notes.')).toBeOnTheScreen();
    await tap('alerts-events');
    await tap('alerts-announcements');
    expect(mine()?.alerts).toEqual({ events: false, announcements: false });
    // She was asked before and kept it hidden.
    await tap('show-name');
    expect(currentWorld()!.communities.nameAnswer[ME]).toBe(true);
    expect(screen.getByText(/This is one answer for every community\./)).toBeOnTheScreen();
    expect(screen.getByTestId('leave')).toBeOnTheScreen();
  });

  it('an organiser adds a photo, moves it to the front and takes it off again', async () => {
    await show('13.2 Edit the page', EditPageScreen);
    const before = photos().map((p) => p.path);
    await tap('edit-photo-invented');
    expect(screen.getByText('4 of 6')).toBeOnTheScreen();
    await tap('edit-photo-3');
    for (let i = 0; i < 3; i += 1) await tap('photo-earlier');
    expect(screen.queryByTestId('photo-earlier')).toBeNull();
    expect(screen.getByTestId('photo-later')).toBeOnTheScreen();
    await tap('photo-done');
    await tap('edit-save');
    expect(photos().map((p) => p.path)).toEqual([photos()[0]!.path, ...before]);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await tap('edit-photo-0');
    await tap('photo-remove');
    expect(screen.getByText('3 of 6')).toBeOnTheScreen();
  });
});
