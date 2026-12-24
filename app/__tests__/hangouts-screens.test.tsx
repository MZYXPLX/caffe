// Hangouts (21.1 to 21.20) through the real router on the simulated world: who sees what, starting one,
// asking, answering, leaving, cancelling, reporting, and every board on the smallest phone.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text, View } from 'react-native';

import HangoutsTab from '../src/app/(tabs)/hangouts';
import ChatScreen from '../src/app/chats/[id]';
import ChangeHangoutScreen from '../src/app/hangouts/[id]/change';
import HangoutScreen from '../src/app/hangouts/[id]/index';
import ReportHangoutScreen from '../src/app/hangouts/[id]/report';
import HangoutRequestsScreen from '../src/app/hangouts/[id]/requests';
import StartHangoutScreen from '../src/app/hangouts/start';
import NotificationsScreen from '../src/app/notifications';
import PersonScreen from '../src/app/person/[id]/index';
import { AYESHA, BILAL_PAGE, MAHAM_PAGE, OMAR_PAGE } from '../src/data/invented';
import { HANGOUTS_SECTIONS, MINE } from '../src/data/sim/boards/hangouts';
import { ASKS_MS } from '../src/data/sim/hangoutsSource';
import { setConnection } from '../src/data/sim/connection';
import { worldNow } from '../src/data/sim/counter';
import { CHESS, SKETCHING, WALK } from '../src/data/sim/seed/hangouts';
import { hangoutById, tell } from '../src/data/sim/rules/hangouts';
import { currentWorld, updateWorld } from '../src/data/sim/store';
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
  '(tabs)/hangouts': HangoutsTab,
  'chats/[id]': ChatScreen,
  'hangouts/start': StartHangoutScreen,
  'hangouts/[id]/index': HangoutScreen,
  'hangouts/[id]/requests': HangoutRequestsScreen,
  'hangouts/[id]/change': ChangeHangoutScreen,
  'hangouts/[id]/report': ReportHangoutScreen,
  notifications: NotificationsScreen,
  'person/[id]/index': PersonScreen,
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
const hangout = (id: string) => hangoutById(currentWorld()!, id)!;
const own = () => currentWorld()!.hangouts.hangouts.find((h) => h.by === AYESHA.id);
const written = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  mockSignedOut = false;
  mockPhone = NORMAL;
});

describe('the tab', () => {
  it('has yours first with who waits, then the open ones, and never a place', async () => {
    const view = await show('21.1 Hangouts tab');
    on(`hangout-${MINE}`);
    expect(
      screen.getByLabelText(/^Coffee on Sunday.*You started it, 2 waiting$/),
    ).toBeOnTheScreen();
    on(`hangout-${WALK}`);
    expect(written()).not.toMatch(/Grove Coffee|banyan/);
    await tap('chip-Women only');
    on(`hangout-${SKETCHING}`);
    off(`hangout-${WALK}`);
    // One at a time: Start opens the one she has.
    await tap('hangouts-start');
    expect(view.getPathname()).toBe(`/hangouts/${MINE}`);
    on('hangout-one');
  });

  it('shows somebody who is not checked the day and the area, and the way to be checked', async () => {
    const view = await show('21.1 Hangouts tab, not verified');
    on('hangouts-verify');
    off(`hangout-${SKETCHING}`);
    expect(written()).not.toContain('Omar');
    await tap('hangouts-start');
    expect(view.getPathname()).toBe('/verify');
  });

  it('says why when the team has stopped somebody, with nothing to start', async () => {
    await show('21.1 Hangouts tab, stopped by the team');
    on('hangouts-suspended');
    off('hangouts-start');
  });

  it('has one line and Start while there is none', async () => {
    await show('21.2 Hangouts tab, nothing open');
    on('hangouts-none');
    on('hangouts-start');
  });

  it('asks somebody signed out to sign in, and brings them back', async () => {
    mockSignedOut = true;
    await show('21.1 Hangouts tab, signed out');
    await tap('hangouts-sign-in-button');
    expect(screen.getByText('At /sign-in for /hangouts')).toBeOnTheScreen();
  });
});

describe('one hangout, from outside', () => {
  it('says the area, asks with one tap, and has the place only after a yes', async () => {
    await show('21.6 Hangout page');
    expect(screen.getByTestId('hangout-area')).toHaveTextContent(
      'Gulberg IIIYou see the exact place once Omar accepts you.',
    );
    off('hangout-place');
    await tap('hangout-ask');
    on('hangout-is-sent');
    expect(hangout(WALK).waiting).toEqual([AYESHA.id]);
    expect(written()).not.toContain('banyan');
    await tap('hangout-withdraw');
    on('hangout-ask');
    expect(hangout(WALK).waiting).toEqual([]);
  });

  it.each([
    ['21.7 Request sent', 'hangout-is-sent'],
    ['21.7 Full', 'hangout-is-full'],
    ['21.7 Hangout cancelled', 'hangout-is-cancelled'],
    ['21.7 Hangout over', 'hangout-is-over'],
    ['21.7 No place for you', 'hangout-is-declined'],
    ['21.6 Hangout page, the team is checking you', 'hangout-is-checking'],
  ])('%s: says so, with no place and nothing to ask', async (label, testID) => {
    await show(label);
    on(testID);
    off('hangout-ask');
    off('hangout-place');
    expect(written()).not.toMatch(/banyan|Grove Coffee/);
  });

  it('gives one for women the same sentence as one that is not there', async () => {
    await show('21.6 Hangout page, not available to you');
    expect(screen.getByText("This hangout isn't available to you.")).toBeOnTheScreen();
    expect(written()).not.toMatch(/women/i);
  });

  it('opens from a link while signed out, by way of signing in', async () => {
    mockSignedOut = true;
    await show('21.6 Hangout page, signed out');
    await tap('hangout-sign-in');
    expect(screen.getByText(`At /sign-in for /hangouts/${WALK}`)).toBeOnTheScreen();
  });

  it('sends somebody who is not checked to the check', async () => {
    const view = await show('21.6 Hangout page, not verified');
    expect(written()).not.toMatch(/Omar|banyan/);
    await tap('hangout-verify');
    expect(view.getPathname()).toBe('/verify');
  });

  it('hides its buttons and the places left while there is no internet', async () => {
    await show('21.6 Hangout page');
    expect(screen.getByText(/places left/)).toBeOnTheScreen();
    await act(async () => setConnection('offline'));
    await settle();
    off('hangout-ask');
    expect(screen.queryByText(/places left|\d going/)).toBeNull();
  });
});

describe('going', () => {
  it('has the place, the way there and who else goes', async () => {
    await show('21.9 You are going, at a café');
    on('hangout-place');
    expect(screen.getByTestId('hangout-place')).toHaveTextContent(
      /^Grove Coffee.*Gulberg III\. A partner café\.$/,
    );
    // Who started it is the first of those who go, and the last is you.
    expect(screen.getByText(/^Started it · /)).toBeOnTheScreen();
    expect(screen.getByText('You')).toBeOnTheScreen();
    on('hangout-route');
    on(`person-${MAHAM_PAGE}`);
    await show('21.9 You are going, somewhere else');
    on('hangout-place');
    // Another place is words alone: there is no point to send anybody to.
    off('hangout-route');
  });

  it('is left after a question, and the place is gone', async () => {
    const view = await show('21.18 Leave, are you sure');
    await tap('leave-hangout-no');
    expect(hangout(CHESS).guests).toContain(AYESHA.id);
    await tap('hangout-leave');
    await tap('leave-hangout-yes');
    expect(hangout(CHESS).guests).toEqual([MAHAM_PAGE]);
    expect(view.getPathname()).toBe('/hangouts');
    expect(written()).not.toContain('Grove Coffee');
  });
});

describe('starting one', () => {
  it('goes from the tab to a yes: the form, the place, a request and the chat', async () => {
    const view = await show('21.1 Hangouts tab, none of your own');
    await tap('hangouts-start');
    // The rules come before a first hangout.
    await tap('meeting-terms-adult');
    await tap('meeting-terms-accept');
    expect(view.getPathname()).toBe('/hangouts/start');
    expect(screen.getByTestId('form-send')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('form-title'), 'Coffee at Grove Coffee');
    await tap('form-day');
    await tap('choice-2');
    await tap('form-time');
    await tap('choice-20');
    await tap('form-place');
    await tap('cafe-grove-coffee');
    await tap('place-use');
    await tap('form-send');
    // Everybody reads the title: it cannot say where.
    expect(own()).toBeUndefined();
    expect(screen.getByText(/The title says where it is/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('form-title'), 'Coffee and a book');
    await tap('form-send');
    on('posted-hidden');
    const { id } = own()!;
    await tap('posted-see');
    expect(view.getPathname()).toBe(`/hangouts/${id}`);
    on('hangout-place');
    await settle(ASKS_MS * 2);
    expect(screen.getAllByText('2 people are waiting for your answer')).not.toHaveLength(0);
    await tap('hangout-requests');
    await tap(`accept-${OMAR_PAGE}`);
    expect(hangout(id)).toMatchObject({ guests: [OMAR_PAGE], waiting: [MAHAM_PAGE] });
    expect(screen.getByTestId('requests-count')).toHaveTextContent('1 of 4 going');
    await tap(`decline-${MAHAM_PAGE}`);
    on('requests-none');
    await tap('requests-chat');
    on('chat-hangout');
    await tap('chat-more');
    await tap('chat-menu-remove');
    expect(view.getPathname()).toBe(`/hangouts/${id}/requests`);
    await tap(`remove-${OMAR_PAGE}`);
    await tap('remove-guest-yes');
    expect(hangout(id).guests).toEqual([]);
  });

  it('takes another place with its area, and says only the area to the rest', async () => {
    await show('21.4 Pick the place');
    expect(screen.getByTestId('place-use')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('place-name'), 'My roof, house 12');
    await settle();
    expect(screen.getByTestId('place-use')).toBeDisabled();
    await tap('place-area');
    await tap('area-0');
    await tap('place-use');
    expect(screen.getByText(/^My roof, house 12, ./)).toBeOnTheScreen();
    await tap('form-send');
    on('posted-hidden');
    expect(own()!.place).toMatchObject({ kind: 'elsewhere', name: 'My roof, house 12' });
  });

  it('offers women only to women, and no time that has passed', async () => {
    await show('21.3 Start a hangout, as a woman');
    on('form-who-women');
    await show('21.3 Start a hangout, as a man');
    off('form-who-women');
    await show('21.3 Start a hangout, a time that has passed');
    expect(screen.getByText('Pick a time that is still to come')).toBeOnTheScreen();
    expect(screen.getByTestId('form-send')).toBeDisabled();
  });

  it('keeps what was typed when it did not get there', async () => {
    await show('21.3 Start a hangout, filled in');
    await act(async () => setConnection('offline'));
    await tap('form-send');
    on('form-error');
    expect(screen.getByTestId('form-title').props.value).toBe('Coffee on Sunday');
  });
});

describe('your own', () => {
  it('answers from the page of who asked, and goes back', async () => {
    const view = await show('21.11 Requests');
    await tap(`person-${OMAR_PAGE}`);
    expect(view.getPathname()).toContain('/person/');
    on('ask-bar');
    await tap('ask-accept');
    expect(view.getPathname()).toBe(`/hangouts/${MINE}/requests`);
    expect(hangout(MINE).guests).toEqual([BILAL_PAGE, OMAR_PAGE]);
  });

  it('cannot take more than it has room for, and says so', async () => {
    const view = await show('21.12 Requests, your hangout is full');
    on('requests-full');
    expect(screen.getByTestId(`accept-${OMAR_PAGE}`)).toBeDisabled();
    await tap(`accept-${OMAR_PAGE}`);
    expect(hangout(MINE).waiting).toEqual([OMAR_PAGE]);
    await tap('requests-change');
    expect(view.getPathname()).toBe(`/hangouts/${MINE}/change`);
  });

  it('has nothing left to answer once it has started', async () => {
    await show('21.13 Requests, it has started');
    expect(screen.getByText(/have lapsed/)).toBeOnTheScreen();
    off(`accept-${OMAR_PAGE}`);
  });

  it('is changed, and only what changed is sent', async () => {
    await show('21.16 Change a hangout, two people going');
    off('form-who-women');
    const before = hangout(MINE);
    await fireEvent.changeText(screen.getByTestId('form-title'), 'Tea on Sunday');
    // Another title is told to nobody.
    off('form-told');
    await tap('form-send');
    expect(hangout(MINE)).toEqual({ ...before, title: 'Tea on Sunday' });
  });

  it('says who is told once the time is another one', async () => {
    await show('21.16 Change a hangout, two people going');
    await tap('form-time');
    await tap('choice-0');
    on('form-told');
    expect(screen.getByText('Bilal and Maham are told')).toBeOnTheScreen();
  });

  it('is cancelled after a question that says who is told', async () => {
    const view = await show('21.17 Cancel a hangout');
    expect(screen.getByText(/^Bilal is told, and so is the person waiting\./)).toBeOnTheScreen();
    await tap('cancel-hangout-yes');
    expect(hangout(MINE).cancelledAt).not.toBeNull();
    expect(view.getPathname()).toBe('/hangouts');
    off(`hangout-${MINE}`);
  });
});

describe('a notice', () => {
  it.each([
    ['who asks', '/requests', '/requests'],
    ['the hangout', undefined, ''],
  ])('opens %s', async (_, path, opened) => {
    await openBoard('21.5 Hangout posted');
    const told = { title: 'Something about it', path, from: OMAR_PAGE, list: 'asks to join' };
    updateWorld((world) => ({
      inbox: tell(world.inbox, hangoutById(world, MINE)!, [AYESHA.id], told, worldNow(world)),
    }));
    const view = await renderRouter(app, { initialUrl: '/notifications' });
    await settle();
    await fireEvent.press(screen.getAllByLabelText(/asks to join/)[0]!);
    await settle();
    expect(view.getPathname()).toBe(`/hangouts/${MINE}${opened}`);
  });
});

describe('a report', () => {
  it('is about the hangout, then hides who started it, and asks whether to leave as well', async () => {
    const view = await show('21.19 Report a hangout');
    await tap('report-hangout');
    await tap('report-send');
    on('person-report-sent');
    await tap('report-hide');
    expect(currentWorld()!.pages.hidden[AYESHA.id]).toContain(BILAL_PAGE);
    // Hiding takes nobody out of a hangout.
    expect(hangout(CHESS).guests).toContain(AYESHA.id);
    await tap('hide-part-yes');
    expect(hangout(CHESS).guests).toEqual([MAHAM_PAGE]);
    expect(view.getPathname()).toBe('/hangouts');
  });

  it('is about somebody in it once one is picked', async () => {
    await show('21.19 Report a hangout');
    await tap('report-person');
    expect(screen.getByTestId('report-send')).toBeDisabled();
    await tap(`report-who-${MAHAM_PAGE}`);
    expect(screen.getByText('Maham is not told who reported it.')).toBeOnTheScreen();
    await tap('report-send');
    on('person-report-sent');
  });
});

describe('on a phone 360 wide', () => {
  const boards = HANGOUTS_SECTIONS.flatMap((section) => section.boards.map((b) => b.label));
  const sizes = boards.flatMap((label) => [1, 2].map((fontScale) => ({ label, fontScale })));

  it.each(sizes)('$label fits, text at $fontScale', async ({ label, fontScale }) => {
    mockPhone = { width: 360, height: 640, scale: 3, fontScale };
    mockSignedOut = label.endsWith('signed out');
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
