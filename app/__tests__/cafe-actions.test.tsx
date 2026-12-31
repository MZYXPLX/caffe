// What the buttons of a café do, through the real router on the simulated world (docs/LAUNCH-FLOWS.md,
// flow 5): asking for a punch card, planning a hangout with the café filled in, and the ways back.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import CafeScreen from '../src/app/(tabs)/explore/cafe/[id]';
import HangoutScreen from '../src/app/hangouts/[id]/index';
import StartHangoutScreen from '../src/app/hangouts/start';
import { ExploreStateProvider } from '../src/components/explore/selection';
import { setConnection } from '../src/data/sim/connection';
import { AYESHA } from '../src/data/invented';
import { setLocation } from '../src/data/sim/actions';
import { MINE } from '../src/data/sim/boards/hangouts';
import { SPOT } from '../src/data/sim/boards/kit';
import { personOf } from '../src/data/sim/rules/person';
import { currentWorld } from '../src/data/sim/store';
import { layOut, type Json, type Phone } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
let mockAuth: { status: string } | null = null;
jest.mock('../src/lib/auth', () => ({
  useAuth: () => mockAuth ?? { status: 'signedIn', userId: 'ayesha' },
  useAuthIfAny: () => mockAuth,
}));
const NORMAL = { width: 390, height: 844, scale: 2, fontScale: 1 };
let mockPhone = NORMAL;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

jest.setTimeout(60_000);

function Stub() {
  const { next, why } = useGlobalSearchParams<{ next?: string; why?: string }>();
  return <Text>{`At ${usePathname()} for ${next ?? ''} ${why ?? ''}`}</Text>;
}
const app = {
  _layout: () => (
    <ExploreStateProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
    </ExploreStateProvider>
  ),
  index: Stub,
  '(tabs)/explore/cafe/[id]': CafeScreen,
  '(tabs)/explore/index': Stub,
  'hangouts/start': StartHangoutScreen,
  'hangouts/[id]/index': HangoutScreen,
  'sign-in/index': Stub,
  verify: Stub,
};

const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
/** A café's page, opened over another screen, in a board's world, from a street further away. */
async function show(cafe: string, board: string, query = '') {
  await openBoard(board);
  await setLocation(SPOT);
  return showHere(cafe, query);
}
async function showHere(cafe: string, query = '') {
  const view = await renderRouter(app, { initialUrl: `/explore/cafe/${cafe}${query}` });
  await settle();
  return view;
}
async function tap(testID: string) {
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
const asks = () => personOf(currentWorld()!.person, AYESHA.id).cardAsks ?? [];
const THANKS = "Thanks for asking. We'll tell you if Fernhouse gets one.";
const PAGE = '8.6 Full café page';

beforeEach(() => {
  mockAuth = { status: 'signedIn' };
  mockPhone = NORMAL;
});

describe('Ask for a punch card here', () => {
  it('takes one tap, and the thanks are there when the page opens again', async () => {
    const view = await show('fernhouse', PAGE);
    await tap('ask-card');
    expect(screen.getByText(THANKS)).toBeOnTheScreen();
    expect(screen.queryByTestId('ask-card')).toBeNull();
    expect(asks()).toEqual(['fernhouse']);
    await view.unmount();
    await showHere('fernhouse');
    expect(screen.getByText(THANKS)).toBeOnTheScreen();
  });

  it('asks for sign-in first, and comes back with the ask done', async () => {
    mockAuth = { status: 'signedOut' };
    const view = await show('fernhouse', PAGE);
    await tap('ask-card');
    expect(view.getPathname()).toBe('/sign-in');
    expect(view.getSearchParams()).toMatchObject({
      next: '/explore/cafe/fernhouse?then=ask',
      why: 'askCard',
    });
    expect(asks()).toEqual([]);
    await view.unmount();
    mockAuth = { status: 'signedIn' };
    await showHere('fernhouse', '?then=ask');
    expect(asks()).toEqual(['fernhouse']);
    expect(screen.getByText(THANKS)).toBeOnTheScreen();
  });

  it('says so without internet, and the button stays', async () => {
    await show('fernhouse', PAGE);
    await act(async () => setConnection('offline'));
    await tap('ask-card');
    expect(screen.getByTestId('ask-card-error')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ask for a punch card here' })).toBeEnabled();
    expect(asks()).toEqual([]);
    await act(async () => setConnection('online'));
    await settle();
    await tap('ask-card');
    expect(screen.getByText(THANKS)).toBeOnTheScreen();
  });
});

describe('Plan a hangout', () => {
  it('opens the form with this café filled in, and Back comes back to it', async () => {
    const view = await show('grove-coffee', '21.2 Hangouts tab, nothing open');
    await tap('cafe-second-action');
    // The Hangouts tab's own checks: the rules come before a first hangout.
    if (screen.queryByTestId('meeting-terms-accept')) await tap('meeting-terms-accept');
    expect(view.getPathname()).toBe('/hangouts/start');
    expect(screen.getByRole('header', { name: 'Plan a hangout' })).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Where, Grove Coffee, /)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    await settle();
    expect(view.getPathname()).toBe('/explore/cafe/grove-coffee');
  });

  it('works for a café without a punch card too', async () => {
    const view = await show('fernhouse', '21.2 Hangouts tab, nothing open');
    await tap('cafe-second-action');
    if (screen.queryByTestId('meeting-terms-accept')) await tap('meeting-terms-accept');
    expect(view.getPathname()).toBe('/hangouts/start');
    expect(screen.getByLabelText(/^Where, Fernhouse, /)).toBeOnTheScreen();
  });

  it('opens the hangout they have already, one at a time', async () => {
    const view = await show('grove-coffee', '21.1 Hangouts tab');
    await tap('cafe-second-action');
    expect(view.getPathname()).toBe(`/hangouts/${MINE}`);
    expect(screen.getByTestId('hangout-one')).toBeOnTheScreen();
  });

  it('asks somebody who is not checked to be checked first', async () => {
    const view = await show('grove-coffee', '21.1 Hangouts tab, not verified');
    await tap('cafe-second-action');
    expect(view.getPathname()).toBe('/verify');
  });

  it('asks for sign-in first, and goes on with the plan after it', async () => {
    mockAuth = { status: 'signedOut' };
    const view = await show('grove-coffee', '21.1 Hangouts tab');
    await tap('cafe-second-action');
    expect(view.getSearchParams()).toMatchObject({
      next: '/explore/cafe/grove-coffee?then=plan',
      why: 'plan',
    });
    await view.unmount();
    mockAuth = { status: 'signedIn' };
    const back = await showHere('grove-coffee', '?then=plan');
    expect(back.getPathname()).toBe(`/hangouts/${MINE}`);
  });
});

describe('on the smallest phone, with the largest text (8.24, 8.25)', () => {
  it('keeps both buttons in view: 360 wide', async () => {
    const phone = { width: 360, height: 640, fontScale: 1 };
    mockPhone = { ...phone, scale: 2 };
    await show('grove-coffee', PAGE);
    const boxes = layOut(screen.toJSON() as unknown as Json, phone);
    const box = (id: string) => boxes.find((one) => one.node.props.testID === id)!;
    const main = box('cafe-main-action');
    const second = box('cafe-second-action');
    for (const button of [main, second]) {
      expect(button.height).toBeGreaterThanOrEqual(56);
      expect(button.x).toBeGreaterThanOrEqual(0);
      expect(button.x + button.width).toBeLessThanOrEqual(phone.width);
      expect(button.y + button.height).toBeLessThanOrEqual(phone.height);
    }
    expect(second.y).toBeCloseTo(main.y);
    // The one with an icon has more of the row, so that "Show my card" stays on one line (8.26).
    expect(main.width / second.width).toBeCloseTo(1.25, 1);
  });

  it('keeps only the main one at the foot at 360 wide with the largest text; the other scrolls (8.6)', async () => {
    const phone = { width: 360, height: 640, fontScale: 2 };
    mockPhone = { ...phone, scale: 2 };
    await show('grove-coffee', PAGE);
    const boxes = layOut(screen.toJSON() as unknown as Json, phone);
    const main = boxes.find((one) => one.node.props.testID === 'cafe-main-action')!;
    expect(main.y + main.height).toBeLessThanOrEqual(phone.height);
    expect(main.width).toBeGreaterThan(300);
    expect(screen.getAllByTestId('cafe-second-action')).toHaveLength(1);
    const page = screen.getByTestId('cafe-page-scroll');
    expect(within(page).getByTestId('cafe-second-action')).toHaveTextContent('Plan a hangout');
    expect(within(page).queryByTestId('cafe-main-action')).toBeNull();
  });

  it.each<[string, Phone, boolean]>([
    ['a small phone with the largest text', { width: 360, height: 640, fontScale: 2 }, true],
    ['a small phone', { width: 360, height: 640, fontScale: 1 }, false],
    ['a usual phone with the largest text', { width: 390, height: 844, fontScale: 2 }, false],
  ])('leaves the page its room: "Turn on location" on %s', async (_, phone, onPage) => {
    mockPhone = { ...phone, scale: 2 };
    const view = await show('grove-coffee', PAGE);
    await view.unmount();
    await setLocation({ kind: 'off' });
    await showHere('grove-coffee');
    // Once: on the page itself, or over the buttons at its foot.
    expect(screen.getAllByTestId('cafe-turn-on-location')).toHaveLength(1);
    const page = within(screen.getByTestId('cafe-page-scroll'));
    expect(page.queryAllByTestId('cafe-turn-on-location')).toHaveLength(onPage ? 1 : 0);
  });
});
