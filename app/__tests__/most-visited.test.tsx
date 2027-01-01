// "Most visited this month" on its own page (12.24), on a low phone with the usual and the largest text.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { MostVisitedSection, MostVisitedView } from '../src/components/communities/MostVisited';
import type { Loaded, MostVisited } from '../src/data';
import { find, layOut, type Json } from '../testing/layout';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
const mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/communities/most-visited',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const row = (id: string, name: string, guests: number, events: number, yours = false) => ({
  id,
  name,
  kind: '',
  initials: '',
  guests,
  events,
  yours,
});
const LIST: MostVisited = {
  month: '2026-10',
  communities: [
    row('ns', 'Night Shift Runners', 164, 12, true),
    row('mn', 'Margin Notes', 41, 3),
    row('tb', 'Tuesday Boards', 1, 1),
    row('sd', 'The Second Draft writing and reading circle', 1, 1),
  ],
};
const onCommunity = jest.fn();
const onBack = jest.fn();
const page = (loaded: Loaded<MostVisited | null>) => (
  <View testID="page">
    <MostVisitedView
      loaded={loaded}
      backTo="Communities"
      onBack={onBack}
      onCommunity={onCommunity}
    />
  </View>
);
/** No words over the edge, and no row so low that a thumb misses it. */
function fits(testID = 'page') {
  const boxes = layOut(find(screen.toJSON() as unknown as Json, testID)!, mockPhone);
  const texts = boxes.filter(({ node }) => node.type === 'Text');
  expect(texts.filter((b) => b.x < -0.5 || b.x + b.width > 360.5)).toEqual([]);
  const taps = boxes.filter(({ node }) => node.props.accessibilityRole === 'button');
  expect(taps.length).toBeGreaterThan(0);
  expect(taps.filter((b) => b.height < 48)).toEqual([]);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPhone.fontScale = 1;
});

it.each([1, 2])('has every community, its events and its guests, at %sx text', async (scale) => {
  mockPhone.fontScale = scale;
  await render(page({ status: 'ready', data: LIST }));
  expect(screen.getByRole('header', { name: /^Most visited this.month$/ })).toBeOnTheScreen();
  expect(screen.getByText(/^Guests who came to an event\. Hosts don't.count\.$/)).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'Number 1, Night Shift Runners, 164 guests, 12 events, yours',
    }),
  );
  expect(onCommunity).toHaveBeenCalledWith('ns');
  expect(
    screen.getByRole('button', { name: 'Number 3, Tuesday Boards, 1 guest, 1 event' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/\bXP\b|season|point|attend/i)).toBeNull();
  fits();
});

it.each([1, 2])('has the way back where every page has it, at %sx text', async (scale) => {
  mockPhone.fontScale = scale;
  for (const loaded of [
    { status: 'ready', data: LIST },
    { status: 'loading', data: undefined },
  ]) {
    await render(page(loaded as never));
    const boxes = layOut(find(screen.toJSON() as unknown as Json, 'page')!, mockPhone);
    const back = boxes.find((b) => b.node.props.accessibilityLabel === 'Back to Communities')!;
    expect(back.x).toBe(8);
    await screen.unmount();
  }
});

it.each([1, 2])('fits the tab too, at %sx text', async (scale) => {
  mockPhone.fontScale = scale;
  await render(
    <View testID="page">
      <MostVisitedSection visited={LIST} onCommunity={onCommunity} onAll={() => {}} />
    </View>,
  );
  expect(screen.getByTestId('visited-tb')).toBeOnTheScreen();
  expect(screen.queryByTestId('visited-sd')).toBeNull();
  fits();
});

it('has its outline while it loads, and says why there is nothing', async () => {
  await render(page({ status: 'loading', data: undefined } as never));
  expect(screen.queryByTestId('most-visited-none')).toBeNull();
  await screen.rerender(page({ status: 'ready', data: { month: '2026-10', communities: [] } }));
  expect(screen.getByTestId('most-visited-none')).toBeOnTheScreen();
  await screen.rerender(page({ status: 'ready', data: null }));
  expect(screen.getByTestId('most-visited-none')).toBeOnTheScreen();
});
