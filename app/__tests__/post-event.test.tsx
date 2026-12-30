// Posting an event (13.5, 13.14 to 13.17) through its real screen, in the simulated world with Zara Iqbal
// on the phone: any café, who can come, never twice, and what is kept when something goes wrong.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BackHandler, Share, View } from 'react-native';

import ChangeScreen from '../src/app/organiser/[communityId]/event/[eventId]/change';
import ManageScreen from '../src/app/organiser/[communityId]/event/[eventId]/index';
import EventsScreen from '../src/app/organiser/[communityId]/index';
import PostScreen from '../src/app/organiser/[communityId]/post';
import { CafePicker, cafeOrder, pickerItems } from '../src/components/organiser/CafePicker';
import { movedText, whoWords } from '../src/components/organiser/PostEventView';
import { eventStatus } from '../src/components/organiser/copy';
import { fitTimes, midnight } from '../src/components/organiser/when';
import { communitiesData, type MapCafe, type OrganiserEvent } from '../src/data';
import { CITY_CAFES } from '../src/data/invented';
import { setConnection } from '../src/data/sim/connection';
import { worldNow } from '../src/data/sim/counter';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { setMyVerification } from '../src/data/sim/verificationSource';
import { find, layOut, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
const mockPhone = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockPhone, { width: 390, height: 844, fontScale: 1 });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await setConnection('online');
});

type Screen = () => React.ReactElement | null;
const settle = () => act(async () => new Promise((done) => setTimeout(done, 60)));
const tap = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const type = (testID: string, words: string) =>
  fireEvent.changeText(screen.getByTestId(testID), words);
async function show(label: string, Page: Screen = PostScreen, params: Record<string, string> = {}) {
  mockParams = { ...(await openBoard(label)).params, ...params };
  await render(
    <View testID="page">
      <Page />
    </View>,
  );
  await settle();
}
const world = () => currentWorld()!;
const eventsCalled = (title: string) => world().communities.events.filter((e) => e.title === title);

const WITH_CARD = '13.5 Post an event, at a café with a card';
const WITHOUT = '13.14 Post an event, at a café without a card';
const HOUR = 3_600_000;

describe('the button changes with the café, and nothing else', () => {
  it('sends it to a café with a punch card, which has 48 hours', async () => {
    await show(WITH_CARD);
    expect(screen.getByText('Post an event')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send to Juniper' })).toBeOnTheScreen();
    expect(screen.getByTestId('post-line')).toHaveTextContent('Juniper answers within 48 hours.');
    expect(screen.getByTestId('post-note')).toBeOnTheScreen();
    await tap('post-send');
    expect(eventsCalled('November read, first half')).toMatchObject([
      { status: 'requested', cafeId: 'juniper' },
    ]);
    const sent = within(screen.getByTestId('event-sent'));
    expect(sent.getByText('Sent to Juniper')).toBeOnTheScreen();
    expect(sent.getByTestId('posted-when')).toHaveTextContent(
      /^Juniper has until \w{3} \d{1,2} \w{3}, \d.* [ap]m to answer\.$/,
    );
    await tap('posted-events');
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/organiser/[communityId]',
      params: { communityId: 'margin-notes' },
    });
  });

  it('posts it at once at a café without one: no note, and nobody is asked', async () => {
    await show(WITHOUT);
    expect(screen.getByRole('button', { name: 'Post event' })).toBeOnTheScreen();
    expect(screen.getByTestId('post-line')).toHaveTextContent(
      'People can join as soon as you post it.',
    );
    expect(screen.queryByTestId('post-note')).toBeNull();
    await type('post-title', 'A page in the shade');
    // It does not look like less: no word about a card, or about hours nobody confirmed.
    expect(screen.queryByText(/card|confirmed|partner/i)).toBeNull();
    await tap('post-send');
    const [made] = eventsCalled('A page in the shade');
    expect(made).toMatchObject({ status: 'confirmed', cafeId: 'fernhouse', capacity: 12 });
    const on = within(screen.getByTestId('event-posted'));
    expect(on.getByText("It's on")).toBeOnTheScreen();
    expect(on.getByTestId('posted-when')).toHaveTextContent(/, at Fernhouse$/);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await tap('posted-share');
    expect(share.mock.calls[0]![0]).toMatchObject({
      message: expect.stringMatching(/^A page in the shade, Margin Notes\. /),
    });
    expect(JSON.stringify(share.mock.calls)).not.toMatch(/Fernhouse/);
    await tap('posted-page');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/communities/event/[id]',
      params: { communityId: 'margin-notes', id: made!.id },
    });
  });

  it('stands in Your events as posted, not as accepted', async () => {
    await show('13.16 It is on', EventsScreen);
    expect(screen.getByText(/^Posted · 3 of 12 going$/)).toBeOnTheScreen();
  });

  it('a new time there is saved at once', async () => {
    await show('13.8 Change an event, at a café without a card', ChangeScreen);
    expect(screen.getByRole('button', { name: 'Save' })).toBeOnTheScreen();
    const start = Number(mockParams.startsAt);
    await tap('change-save');
    const event = world().communities.events.find((e) => e.id === mockParams.eventId)!;
    expect(Date.parse(event.startsAt)).toBe(start);
    expect(event).toMatchObject({ change: null, status: 'confirmed' });
  });
});

describe('any café', () => {
  const many = (n: number): MapCafe[] =>
    Array.from({ length: n }, (_, i) => ({
      ...CITY_CAFES[0]!,
      id: `c${i}`,
      name: `Example ${i}`,
      walkMinutes: n - i,
    }));

  it('has the ones they met at on top, then the nearest', () => {
    const cafes = many(6);
    const order = cafeOrder(cafes, ['c1', 'c0']);
    expect(order.map((c) => c.id)).toEqual(['c1', 'c0', 'c5', 'c4', 'c3', 'c2']);
    expect(pickerItems(order, 2, '').filter((item) => item.kind === 'title')).toHaveLength(2);
  });

  it('draws only what shows, also with some hundred cafés', async () => {
    await render(
      <CafePicker cafes={many(400)} theirs={0} value={null} onBack={() => {}} onPick={() => {}} />,
    );
    expect(screen.getAllByTestId(/^cafe-c\d+$/).length).toBeLessThan(40);
  });

  it('is found by its name, and one with a card looks the same as one without', async () => {
    await show(WITH_CARD);
    await tap('post-cafe');
    expect(screen.getByTestId('cafe-juniper')).toBeOnTheScreen();
    await type('search-field', 'fern');
    await settle();
    expect(screen.queryByTestId('cafe-juniper')).toBeNull();
    expect(within(screen.getByTestId('cafe-picker')).queryByText(/card|partner/i)).toBeNull();
    await tap('cafe-fernhouse');
    expect(screen.queryByTestId('cafe-picker')).toBeNull();
    // What was written is still there, and only the button and the note changed.
    expect(screen.getByTestId('post-title').props.value).toBe('November read, first half');
    expect(screen.getByRole('button', { name: 'Post event' })).toBeOnTheScreen();
    expect(screen.queryByTestId('post-note')).toBeNull();
  });

  it('that is missing can be told to us, without leaving the form', async () => {
    await show(WITH_CARD);
    await tap('post-cafe');
    await type('search-field', 'Nowhere to be found');
    await settle();
    expect(screen.queryByTestId(/^cafe-(?!picker)/)).toBeNull();
    expect(screen.getByTestId('search-empty')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('search-cancel'));
    await settle();
    expect(screen.getByTestId('post-title').props.value).toBe('November read, first half');
  });

  it('confirmed hours stop a time, hours nobody confirmed never do', async () => {
    await openBoard('13.6 Your events');
    const cafe = (id: string) => CITY_CAFES.find((c) => c.id === id)!;
    const now = worldNow(world());
    const day = midnight(now) + 48 * HOUR;
    const early = { start: day + 9 * HOUR, end: day + 11 * HOUR };
    const at = (id: string) => fitTimes(day, early.start, early.end, cafe(id), now);
    expect(at('fernhouse')).toEqual(early);
    expect(at('nightjar').start).toBe(day + 16 * HOUR);
    expect(movedText(cafe('nightjar') as MapCafe, early, at('nightjar'))).toMatch(
      /^Nightjar is closed at 9.am, so the time changed\.$/,
    );
  });
});

describe('who can come', () => {
  it('has both rules at once, women only for a woman our team checked', async () => {
    await show(WITH_CARD);
    expect(screen.getByTestId('post-who-value')).toHaveTextContent('Open to all');
    await tap('post-who');
    await tap('who-approve');
    await tap('who-women');
    await tap('who-done');
    expect(screen.getByTestId('post-who-value')).toHaveTextContent('Women only, you approve');
    await tap('post-send');
    expect(eventsCalled('November read, first half')).toMatchObject([
      { audience: 'women', approval: true },
    ]);
  });

  it('has no switch for women for anybody else', async () => {
    await openBoard('13.15 Who can come');
    await setMyVerification({ state: 'approved', verified: true, saysWoman: false });
    await render(<PostScreen />);
    await settle();
    await tap('post-who');
    expect(screen.getByTestId('who-approve')).toBeOnTheScreen();
    expect(screen.queryByTestId('who-women')).toBeNull();
  });

  it('says it in a few words', () => {
    expect(whoWords('open', false)).toBe('Open to all');
    expect(whoWords('open', true)).toBe('You approve each person');
    expect(whoWords('women', false)).toBe('Women only');
  });
});

describe('when something goes wrong', () => {
  it('no internet: it says so, keeps everything, and never posts twice', async () => {
    await show(WITH_CARD);
    await type('post-title', 'Quiet hour');
    await act(async () => setConnection('offline'));
    await tap('post-send');
    expect(screen.getByTestId('post-error')).toHaveTextContent(/^No internet\. Nothing was sent\./);
    expect(screen.getByTestId('post-title').props.value).toBe('Quiet hour');
    expect(eventsCalled('Quiet hour')).toHaveLength(0);
    await act(async () => setConnection('online'));
    await settle();
    // It arrives, and the answer gets lost.
    const data = communitiesData();
    const really = data.post;
    const post = jest.spyOn(data, 'post').mockImplementationOnce(async (input) => {
      await really(input);
      throw new Error('lost');
    });
    await tap('post-send');
    expect(screen.getByTestId('post-error')).toHaveTextContent(
      'That did not go through. What you wrote is kept. Try again.',
    );
    // Two quick taps are one, and they give the event that is there.
    const send = screen.getByTestId('post-send');
    await act(async () => {
      send.props.onClick();
      send.props.onClick();
    });
    await settle();
    expect(eventsCalled('Quiet hour')).toHaveLength(1);
    expect(new Set(post.mock.calls.map(([input]) => input.id)).size).toBe(1);
    expect(screen.getByTestId('event-sent')).toBeOnTheScreen();
  });

  it('each opened form has an id of its own', async () => {
    await show(WITH_CARD);
    const post = jest
      .spyOn(communitiesData(), 'post')
      .mockResolvedValue({ ok: false, reason: 'day' });
    await tap('post-send');
    expect(screen.getByTestId('post-error')).toBeOnTheScreen();
    await screen.unmount();
    await render(<PostScreen />);
    await settle();
    await tap('post-send');
    const [first, second] = post.mock.calls.map(([input]) => input.id);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).not.toBe(first);
  });

  it('a host who was removed meanwhile is told, and has no form any more', async () => {
    await show(WITH_CARD);
    await act(async () =>
      updateWorld(({ communities }) => ({
        communities: {
          ...communities,
          roles: communities.roles.filter((r) => r.userId !== 'p:zara'),
        },
      })),
    );
    await settle();
    expect(screen.queryByTestId('post-send')).toBeNull();
    expect(screen.getByText(/^Only the organisers of this community/)).toBeOnTheScreen();
  });

  it('not verified: that comes first, and the form stays as it was', async () => {
    await openBoard(WITH_CARD);
    await setMyVerification({ state: 'not_started', verified: false });
    await render(<PostScreen />);
    await settle();
    const post = jest.spyOn(communitiesData(), 'post');
    await type('post-title', 'Quiet hour');
    await tap('post-cafe');
    await tap('cafe-juniper');
    await tap('post-send');
    expect(mockRouter.push).toHaveBeenCalledWith('/verify');
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByTestId('post-title').props.value).toBe('Quiet hour');
  });

  it('asks before what was typed is lost, also with the phone’s own Back', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await show(WITH_CARD);
    await tap('top-back');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await type('post-title', 'Quiet hour');
    await tap('top-back');
    expect(screen.getByText('Leave without posting?')).toBeOnTheScreen();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await tap('leave-keep');
    const [, pressed] = listen.mock.calls.filter(([name]) => name === 'hardwareBackPress').at(-1)!;
    await act(async () => expect((pressed as () => boolean)()).toBe(true));
    expect(screen.getByText('Leave without posting?')).toBeOnTheScreen();
  });
});

describe('another café after a no', () => {
  it('opens with everything filled in but the café', async () => {
    await show('13.18 Manage one event, declined', PostScreen, { from: 'late-reading' });
    expect(screen.getByTestId('post-title').props.value).toBe('Late reading night');
    expect(screen.getByText('Pick a café')).toBeOnTheScreen();
    expect(screen.queryByTestId('post-line')).toBeNull();
    expect(screen.getByTestId('post-send').props.accessibilityState.disabled).toBe(true);
    await tap('post-cafe');
    await tap('cafe-fernhouse');
    await tap('post-send');
    expect(screen.getByTestId('event-posted')).toBeOnTheScreen();
    await screen.unmount();
    // Once another café has it, the old one asks for nothing any more.
    mockParams = { communityId: 'margin-notes' };
    await render(<EventsScreen />);
    await settle();
    expect(screen.getByTestId('organiser-event-late-reading')).toBeOnTheScreen();
    expect(screen.queryByTestId('organiser-again-late-reading')).toBeNull();
  });
});

describe('where an event stands, in words', () => {
  const now = Date.parse('2026-10-27T12:00:00Z');
  const event = (more: Partial<OrganiserEvent>): OrganiserEvent => ({
    ...({
      state: 'confirmed',
      startsAt: '2026-10-31T14:00:00Z',
      endsAt: '2026-10-31T16:00:00Z',
      asked: true,
      answerBy: null,
      going: 4,
      capacity: 12,
      waitlist: 0,
      pending: 0,
      approval: false,
      change: null,
      cafe: { id: 'juniper', name: 'Juniper' },
    } as unknown as OrganiserEvent),
    ...more,
  });

  it.each([
    [{}, 'Accepted · 4 of 12 going', 'text'],
    [{ asked: false }, 'Posted · 4 of 12 going', 'text'],
    [{ state: 'declined' as const }, 'Declined by Juniper', 'danger'],
    [{ state: 'lapsed' as const }, 'No answer from Juniper', 'danger'],
    [
      { state: 'requested' as const, answerBy: '2026-10-27T11:00:00Z' },
      'No answer from Juniper',
      'danger',
    ],
  ])('%j', (more, text, tone) => {
    expect(eventStatus(event(more), now)).toMatchObject({ text, tone });
  });
});

describe('at 360 px, also with the largest text', () => {
  const BOARDS: [string, Screen][] = [
    [WITH_CARD, PostScreen],
    ['13.5 Post an event, the cafés', PostScreen],
    [WITHOUT, PostScreen],
    ['13.15 Who can come', PostScreen],
    ['13.16 It is on', PostScreen],
    ['13.17 Sent to the café', PostScreen],
    ['13.6 Your events', EventsScreen],
    ['13.7 Manage one event, while it is on', ManageScreen],
    ['13.18 Manage one event', ManageScreen],
    ['13.18 Manage one event, sent to the café', ManageScreen],
    ['13.18 Manage one event, declined', ManageScreen],
    ['13.8 Change an event', ChangeScreen],
    ['13.8 Change an event, at a café without a card', ChangeScreen],
    ['13.9 Cancel an event', ManageScreen],
  ];
  it.each(BOARDS.flatMap(([label, page]) => [1, 2].map((scale) => [label, scale, page] as const)))(
    '%s fits with the text at %s',
    async (label, scale, Page) => {
      Object.assign(mockPhone, { width: 360, height: 780, fontScale: scale });
      await show(label, Page);
      const page = find(screen.toJSON() as unknown as Json, 'page')!;
      const words = layOut(page, mockPhone).filter(
        (box) => box.node.type === 'Text' || box.node.type === 'TextInput',
      );
      expect(words.length).toBeGreaterThan(3);
      for (const box of words) {
        expect(box.x).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(360.5);
      }
    },
  );

  it.each([1, 1.3, 2])('has no words over other words in your events, at %s', async (scale) => {
    Object.assign(mockPhone, { width: 360, height: 780, fontScale: scale });
    await show('13.6 Your events', EventsScreen);
    const page = find(screen.toJSON() as unknown as Json, 'page')!;
    const boxes = layOut(page, mockPhone);
    const link = boxes.find(({ node }) => node.props.testID === 'organiser-people-womens-reading')!;
    const words = boxes.filter(({ node }) => node.type === 'Text');
    const own = words.find((box) => box.parent === boxes.indexOf(link))!;
    const over = words.filter((box) => box.x >= own.x - 1 && box.y < own.y);
    expect(over.length).toBeGreaterThan(2);
    expect(Math.max(...over.map((box) => box.y + box.height))).toBeLessThanOrEqual(own.y + 0.5);
  });

  it.each([1, 2])('keeps the number of places in one line, at %s', async (scale) => {
    Object.assign(mockPhone, { width: 360, height: 780, fontScale: scale });
    await show(WITH_CARD, PostScreen);
    const page = find(screen.toJSON() as unknown as Json, 'page')!;
    const number = layOut(page, mockPhone).find(
      ({ node }) => node.props.testID === 'places-value',
    )!;
    expect(number.width).toBeGreaterThanOrEqual(30 * scale);
    expect(number.height).toBeLessThanOrEqual(28 * scale + 1);
  });
});
