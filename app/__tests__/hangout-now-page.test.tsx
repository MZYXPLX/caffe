// A hangout that is on now, from the other side (21.35 to 21.39, 21.42, 21.43), through the real router on the
// simulated world: who sees the café, asking, being let in, and what is left once it is over.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text, View } from 'react-native';

import ChatScreen from '../src/app/chats/[id]';
import HangoutScreen from '../src/app/hangouts/[id]/index';
import ReportHangoutScreen from '../src/app/hangouts/[id]/report';
import HangoutRequestsScreen from '../src/app/hangouts/[id]/requests';
import { chatEngine } from '../src/data';
import { AYESHA, BILAL_PAGE, HIRA_PAGE, OMAR_PAGE } from '../src/data/invented';
import { MINE_NOW, theirId } from '../src/data/sim/boards/hangouts';
import { HANGOUTS_NOW_SECTIONS } from '../src/data/sim/boards/hangoutsNow';
import { setConnection } from '../src/data/sim/connection';
import { worldNow } from '../src/data/sim/counter';
import { hangoutById } from '../src/data/sim/rules/hangoutTie';
import { withHangout } from '../src/data/sim/rules/hangouts';
import { STRANGER_NOW } from '../src/data/sim/seed/hangouts';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import type { SimHangout } from '../src/data/sim/types';
import { openHangoutPath } from '../src/lib/startingHangout';
import { find, layOut, type Json, type Phone } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/counterMode', () => ({ useCounterMode: () => 'off' }));
let mockSignedOut = false;
jest.mock('../src/lib/auth', () => ({
  useAuth: () =>
    mockSignedOut
      ? { status: 'signedOut' }
      : { status: 'signedIn', userId: 'ayesha', phone: '923000000000' },
  useAuthIfAny: () => (mockSignedOut ? { status: 'signedOut' } : null),
}));
const NORMAL = { width: 390, height: 844, scale: 2, fontScale: 1 };
let mockPhone = NORMAL;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

jest.setTimeout(60_000);

function Stub() {
  const { next } = useGlobalSearchParams<{ next?: string }>();
  return <Text>{`At ${usePathname()}${next ? ` for ${next}` : ''}`}</Text>;
}
const app = {
  _layout: () => (
    <View testID="page" style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
    </View>
  ),
  index: Stub,
  '(tabs)/hangouts': Stub,
  'chats/[id]': ChatScreen,
  'hangouts/[id]/index': HangoutScreen,
  'hangouts/now': Stub,
  'hangouts/[id]/requests': HangoutRequestsScreen,
  'hangouts/[id]/report': ReportHangoutScreen,
  'person/[id]/index': Stub,
  'person/[id]/report': Stub,
  'sign-in/index': Stub,
  verify: Stub,
};

// The router's test library runs on fake timers.
const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function show(label: string) {
  const { pathname, params = {} } = await openBoard(label);
  const rest = { ...params };
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => {
    delete rest[key];
    return encodeURIComponent(params[key]!);
  });
  const view = await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(rest)}` });
  await settle();
  return view;
}
async function tap(testID: string) {
  // The screen on top: the ones under it stay mounted.
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
const on = (testID: string) => expect(screen.getAllByTestId(testID).at(-1)).toBeOnTheScreen();
const off = (testID: string) => expect(screen.queryByTestId(testID)).toBeNull();
const written = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  mockSignedOut = false;
  mockPhone = NORMAL;
});

const hangout = (name: string) => hangoutById(currentWorld()!, theirId(name))!;
/** Somebody else does something to it while the page is open. */
const change = (name: string, how: Partial<SimHangout>) =>
  act(async () => {
    updateWorld((world) => ({
      hangouts: withHangout(world, { ...hangoutById(world, theirId(name))!, ...how }),
    }));
  });
const inScene = { includeHiddenElements: true };

describe('from outside', () => {
  it('has the area, until when and who started it, and no café', async () => {
    await show('21.35 On now');
    expect(screen.getByText('Best of three')).toBeOnTheScreen();
    expect(screen.getByTestId('hangout-area')).toHaveTextContent(/^Now, until .+ · /);
    expect(screen.getByText('Started by Bilal · 1 place left')).toBeOnTheScreen();
    expect(screen.getByText('You see the café once Bilal says yes.')).toBeOnTheScreen();
    expect(screen.queryByTestId('ground-light', inScene)).toBeNull();
    expect(written()).not.toContain('Larkspur');
    await tap(`person-${BILAL_PAGE}`);
    expect(screen.getByText(`At /person/${BILAL_PAGE}`)).toBeOnTheScreen();
  });

  it('asks with one tap, takes it back, and shows the café after a yes', async () => {
    await show('21.35 On now');
    await tap('hangout-ask');
    expect(screen.getByText('Request sent')).toBeOnTheScreen();
    expect(screen.getByText("We'll tell you when Bilal answers.")).toBeOnTheScreen();
    expect(screen.getByTestId('hangout-scene-asking', inScene)).toBeTruthy();
    await tap('hangout-withdraw');
    on('hangout-ask');
    await tap('hangout-ask');
    expect(written()).not.toContain('Larkspur');
    await change(STRANGER_NOW, { waiting: [], guests: [AYESHA.id] });
    await settle();
    expect(screen.getByText('Bilal is at Larkspur')).toBeOnTheScreen();
    expect(screen.getByTestId('ground-light', inScene)).toBeTruthy();
  });

  it('says it is full when somebody else got the last place', async () => {
    await show('21.35 On now, the last place goes as you ask');
    await tap('hangout-ask');
    expect(screen.getByTestId('hangout-error')).toHaveTextContent('Every place is taken.');
    on('hangout-is-full');
    off('hangout-ask');
  });

  it('keeps a request while every place is taken', async () => {
    await show('21.37 On now, you asked and it filled up');
    on('hangout-is-sent');
    on('hangout-withdraw');
    off('hangout-is-full');
  });

  it.each([
    ['21.35 On now, every place taken', 'hangout-is-full'],
    ['21.35 On now, no place for you', 'hangout-is-declined'],
  ])('%s: says so, with nothing to ask', async (label, testID) => {
    await show(label);
    on(testID);
    off('hangout-ask');
    expect(written()).not.toContain('Larkspur');
  });

  it('has the title, "now" and the area for somebody who is not checked, and the way to be', async () => {
    const view = await show('21.35 On now, not verified');
    expect(screen.getByTestId('hangout-area')).toHaveTextContent(/^Now · /);
    expect(written()).not.toMatch(/Bilal|Larkspur|until|places? left/);
    await tap('hangout-verify');
    expect(view.getPathname()).toBe('/verify');
  });
});

describe('a friend', () => {
  it('sees the café, and why', async () => {
    await show("21.36 A friend's is on now");
    expect(screen.getByTestId('hangout-place')).toHaveTextContent(/^Now, until .+ · Fernhouse$/);
    expect(screen.getByText('You see the café because you are friends.')).toBeOnTheScreen();
    expect(screen.getByTestId('ground-light', inScene)).toBeTruthy();
    on('hangout-ask');
  });

  it('sees it before the check as well, and joins after it', async () => {
    await show("21.42 A friend's is on now, not verified");
    expect(screen.getByTestId('hangout-place')).toHaveTextContent(/Fernhouse$/);
    expect(
      screen.getByText('Verify once, with a picture and a short video, to join.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Verify to join')).toBeOnTheScreen();
    off('hangout-ask');
  });

  it('sees nothing of it without internet', async () => {
    await show("21.36 A friend's is on now");
    await act(async () => setConnection('offline'));
    await settle();
    expect(written()).not.toContain('Fernhouse');
    off('hangout-ask');
  });
});

it.each([
  '21.35 On now',
  "21.36 A friend's is on now",
  '21.37 On now, you asked',
  '21.38 On now, you are in',
])('%s has a cross to close it', async (label) => {
  await show(label);
  expect(screen.getByTestId('top-back')).toHaveAccessibleName('Close');
});

describe('let in', () => {
  it('has the café, the walk, the chat, and gives the place back with one tap', async () => {
    const view = await show('21.38 On now, you are in');
    expect(screen.getByText('Bilal is at Larkspur')).toBeOnTheScreen();
    expect(screen.getByTestId('hangout-route')).toHaveProp(
      'accessibilityLabel',
      expect.stringMatching(/^Route to Larkspur/),
    );
    on('hangout-chat');
    await tap('hangout-leave');
    expect(hangout(STRANGER_NOW).guests).toEqual([]);
    expect(view.getPathname()).toBe('/hangouts');
  });

  it('is told there is no place once taken out, and the café is gone', async () => {
    await show('21.38 On now, you are in');
    await change(STRANGER_NOW, { guests: [], declined: [AYESHA.id] });
    await settle();
    on('hangout-is-declined');
    expect(written()).not.toContain('Larkspur');
    expect(screen.queryByTestId('ground-light', inScene)).toBeNull();
  });

  it('hears that it is over while the page is open, with the way to the chat', async () => {
    const view = await show('21.38 On now, you are in');
    const until = new Date(worldNow(currentWorld()!) - 1000).toISOString();
    await change(STRANGER_NOW, { now: { ...hangout(STRANGER_NOW).now!, until } });
    await settle();
    expect(screen.getByText('This hangout is over')).toBeOnTheScreen();
    expect(screen.getByText(/^The chat stays open until /)).toBeOnTheScreen();
    expect(written()).not.toContain('Larkspur');
    off('hangout-route');
    await tap('hangout-chat');
    expect(view.getPathname()).toBe(`/chats/${hangout(STRANGER_NOW).chatId}`);
  });

  it('is not there any more for somebody who only looked at it, with the way to the others', async () => {
    const view = await show('21.35 On now');
    const until = new Date(worldNow(currentWorld()!) - 1000).toISOString();
    await change(STRANGER_NOW, { now: { ...hangout(STRANGER_NOW).now!, until } });
    await settle();
    expect(screen.getByText("This hangout isn't available. It may be over.")).toBeOnTheScreen();
    await tap('hangout-to-tab');
    expect(view.getPathname()).toBe('/hangouts');
  });

  it('says no day for a chat that the team closed with it', async () => {
    await show('21.7 It was on, and you were in it');
    expect(screen.getByText(/^The chat stays open until /)).toBeOnTheScreen();
    const { chatId } = hangout(STRANGER_NOW);
    const until = new Date(worldNow(currentWorld()!) - 1000).toISOString();
    await act(async () => {
      updateWorld(({ chats }) => ({
        chats: {
          ...chats,
          chats: chats.chats.map((c) => (c.id === chatId ? { ...c, closesAt: until } : c)),
        },
      }));
      await chatEngine.refreshList();
    });
    await settle();
    expect(screen.queryByText(/^The chat stays open until /)).toBeNull();
    on('hangout-chat');
  });

  it('has no chat to go to for somebody who had only asked', async () => {
    await show('21.7 It was on, and you had asked');
    expect(screen.getByText('This hangout is over')).toBeOnTheScreen();
    off('hangout-chat');
    expect(written()).not.toContain('Larkspur');
  });
});

describe('its chat', () => {
  it('has the café and Route for a guest, and the menu of a hangout', async () => {
    const view = await show('21.39 Chat, from the other side');
    expect(screen.getByTestId('chat-hangout')).toHaveTextContent(/^Larkspur, .+Now, until /);
    on('chat-route');
    expect(screen.getByTestId('chat-under')).toHaveTextContent('Bilal and you');
    await tap('chat-more');
    expect(screen.getByText('Mute this chat')).toBeOnTheScreen();
    off('chat-menu-clear');
    off('chat-menu-remove');
    await tap('chat-menu-leave');
    expect(view.getPathname()).toBe(`/hangouts/${theirId(STRANGER_NOW)}`);
    await tap('leave-hangout-yes');
    expect(hangout(STRANGER_NOW).guests).toEqual([]);
  });

  it('is reported from its menu with one tap', async () => {
    await show('21.39 Chat, from the other side');
    await tap('chat-more');
    await tap('chat-menu-report');
    on('hangout-report-page');
  });

  it('has no Route for who started it, and Remove someone in place of Leave', async () => {
    const view = await show('21.14 Chat of your own that is on now');
    expect(screen.getByTestId('chat-under')).toHaveTextContent('You and Hira');
    on('chat-hangout');
    off('chat-route');
    await tap('chat-more');
    off('chat-menu-leave');
    await tap('chat-menu-remove');
    expect(view.getPathname()).toBe(`/hangouts/${MINE_NOW}/requests`);
    on(`remove-${HIRA_PAGE}`);
  });

  it('says how long it stays open once the hangout is over, and no place', async () => {
    await show('21.39 Chat, the hangout is over');
    expect(screen.getByTestId('chat-hangout')).toHaveTextContent(
      /^This hangout is overThe chat stays open until /,
    );
    expect(written()).not.toContain('Larkspur');
    off('chat-route');
    on('composer-text');
    await tap('chat-more');
    off('chat-menu-leave');
  });
});

it('opens each at the page it has', () => {
  const [id, now, status] = ['x', true, 'on'] as const;
  expect(openHangoutPath({ id, now, status, mine: 'starter' })).toBe('/hangouts/now?id=x');
  expect(openHangoutPath({ id, now, status, mine: 'none' })).toBe('/hangouts/x?now=1');
  expect(openHangoutPath({ id, now, status: 'over', mine: 'starter' })).toBe('/hangouts/x?now=1');
  expect(openHangoutPath({ id, now: false, status, mine: 'starter' })).toBe('/hangouts/x');
});

it('sends who started it to the screen of their own', async () => {
  await show('21.11 Requests, on now');
  const view = await renderRouter(app, { initialUrl: `/hangouts/${MINE_NOW}` });
  await settle();
  expect(view.getPathname()).toBe('/hangouts/now');
});

const laid = (testID: string, height: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { height } } });

it('stands higher and smaller where the words and buttons need the room', async () => {
  mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
  await show('21.35 On now');
  // Nothing is drawn before it is known where, so that it does not jump.
  expect(screen.queryByTestId('hangout-scene', inScene)).toBeNull();
  await laid('hangout-words', 122);
  await laid('hangout-foot', 108);
  expect(screen.getByTestId('hangout-scene', inScene)).toBeTruthy();
  // Its words end over the buttons: 640, less 32 under them, 108, 16 between, and 122.
  expect(screen.getByTestId('hangout-words')).toHaveStyle({ marginTop: 362 - 48 });
});

it('draws the street also when there is nothing to tap', async () => {
  mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
  await show('21.7 It was on, and you had asked');
  await laid('hangout-words', 96);
  await laid('hangout-foot', 0);
  expect(screen.getByTestId('hangout-scene', inScene)).toBeTruthy();
});

it('gets smaller with the largest text, so that the button is in view', async () => {
  mockPhone = { width: 360, height: 640, scale: 2, fontScale: 2 };
  await show("21.36 A friend's is on now");
  await laid('hangout-words', 325);
  await laid('hangout-foot', 128);
  expect(screen.getByTestId('hangout-scene', inScene)).toBeTruthy();
  // The words begin at 197 and end at 522: 62 of button after 16 is well over the 640 there are.
  expect(screen.getByTestId('hangout-words')).toHaveStyle({ marginTop: 197 - 48 });
});

it('says how far the café is once you are in', async () => {
  await show('21.38 On now, you are in');
  expect(screen.getByTestId('hangout-route')).toHaveTextContent(/^Route · \d+\smin$/);
});

it('says that both places are taken when there are two', async () => {
  await show('21.35 On now, every place taken');
  expect(screen.getByText(/^Both places are taken\./)).toBeOnTheScreen();
});

it('keeps the name of the place over the chat with the largest text', async () => {
  mockPhone = { width: 360, height: 640, scale: 2, fontScale: 2 };
  await show('21.14 Chat of your own that is on now');
  expect(screen.getByTestId('chat-hangout')).toHaveTextContent('Grove Coffee');
});

it('takes requests while it is on', async () => {
  await show('21.11 Requests, on now');
  expect(screen.getByText(/ · Now, until /)).toBeOnTheScreen();
  await tap(`accept-${OMAR_PAGE}`);
  expect(hangoutById(currentWorld()!, MINE_NOW)!.guests).toEqual([HIRA_PAGE, OMAR_PAGE]);
});

describe('on a phone 360 wide', () => {
  const boards = HANGOUTS_NOW_SECTIONS.flatMap((section) => section.boards.map((b) => b.label));
  const sizes = boards.flatMap((label) => [1, 2].map((fontScale) => ({ label, fontScale })));

  it.each(sizes)('$label fits, text at $fontScale', async ({ label, fontScale }) => {
    mockPhone = { width: 360, height: 640, scale: 3, fontScale };
    await show(label);
    const phone: Phone = { ...mockPhone, oneLine: false };
    const boxes = layOut(find(screen.toJSON() as unknown as Json, 'page')!, phone);
    expect(boxes.length).toBeGreaterThan(10);
    /** The chips scroll sideways, and may go past the edge. */
    const sideways = (i: number): boolean =>
      i >= 0 && (boxes[i]!.node.props.horizontal === true || sideways(boxes[i]!.parent));
    const wide = boxes.filter(
      ({ x, width, parent }) => (x < -1 || x + width > 361) && !sideways(parent),
    );
    expect(wide.map(({ node, x, width }) => [node.type, node.props.testID, x, width])).toEqual([]);
    const low = boxes.filter(({ node, height }) => {
      const slop = node.props.hitSlop as number | { top?: number; bottom?: number } | undefined;
      const more = typeof slop === 'number' ? slop * 2 : (slop?.top ?? 0) + (slop?.bottom ?? 0);
      return node.props.accessibilityRole === 'button' && height + more < 47.5;
    });
    expect(low.map(({ node, height }) => [node.props.accessibilityLabel, height])).toEqual([]);
  });
});
