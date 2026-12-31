// The rows of the notifications (7.8): who or where each is about, one row for each chat, and the question
// for notifications (18.3), which comes at once or not at all.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import Notifications from '../src/app/notifications';
import { ChatLine } from '../src/components/chats/ChatLine';
import { chatsData, dataSource, type Notice } from '../src/data';
import { ASK_WITHIN_MS, useAskNotifications } from '../src/lib/askNotifications';
import { AuthProvider } from '../src/lib/auth';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

function Asks() {
  const ask = useAskNotifications();
  return <Text onPress={ask}>Done</Text>;
}
const app = {
  _layout: () => (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
      <ChatLine />
    </AuthProvider>
  ),
  explore: Asks,
  notifications: Notifications,
  'ask-notifications': () => <Text>The question</Text>,
  'chats/[id]': () => <Text>Chat screen</Text>,
};
const settle = () => act(async () => {});
async function open(board: string) {
  await openBoard(board);
  const view = await renderRouter(app, { initialUrl: '/notifications' });
  await settle();
  await settle();
  return view;
}
const row = (name: RegExp) => screen.getByRole('button', { name });

afterEach(() => jest.restoreAllMocks());

describe('a row of the notifications (7.8)', () => {
  it('shows a person, a building or a mark, under Today, Yesterday and This week', async () => {
    await open('7.8 Notifications, people, cafés and a community');
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual([
      'Notifications',
      'Today',
      'Yesterday',
      'This week',
    ]);
    // Hidden from a screen reader: the words beside it say who it is.
    const seen = { includeHiddenElements: true };
    expect(within(row(/Hira would like to join/)).getByText('H', seen)).toBeOnTheScreen();
    expect(within(row(/Margin Notes has a new event/)).getByText('MN', seen)).toBeOnTheScreen();
    // No icon is left on any of them: a café has its building.
    expect(screen.queryAllByTestId('notification-icon', seen)).toHaveLength(0);
  });

  it('keeps the icon of its kind where the phone cannot tell who it is about', async () => {
    await openBoard('7.8 Notifications');
    const notice = (id: string, more: Partial<Notice>): Notice => ({
      id,
      kind: 'event',
      title: 'October read has moved',
      body: '',
      at: dataSource().now().toISOString(),
      read: true,
      target: { screen: 'event', eventId: 'gone' },
      ...more,
    });
    jest
      .spyOn(dataSource().account, 'notices')
      .mockResolvedValue([
        notice('1', {}),
        notice('2', { kind: 'punches', target: { screen: 'card', cafeId: 'gone' } }),
        notice('3', { kind: 'walk_in', title: 'Someone is walking in' }),
        notice('4', { kind: 'team', target: null }),
      ]);
    await renderRouter(app, { initialUrl: '/notifications' });
    await settle();
    await settle();
    for (const id of ['1', '2', '3', '4']) {
      const icon = within(screen.getByTestId(`notice-${id}`));
      expect(
        icon.getByTestId('notification-icon', { includeHiddenElements: true }),
      ).toBeOnTheScreen();
    }
  });

  it('says it when there is nothing', async () => {
    await open('7.8 Notifications, nothing yet');
    expect(screen.getByText('Nothing new')).toBeOnTheScreen();
    expect(screen.getByText('Punches, rewards and events show up here.')).toBeOnTheScreen();
    expect(screen.queryByTestId('mark-all-read')).toBeNull();
  });
});

describe('a chat in the notifications', () => {
  it('has one row however many messages, which opens it', async () => {
    const view = await open('7.8 Notifications');
    const rows = screen.getAllByTestId(/^notice-chat-/);
    const { chats } = (await chatsData().list())!;
    expect(rows).toHaveLength(chats.filter((c) => c.unread > 0 && !c.muted).length);
    expect(rows[0]).toHaveAccessibleName(/^Unread, .+, \d+ new messages?, /);
    await fireEvent.press(rows[0]!);
    await settle();
    expect(view.getPathname()).toMatch(/^\/chats\//);
  });

  it('loses its dot with all the others, and the other side is told nothing', async () => {
    await open('7.8 Notifications');
    const told = jest.spyOn(chatsData(), 'markRead');
    await fireEvent.press(screen.getByTestId('mark-all-read'));
    await settle();
    expect(screen.queryAllByLabelText(/^Unread, /)).toHaveLength(0);
    expect(screen.getAllByTestId(/^notice-chat-/).length).toBeGreaterThan(0);
    expect(told).not.toHaveBeenCalled();
  });
});

describe('when the question for notifications comes (18.3)', () => {
  it.each([
    ['at once', 0, '/ask-notifications'],
    ['not over what was opened since', ASK_WITHIN_MS + 1, '/explore'],
  ])('%s', async (_, late, path) => {
    await openBoard('7.8 Notifications');
    let answer = (_: boolean) => {};
    jest
      .spyOn(dataSource().account, 'askDue')
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const view = await renderRouter(app, { initialUrl: '/explore' });
    await settle();
    await fireEvent.press(screen.getByText('Done'));
    const from = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(from + late);
    await act(async () => answer(true));
    expect(view.getPathname()).toBe(path);
  });
});
