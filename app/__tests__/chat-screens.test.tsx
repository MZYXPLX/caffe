// The chat screens through the real router on the simulated world: the list, a chat, the rules before a
// first message, what waits and what was refused, the closed states, a report and the way in.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import ChatScreen from '../src/app/chats/[id]';
import ChatsScreen from '../src/app/chats';
import ReportMessageScreen from '../src/app/chats/report/[message]';
import FriendsScreen from '../src/app/friends';
import { ChatLine } from '../src/components/chats/ChatLine';
import { noticeHref } from '../src/components/account/notices';
import { chatEngine } from '../src/data';
import { OMAR_PAGE } from '../src/data/invented';
import { CHATS_SECTIONS } from '../src/data/sim/boards/chats';
import { OMAR_CHAT } from '../src/data/sim/seed/chats';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  firstVersionOn: () => false,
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
const app = {
  _layout: () => (
    <>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
      <ChatLine />
    </>
  ),
  index: Stub,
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
    await show('7.3 Messages, the list');
    expect(screen.getByText('I can keep a table by the window.')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Omar\. 2 not read/)).toBeOnTheScreen();
    await tap(`chat-row-${OMAR_CHAT}`);
    expect(screen.getByTestId('chat')).toBeOnTheScreen();
    // Seen now.
    expect(omar().members.find((m) => m.id === 'ayesha')!.read).toBe(6);
  });

  it('says so when there are none', async () => {
    await show('7.3 Messages, none yet');
    expect(screen.getByTestId('chats-none')).toBeOnTheScreen();
  });

  it('switches the read marks off, for both sides', async () => {
    await show('7.3 Messages, the list');
    await tap('chats-show-read');
    expect(currentWorld()!.chats.readOff).toEqual(['ayesha']);
  });
});

describe('a chat', () => {
  it('opens from a friend and gets an answer', async () => {
    await openBoard('21.14 Chat with a friend');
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
    await show('21.14 Chat, the rules before a first message');
    await write('Hello Omar');
    expect(screen.getByTestId('meeting-terms')).toBeOnTheScreen();
    expect(omar().messages.at(-1)!.text).not.toBe('Hello Omar');
    await tap('meeting-terms-adult');
    await tap('meeting-terms-accept');
    expect(omar().messages.some((m) => m.text === 'Hello Omar')).toBe(true);
  });

  it('answers a message and reacts to one', async () => {
    await show('21.14 Chat with a friend');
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
    await show('21.14 Chat with a friend');
    await fireEvent(screen.getByTestId(`message-${OMAR_CHAT}-2`), 'longPress');
    await settle();
    await tap('menu-delete');
    await tap('delete-everyone');
    expect(omar().messages[1]!.state).toBe('deleted');
    expect(screen.getByText('Message deleted')).toBeOnTheScreen();
  });

  it('keeps what was written without internet, and says so', async () => {
    await show('21.25 Chat, no internet and a message waiting');
    expect(screen.getByTestId('chat-offline')).toBeOnTheScreen();
    expect(screen.getByText('See you there at five.')).toBeOnTheScreen();
    // The bubble says it out loud, and the words under it are for the eye.
    expect(screen.getByLabelText(/Waiting to be sent$/)).toBeOnTheScreen();
    const under = screen.getByText('Waiting to be sent', { includeHiddenElements: true });
    expect(under).toBeTruthy();
  });

  it('puts refused words back to change them', async () => {
    await show('21.26 Chat, a message that was not sent');
    await fireEvent.press(screen.getByText('This one has a badword in it.'));
    await settle();
    expect(screen.getByTestId('composer-text').props.value).toBe('This one has a badword in it.');
    expect(chatEngine.state().waiting).toHaveLength(0);
  });
});

describe('where nobody can write', () => {
  it.each([
    ['21.15 Chat closed, no longer friends', /are not friends now/],
    ['21.15 Chat closed, the hangout is over', /The hangout is over, or was cancelled/],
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
    await show('21.14 Chat with a friend');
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
