// Hangouts (21.1 to 21.20) through the real router on the simulated world: who sees what, starting one,
// asking, answering, leaving, cancelling, reporting, and every board on the smallest phone.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text, View } from 'react-native';

import HangoutsTab from '../src/app/(tabs)/hangouts';
import ChatScreen from '../src/app/chats/[id]';
import ChangeHangoutScreen from '../src/app/hangouts/[id]/change';
import HangoutScreen from '../src/app/hangouts/[id]/index';
import ReportHangoutScreen from '../src/app/hangouts/[id]/report';
import HangoutRequestsScreen from '../src/app/hangouts/[id]/requests';
import PlanHangoutScreen from '../src/app/hangouts/start';
import { closedAt } from '../src/components/hangouts/FormView';
import { dataSource, type MapCafe } from '../src/data';
import NotificationsScreen from '../src/app/notifications';
import PersonScreen from '../src/app/person/[id]/index';
import { AYESHA, BILAL_PAGE, MAHAM_PAGE, OMAR_PAGE } from '../src/data/invented';
import { HANGOUTS_SECTIONS, MINE, MINE_NOW, theirId } from '../src/data/sim/boards/hangouts';
import { ASKS_MS } from '../src/data/sim/hangoutsSource';
import { setConnection } from '../src/data/sim/connection';
import { worldNow } from '../src/data/sim/counter';
import {
  CHESS,
  FRIEND_NOW,
  READING,
  SKETCHING,
  STRANGER_NOW,
  WALK,
  WOMEN_NOW,
} from '../src/data/sim/seed/hangouts';
import { hangoutById, tell } from '../src/data/sim/rules/hangouts';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { trackScreen } from '../src/components/states';
import { lahoreMoment } from '../src/lib/lahore';
import { colors } from '../src/theme';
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
      <Stack screenLayout={trackScreen} screenOptions={{ headerShown: false, animation: 'none' }} />
    </View>
  ),
  index: Stub,
  '(tabs)/hangouts': HangoutsTab,
  'chats/[id]': ChatScreen,
  'hangouts/start': PlanHangoutScreen,
  'hangouts/now': Stub,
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
/** The rows of a group in the tab, from the top, by what is said of each. */
const rows = (group: string): string[] =>
  within(screen.getByTestId(group))
    .getAllByRole('button')
    .map((row) => row.props.accessibilityLabel as string);

beforeEach(() => {
  mockSignedOut = false;
  mockPhone = NORMAL;
});

describe('the tab', () => {
  it('has what is on now, then yours with who waits, then the ones to join', async () => {
    const view = await show('21.1 Hangouts tab');
    const all = written();
    const at = ['hangouts-now', 'hangouts-yours', 'hangouts-open'].map((id) =>
      all.indexOf(`"${id}"`),
    );
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeGreaterThan(0);
    expect(rows('hangouts-yours')).toContainEqual(
      expect.stringMatching(/^Coffee on Sunday, .* · Grove Coffee, 2 people want to join$/),
    );
    expect(rows('hangouts-yours')).toContainEqual(
      expect.stringMatching(/^Coffee and chess, Tomorrow, 4\spm · Grove Coffee, You're going$/),
    );
    // Somebody else's: the area, and the place never.
    expect(rows('hangouts-open')[0]).toMatch(
      /^A walk after work, .* · Gulberg III, \d places left · Started by Omar$/,
    );
    expect(all).not.toContain('banyan');
    await tap('hangouts-start');
    // One at a time: the button opens the one she has.
    expect(view.getPathname()).toBe(`/hangouts/${MINE}`);
    on('hangout-one');
  });

  it('gives the café of a friend who has one on now, and the area of everybody else', async () => {
    const view = await show('21.1 Hangouts tab');
    const now = rows('hangouts-now');
    expect(now).toContainEqual(
      expect.stringMatching(/^Coffee and bad films, on now, Until .* · Fernhouse, 3 places left/),
    );
    expect(now.join()).not.toMatch(/Larkspur|Brambling/);
    await tap(`hangout-${theirId(FRIEND_NOW)}`);
    expect(view.getPathname()).toBe(`/hangouts/${theirId(FRIEND_NOW)}`);
  });

  it.each([
    ['21.40 Hangouts tab, your own is on now', 'You started it'],
    ['21.40 Hangouts tab, somebody asks to join yours', '1 person wants to join'],
    ['21.41 Hangouts tab, your own is on, one going', 'Hira is coming'],
    ['21.41 Hangouts tab, your own is on, two going', 'Hira and 1 other are coming'],
  ])('%s: it is the first of all, with its café', async (label, says) => {
    const view = await show(label);
    expect(rows('hangouts-now')[0]).toMatch(
      new RegExp(`^Coffee and a chat, on now, Until .* · Grove Coffee, ${says}$`),
    );
    await tap(`hangout-${MINE_NOW}`);
    expect(view.getPathname()).toBe('/hangouts/now');
  });

  it('can plan one while another of hers is on', async () => {
    const view = await show('21.40 Hangouts tab, your own is on now');
    await tap('hangouts-start');
    expect(view.getPathname()).toBe('/hangouts/start');
    on('form-title');
  });

  it('narrows every group with the chips, and shows no heading without a row', async () => {
    await show('21.1 Hangouts tab');
    await tap('chip-Women only');
    on(`hangout-${SKETCHING}`);
    on(`hangout-${theirId(WOMEN_NOW)}`);
    off(`hangout-${WALK}`);
    off(`hangout-${theirId(STRANGER_NOW)}`);
    off('hangouts-yours');
    expect(screen.queryByText('Yours')).toBeNull();
    // Both: nothing for women is planned for today, and one is on.
    await tap('chip-Today');
    off('hangouts-open');
    on(`hangout-${theirId(WOMEN_NOW)}`);
  });

  it('shows somebody who is not checked the day and the area, and one way to be checked', async () => {
    const view = await show('21.1 Hangouts tab, not verified');
    expect(screen.getAllByText('Verify to join')).toHaveLength(1);
    off(`hangout-${SKETCHING}`);
    off(`hangout-${theirId(WOMEN_NOW)}`);
    off('chip-Women only');
    expect(written()).not.toMatch(/Women only/);
    // No time, no places and no name.
    expect(screen.getByTestId(`hangout-${WALK}`).props.accessibilityLabel).toMatch(
      /^A walk after work, [^,·]+ · Gulberg III$/,
    );
    expect(screen.getByTestId(`hangout-${theirId(STRANGER_NOW)}`).props.accessibilityLabel).toMatch(
      /^Best of three, Now · [^,·]+$/,
    );
    await tap('hangouts-verify-button');
    expect(view.getPathname()).toBe('/verify');
  });

  it('checks somebody before the form opens', async () => {
    const view = await show('21.1 Hangouts tab, not verified');
    await tap('hangouts-start');
    expect(view.getPathname()).toBe('/verify');
    off('form-title');
  });

  it('says that the team is looking, with nothing to do', async () => {
    await show('21.1 Hangouts tab, the team is checking you');
    on('hangouts-verify');
    off('hangouts-verify-button');
  });

  it('has the last list without internet: no place, nothing on now and no places left', async () => {
    await show('21.1 Hangouts tab');
    on('hangouts-now');
    await act(async () => setConnection('offline'));
    await settle();
    on('saved-line');
    off('hangouts-now');
    on(`hangout-${WALK}`);
    expect(written()).not.toMatch(/Grove Coffee|Fernhouse|places? left|want to join/);
  });

  it('follows the list while it is open', async () => {
    await show('21.1 Hangouts tab');
    on(`hangout-${READING}`);
    updateWorld(({ hangouts }) => ({
      hangouts: { ...hangouts, hangouts: hangouts.hangouts.filter((h) => h.id !== READING) },
    }));
    await settle();
    off(`hangout-${READING}`);
    on(`hangout-${WALK}`);
  });

  it('says why when the team has stopped somebody, with nothing to start', async () => {
    await show('21.1 Hangouts tab, stopped by the team');
    on('hangouts-suspended');
    off('hangouts-start');
  });

  it('has the empty street and Plan while there is none, and no chips', async () => {
    await show('21.2 Hangouts tab, nothing open');
    on('hangouts-none');
    expect(screen.getByTestId('hangout-scene', { includeHiddenElements: true })).toBeTruthy();
    off('chip-Today');
    on('hangouts-start');
  });

  it('has the street behind Plan, and bg where the words run under it', async () => {
    mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
    await show('21.2 Hangouts tab, nothing open');
    const laid = (testID: string, height: number) =>
      fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { height } } });
    await laid('hangouts', 556);
    await laid('hangouts-none', 126);
    await laid('hangouts-foot', 84);
    expect(screen.getByTestId('hangouts-foot')).not.toHaveStyle({ backgroundColor: colors.bg });
    await laid('hangouts-none', 300);
    expect(screen.getByTestId('hangouts-foot')).toHaveStyle({ backgroundColor: colors.bg });
  });

  it('does not say that there is none while it cannot know', async () => {
    await show('21.2 Hangouts tab, nothing open and no internet');
    off('hangouts-none');
    on('offline-full');
    // Nothing of an older answer shows, so nothing says how old it is.
    off('saved-line');
  });

  it('says that hangouts need the internet when the last answer had none', async () => {
    await show('21.2 Hangouts tab, nothing open');
    on('hangouts-none');
    await act(async () => setConnection('offline'));
    await settle();
    off('hangouts-none');
    expect(screen.getByText(/^Hangouts need the internet\./)).toBeOnTheScreen();
    off('saved-line');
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
    expect(screen.getByText("This hangout isn't available. It may be over.")).toBeOnTheScreen();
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
    expect(screen.getByTestId('hangout-place')).toHaveTextContent(/^Grove Coffee.*Gulberg III$/);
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

  it('scrolls "You are going" and Leave with the page, and keeps the foot of the others', async () => {
    const scrolls = (testID: string) => {
      let at = screen.getByTestId(testID).parent;
      while (at && at.type !== 'RCTScrollView') at = at.parent;
      return at !== null;
    };
    await show('21.9 You are going, at a café');
    expect(scrolls('hangout-is-going')).toBe(true);
    expect(scrolls('hangout-leave')).toBe(true);
    await show('21.6 Hangout page');
    expect(scrolls('hangout-area')).toBe(true);
    expect(scrolls('hangout-ask')).toBe(false);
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

describe('planning one', () => {
  it('goes from the tab to a yes: the form, the place, a request and the chat', async () => {
    const view = await show('21.1 Hangouts tab, none of your own');
    await tap('hangouts-start');
    // The rules come before a first hangout.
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
    expect(screen.getByText("It's planned")).toBeOnTheScreen();
    expect(screen.getByTestId('posted-when')).toHaveTextContent(/, at Grove Coffee$/);
    const { id } = own()!;
    await tap('posted-done');
    expect(view.getPathname()).toBe('/hangouts');
    await tap(`hangout-${id}`);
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
    // Typing a place clears the café that was picked.
    expect(screen.getByTestId('place-use')).toBeEnabled();
    await fireEvent.changeText(screen.getByTestId('place-name'), 'My roof, house 12');
    await settle();
    expect(screen.getByTestId('place-use')).toBeDisabled();
    await tap('place-area');
    await tap('area-0');
    await tap('place-use');
    expect(screen.getByTestId('form-place').props.accessibilityLabel).toMatch(
      /^Where, My roof, house 12, ./,
    );
    await tap('form-send');
    expect(screen.getByTestId('posted-when')).toHaveTextContent(/, at My roof, house 12$/);
    expect(own()!.place).toMatchObject({ kind: 'elsewhere', name: 'My roof, house 12' });
  });

  it('offers women only to women, and no time that has passed', async () => {
    await show('21.3 Plan a hangout, as a woman');
    on('form-who-women');
    await show('21.3 Plan a hangout, as a man');
    off('form-who-women');
    await show('21.3 Plan a hangout, a time that has passed');
    expect(screen.getByText('Pick a time that is still to come')).toBeOnTheScreen();
    expect(screen.getByTestId('form-send')).toBeDisabled();
  });

  it('keeps what was typed when it did not get there', async () => {
    await show('21.3 Plan a hangout, filled in');
    await act(async () => setConnection('offline'));
    await tap('form-send');
    on('form-error');
    expect(screen.getByTestId('form-title').props.value).toBe('Coffee on Sunday');
    expect(screen.getByTestId('form-place').props.accessibilityLabel).toContain('Grove Coffee');
  });

  it('has the café it was opened from filled in, and its name beside the arrow back', async () => {
    await show('21.3 Plan a hangout, from a café');
    expect(screen.getByTestId('form-place').props.accessibilityLabel).toMatch(
      /^Where, Fernhouse, /,
    );
    expect(screen.getAllByText('Fernhouse')).toHaveLength(2);
    expect(screen.getByText('Only people you accept see the café.')).toBeOnTheScreen();
  });

  it('opens the one she has when she comes by a link, and never the form', async () => {
    const view = await show('21.3 Plan a hangout, you have one already');
    expect(view.getPathname()).toBe(`/hangouts/${MINE}`);
    on('hangout-one');
    off('form-title');
  });

  it('sends somebody who is not checked to the check, and never to the form', async () => {
    const view = await show('21.3 Plan a hangout, not verified');
    expect(view.getPathname()).toBe('/verify');
    off('form-title');
  });

  it('asks somebody signed out to sign in', async () => {
    mockSignedOut = true;
    const view = await renderRouter(app, { initialUrl: '/hangouts/start' });
    await settle();
    await fireEvent.press(screen.getByText('Sign in'));
    await settle();
    expect(view.getPathname()).toBe('/sign-in');
  });

  it('says how much of a long title is left, and takes no more', async () => {
    await show('21.3 Plan a hangout, filled in');
    expect(screen.queryByText(/of 60/)).toBeNull();
    await fireEvent.changeText(screen.getByTestId('form-title'), 'x'.repeat(58));
    expect(screen.getByText('58 of 60')).toBeOnTheScreen();
    expect(screen.getByTestId('form-title').props.maxLength).toBe(60);
  });
});

describe('your own', () => {
  it('says "You started it" on the middle line of the arrow back', async () => {
    await show('21.10 Your hangout, two people wait');
    const mark = screen.getByTestId('hangout-yours');
    expect(mark).toHaveTextContent('You started it');
    expect(mark).not.toHaveStyle({ alignSelf: 'flex-start' });
    expect(mark.parent).toContainElement(screen.getByTestId('top-back'));
    expect(mark.parent).toHaveStyle({ alignItems: 'center' });
  });

  it('answers from the page of who asked, and goes back', async () => {
    const view = await show('21.11 Requests');
    await tap(`person-${OMAR_PAGE}`);
    expect(view.getPathname()).toContain('/person/');
    on('ask-bar');
    await tap('ask-accept');
    expect(view.getPathname()).toBe(`/hangouts/${MINE}/requests`);
    expect(hangout(MINE).guests).toEqual([BILAL_PAGE, OMAR_PAGE]);
  });

  it('has no buttons for somebody who was answered, before anything is read again', async () => {
    await show('21.11 Requests');
    const { hangouts } = dataSource();
    const spy = jest.spyOn(hangouts, 'answer').mockImplementation(async (id, person) => {
      const is = (await hangouts.requests(id))!;
      return { ok: true, data: { ...is, waiting: is.waiting.filter((one) => one.id !== person) } };
    });
    await tap(`decline-${OMAR_PAGE}`);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    off(`accept-${OMAR_PAGE}`);
    off(`decline-${OMAR_PAGE}`);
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

describe('a café that is closed then', () => {
  const NOON = lahoreMoment(2026, 11, 21, 12);
  const cafe = { opens: 9 * 60, closes: 22 * 60 } as MapCafe;
  it.each([
    ['open', 21, cafe, false],
    ['closed', 23, cafe, true],
    // General hours are not its own.
    ['not known to be closed', 23, { ...cafe, hoursConfirmed: false }, false],
    // The phone knows today's hours only.
    ['tomorrow, which it does not know', 47, cafe, false],
  ])('is %s', (_, hour, which, closed) => {
    const at = lahoreMoment(2026, 11, 21, hour);
    expect(closedAt(which, at, NOON)).toBe(closed);
  });
});

/** Omar's, on now at Fernhouse. */
const omars = () => theirId(FRIEND_NOW);
/** Only the hangouts change: nothing else in the world is told. */
const over = (id: string) =>
  updateWorld((world) => {
    const is = hangoutById(world, id)!;
    const until = new Date(worldNow(world) - 1000).toISOString();
    const hangouts = world.hangouts.hangouts.filter((h) => h.id !== id);
    return {
      hangouts: {
        ...world.hangouts,
        hangouts: [...hangouts, { ...is, now: { ...is.now!, until } }],
      },
    };
  });

describe('a notice', () => {
  it.each([
    ['who asks', '/requests', '/requests'],
    ['the hangout', undefined, ''],
  ])('opens %s', async (_, path, opened) => {
    await openBoard('21.5 Hangout planned');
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

  const NOTE = 'He was not at the table';
  async function writeAboutNow() {
    await openBoard('21.1 Hangouts tab');
    await renderRouter(app, { initialUrl: `/hangouts/${omars()}/report` });
    await settle();
    await fireEvent.changeText(screen.getByTestId('report-note'), NOTE);
  }

  it('stays when the hangout is over while it is written, and is sent', async () => {
    await writeAboutNow();
    await act(async () => over(omars()));
    await settle();
    expect(screen.getByTestId('report-note')).toHaveProp('value', NOTE);
    await tap('report-send');
    on('person-report-sent');
    expect(currentWorld()!.hangouts.reports).toMatchObject([{ hangoutId: omars(), note: NOTE }]);
  });

  it('keeps what was written while there is no internet', async () => {
    await writeAboutNow();
    await act(async () => setConnection('offline'));
    await settle();
    expect(screen.getByTestId('report-note')).toHaveProp('value', NOTE);
    await act(async () => setConnection('online'));
    await settle(3000);
    expect(screen.getByTestId('report-note')).toHaveProp('value', NOTE);
  });

  it('is about somebody who left while it was written', async () => {
    await show('21.19 Report a hangout');
    await tap('report-person');
    await tap(`report-who-${MAHAM_PAGE}`);
    await act(async () =>
      updateWorld(({ hangouts }) => ({
        hangouts: {
          ...hangouts,
          hangouts: hangouts.hangouts.map((h) =>
            h.id === CHESS ? { ...h, guests: h.guests.filter((id) => id !== MAHAM_PAGE) } : h,
          ),
        },
      })),
    );
    await settle();
    expect(screen.getByText('Maham is not told who reported it.')).toBeOnTheScreen();
    await tap('report-send');
    on('person-report-sent');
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
