// The chat screens through the real router on the simulated world: the list, a chat, the rules before a
// first message, what waits and what was refused, the closed states, a report and the way in.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router, Stack, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AppState, Text } from 'react-native';

import ChatScreen from '../src/app/chats/[id]';
import ChatsScreen from '../src/app/chats';
import ReportMessageScreen from '../src/app/chats/report/[message]';
import FriendsScreen from '../src/app/friends';
import { ChatLine } from '../src/components/chats/ChatLine';
import { noticeHref } from '../src/components/account/notices';
import type { FriendAtCafe } from '../src/components/friends/useFriendsAtCafes';
import { chatEngine, dataSource } from '../src/data';
import { OMAR_PAGE } from '../src/data/invented';
import { CHATS_SECTIONS } from '../src/data/sim/boards/chats';
import { setConnection } from '../src/data/sim/connection';
import { GROUP_CHAT, OMAR_CHAT } from '../src/data/sim/seed/chats';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { takeAskedCafe, useAskedCafe } from '../src/lib/openCafeOnMap';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockOut: Record<string, FriendAtCafe> = {};
jest.mock('../src/components/friends/useFriendsAtCafes', () => ({
  useFriendsAtCafes: () => mockOut,
}));
jest.mock('../src/lib/counterMode', () => ({ useCounterMode: () => 'off' }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn', userId: 'ayesha', phone: '923000000000' }),
  useAuthIfAny: () => null,
}));

jest.setTimeout(30_000);

function Stub() {
  return <Text>{`At ${usePathname()}`}</Text>;
}
function MapStub() {
  return <Text>{`The map, asked for ${useAskedCafe()?.id}`}</Text>;
}
const app = {
  _layout: () => (
    <>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
      <ChatLine />
    </>
  ),
  index: Stub,
  explore: MapStub,
  'friends/index': FriendsScreen,
  'chats/index': ChatsScreen,
  'chats/[id]': ChatScreen,
  'chats/report/[message]': ReportMessageScreen,
  'person/[id]/index': Stub,
};

const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function show(label: string) {
  const { pathname, params = {} } = await openBoard(label);
  const rest = { ...params };
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => {
    delete rest[key];
    return encodeURIComponent(params[key]!);
  });
  await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(rest)}` });
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
async function write(text: string) {
  await fireEvent.changeText(screen.getByTestId('composer-text'), text);
  await tap('composer-send');
}
const omar = () => currentWorld()!.chats.chats.find((c) => c.id === OMAR_CHAT)!;

afterEach(() => act(async () => chatEngine.forget()));

describe('the list', () => {
  it('has the last message, what is not read, and opens a chat', async () => {
    await show('7.46 Messages');
    expect(screen.getByText('I can keep a table by the window.')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Omar\. 2 new\. I can keep a table by the window\./),
    ).toBeOnTheScreen();
    await tap(`chat-row-${OMAR_CHAT}`);
    expect(screen.getByTestId('chat')).toBeOnTheScreen();
    // Seen now.
    expect(omar().members.find((m) => m.id === 'ayesha')!.read).toBe(6);
  });

  it('says so when there are none', async () => {
    await show('7.46 Messages, none yet');
    expect(screen.getByTestId('chats-none')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'See your friends' }));
    await settle();
    expect(screen.getByTestId('friends-messages')).toBeOnTheScreen();
  });

  it('has the group of a hangout with who wrote last', async () => {
    await show('7.46 Messages');
    expect(screen.getByTestId(`chat-row-${GROUP_CHAT}`)).toHaveTextContent(/Bilal: /);
  });

  it('asks for the hangouts of all its groups once a minute, together', async () => {
    Object.assign(AppState, { currentState: 'active' });
    const { pathname } = await openBoard('7.46 Messages');
    updateWorld(({ chats }) => {
      const group = chats.chats.find((c) => c.id === GROUP_CHAT)!;
      const more = ['group-2', 'group-3'].map((id) => ({ ...group, id }));
      return { chats: { ...chats, chats: [...chats.chats, ...more] } };
    });
    await renderRouter(app, { initialUrl: pathname });
    await settle();
    expect(screen.getAllByText(/^Bilal: /)).toHaveLength(3);
    const spy = jest.spyOn(dataSource().hangouts, 'page');
    await settle(60_000);
    expect(spy).toHaveBeenCalledTimes(3);
    spy.mockRestore();
  });

  it('drops the group of a hangout when it closes', async () => {
    await openBoard('21.15 Chat closed, the hangout is over');
    await renderRouter(app, { initialUrl: '/chats' });
    await settle();
    expect(screen.getByTestId(`chat-row-${OMAR_CHAT}`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`chat-row-${GROUP_CHAT}`)).toBeNull();
  });

  it('does not count what is new in a group that closed', async () => {
    await openBoard('21.15 Chat closed, the hangout is over');
    updateWorld((world) => ({
      chats: {
        ...world.chats,
        chats: world.chats.chats.map((c) => ({
          ...c,
          members: c.members.map((m) =>
            m.id !== 'ayesha' ? m : { ...m, read: c.id === GROUP_CHAT ? 0 : c.seq },
          ),
        })),
      },
    }));
    await renderRouter(app, { initialUrl: '/friends' });
    await settle();
    expect(chatEngine.state().list!.unread).toBeGreaterThan(0);
    expect(screen.getByLabelText('Messages')).toBeOnTheScreen();
    expect(screen.queryByTestId('friends-messages-new')).toBeNull();
  });

  it('switches the read marks off, for both sides', async () => {
    await show('7.46 Messages');
    await tap('chats-show-read');
    expect(currentWorld()!.chats.readOff).toEqual(['ayesha']);
  });
});

describe('a chat', () => {
  it('opens from a friend without internet once the phone has it, and only then', async () => {
    await openBoard('7.47 Chat with a friend');
    await renderRouter(app, { initialUrl: '/friends' });
    await settle();
    await act(async () => setConnection('offline'));
    await tap(`friend-message-${OMAR_PAGE}`);
    // By the button that stands at the foot, and not under a list that may be long.
    expect(
      within(screen.getByTestId('friends-foot')).getByTestId('friends-error'),
    ).toBeOnTheScreen();
    await act(async () => setConnection('online'));
    await tap(`friend-message-${OMAR_PAGE}`);
    await act(async () => setConnection('offline'));
    await write('Save me a chair');
    await act(async () => router.back());
    await settle();
    await tap(`friend-message-${OMAR_PAGE}`);
    expect(screen.getByText('Save me a chair')).toBeOnTheScreen();
    expect(screen.getByTestId('chat-offline')).toBeOnTheScreen();
    await act(async () => setConnection('online'));
  });

  it('opens from a friend and gets an answer', async () => {
    await openBoard('7.47 Chat with a friend');
    await renderRouter(app, { initialUrl: '/friends' });
    await settle();
    await tap(`friend-message-${OMAR_PAGE}`);
    expect(screen.getByText('Sunday works. Around five?')).toBeOnTheScreen();
    expect(screen.getByText('New messages')).toBeOnTheScreen();
    await write('Five is good');
    expect(screen.getByText('Five is good')).toBeOnTheScreen();
    expect(screen.getByTestId('composer-text').props.value).toBe('');
    await settle(2000);
    expect(screen.getByText('Omar is typing')).toBeOnTheScreen();
    const before = omar().messages.length;
    await settle(3000);
    expect(omar().messages).toHaveLength(before + 1);
  });

  it('asks for the rules before the first message, then sends it', async () => {
    await show('7.47 Chat, the rules before a first message');
    await write('Hello Omar');
    expect(screen.getByTestId('meeting-terms')).toBeOnTheScreen();
    expect(omar().messages.at(-1)!.text).not.toBe('Hello Omar');
    await tap('meeting-terms-accept');
    expect(omar().messages.some((m) => m.text === 'Hello Omar')).toBe(true);
  });

  it('says the café a friend is at under their name, and nothing about one who is nowhere', async () => {
    await show('7.47 Chat with a friend');
    expect(screen.queryByTestId('chat-under')).toBeNull();
    mockOut[OMAR_PAGE] = { cafeId: 'grove-coffee', cafeName: 'Grove Coffee', until: '' };
    await show('7.47 Chat with a friend');
    expect(screen.getByTestId('chat-under')).toHaveTextContent('At Grove Coffee');
    // Their name still opens their page; the café opens on the map.
    expect(screen.getByTestId('chat-title').props.accessibilityLabel).toBe('Omar');
    await fireEvent.press(screen.getByRole('button', { name: 'At Grove Coffee. Opens the café' }));
    await settle();
    expect(screen.getByText('The map, asked for grove-coffee')).toBeOnTheScreen();
    await act(async () => takeAskedCafe());
    delete mockOut[OMAR_PAGE];
  });

  it('answers a message and reacts to one', async () => {
    await show('7.47 Chat with a friend');
    const last = `message-${OMAR_CHAT}-6`;
    await fireEvent(screen.getByTestId(last), 'longPress');
    await settle();
    await tap('react-heart');
    expect(omar().messages.at(-1)!.reactions).toEqual({ ayesha: 'heart' });
    await fireEvent(screen.getByTestId(last), 'longPress');
    await settle();
    await tap('menu-reply');
    expect(screen.getByText('Answering Omar')).toBeOnTheScreen();
    await write('Lovely');
    expect(omar().messages.at(-1)).toMatchObject({ text: 'Lovely', replyTo: `${OMAR_CHAT}-6` });
  });

  it('deletes one of my own for everyone', async () => {
    await show('7.47 Chat with a friend');
    await fireEvent(screen.getByTestId(`message-${OMAR_CHAT}-2`), 'longPress');
    await settle();
    await tap('menu-delete');
    await tap('delete-everyone');
    expect(omar().messages[1]!.state).toBe('deleted');
    expect(screen.getByText('Message deleted')).toBeOnTheScreen();
  });

  it('keeps what was written without internet, and says so', async () => {
    await show('7.47 Chat, no internet and a message waiting');
    expect(screen.getByTestId('chat-offline')).toBeOnTheScreen();
    expect(screen.getByText('See you there at five.')).toBeOnTheScreen();
    // The bubble says it out loud, and the words under it are for the eye.
    const bubble = screen.getByLabelText(/Not sent\. Tap to try again$/);
    expect(
      screen.getByText('Not sent. Tap to try again', { includeHiddenElements: true }),
    ).toBeTruthy();
    // Still no internet: it stays. With it, the tap sends it.
    await fireEvent.press(bubble);
    await settle();
    expect(chatEngine.state().waiting).toHaveLength(1);
    await act(async () => setConnection('online'));
    await settle(3000);
    expect(chatEngine.state().waiting).toHaveLength(0);
    expect(omar().messages.at(-1)!.text).toBe('See you there at five.');
  });

  it('puts refused words back to change them', async () => {
    await show('7.47 Chat, a message that was not sent');
    await fireEvent.press(screen.getByText('This one has a badword in it.'));
    await settle();
    expect(screen.getByTestId('composer-text').props.value).toBe('This one has a badword in it.');
    expect(chatEngine.state().waiting).toHaveLength(0);
  });
});

describe('where nobody can write', () => {
  it.each([
    ['21.15 Chat closed, no longer friends', /are not friends now/],
    [
      '21.15 Chat closed, the hangout is over',
      /It closed on \w{3} \d+ \w{3} at .+, a day after the hangout started/,
    ],
    ['21.15 Chat closed, the account was deleted', /Nobody can write here any more/],
    ['21.15 Chat, stopped by the team', /broke the rules/],
  ])('%s', async (label, words) => {
    await show(label);
    expect(screen.getByText(words)).toBeOnTheScreen();
    expect(screen.queryByTestId('composer-text')).toBeNull();
  });

  it('closes while it is open', async () => {
    await show('21.15 Chat of a hangout, closing in a minute');
    expect(screen.getByTestId('composer-text')).toBeOnTheScreen();
    await settle(62_000);
    expect(screen.queryByTestId('composer-text')).toBeNull();
  });

  it('stays right when the other one deletes their account while it is open', async () => {
    await show('7.47 Chat with a friend');
    await fireEvent(screen.getByTestId(`message-${OMAR_CHAT}-6`), 'longPress');
    await settle();
    expect(screen.getByTestId('menu-reply')).toBeOnTheScreen();
    await act(async () => {
      updateWorld(({ pages }) => ({ pages: { ...pages, left: [OMAR_PAGE] } }));
    });
    await settle();
    expect(screen.queryByTestId('menu-reply')).toBeNull();
    expect(screen.queryByText('I can keep a table by the window.')).toBeNull();
    expect(screen.getByText('Yes, on Tuesday. Very fruity, I liked it.')).toBeOnTheScreen();
    expect(screen.getByText('This account was deleted')).toBeOnTheScreen();
  });

  it('is not there after a block', async () => {
    await show('21.15 Chat out of sight after a block');
    expect(screen.getByTestId('chat-gone')).toBeOnTheScreen();
  });
});

describe('a report', () => {
  it('says what the team will see, and offers a block after it', async () => {
    await show('7.20 Report a message');
    expect(screen.getByText(/this message and up to 5 before and after it/)).toBeOnTheScreen();
    await tap('report-send');
    expect(currentWorld()!.chats.reports).toHaveLength(1);
    expect(screen.getByTestId('report-block')).toBeOnTheScreen();
  });
});

it('opens the chat a push is about', () => {
  expect(noticeHref({ screen: 'chat', chatId: 'abc' })).toBe('/chats/abc');
});

it.each(CHATS_SECTIONS.flatMap((s) => s.boards.map((b) => b.label)))(
  'draws %s, and never calls the chat encrypted',
  async (label) => {
    await show(label);
    expect(screen.queryByText(/encrypt/i)).toBeNull();
    expect(screen.queryByText(/^At \//)).toBeNull();
  },
);
