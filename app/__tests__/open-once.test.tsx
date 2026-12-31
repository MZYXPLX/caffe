// A row or a button tapped twice quickly opens its page once, so one Back is enough. The guard is in
// every stack (lib/openOnce) and around every page (TrackScreen); here it runs in a real navigator.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import {
  Redirect,
  router,
  Stack,
  useLocalSearchParams,
  useNavigationContainerRef,
  type Href,
} from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { join } from 'path';
import { Pressable, Text } from 'react-native';

import CommunitiesLayout from '../src/app/(tabs)/communities/_layout';
import OrganiserLayout from '../src/app/organiser/_layout';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { LEFT_MS } from '../src/components/states';
import { openOnce } from '../src/lib/openOnce';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

type Node = { name: string; params?: object; index?: number; state?: State; routes?: never };
type State = { index?: number; routes: Node[] };
let container: ReturnType<typeof useNavigationContainerRef>;

/** Every page that is open, from the bottom up. */
function open(state = container.getRootState() as unknown as State): string[] {
  return state.routes.flatMap((route) => {
    if (route.state) return open(route.state);
    const { id, tab } = (route.params ?? {}) as { id?: string; tab?: string };
    return [[route.name, id, tab].filter(Boolean).join(' ')];
  });
}

const tapped = jest.fn();
function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Pressable testID={`person-${id}`} onPress={tapped}>
      <Text>{`Person ${id}`}</Text>
    </Pressable>
  );
}

const go = (path: string) => router.push(path as Href);

const app = {
  _layout: function Root() {
    container = useNavigationContainerRef();
    return (
      <Stack
        UNSTABLE_router={openOnce}
        screenLayout={gateRootScreen}
        screenOptions={{ headerShown: false }}
      />
    );
  },
  index: () => <Text>Start</Text>,
  'person/[id]/index': Person,
  'chats/index': () => <Text>Chats</Text>,
  'sign-in/index': () => <Text>Sign in</Text>,
  'profile/index': () => <Redirect href={'/sign-in' as Href} />,
  notifications: () => <Text onPress={() => go('/person/ali')}>Ali</Text>,
  '(tabs)/_layout': () => <Stack UNSTABLE_router={openOnce} />,
  '(tabs)/communities/_layout': CommunitiesLayout,
  '(tabs)/communities/index': () => <Text>Communities</Text>,
  '(tabs)/communities/[id]/index': () => <Text>A community</Text>,
  'organiser/_layout': OrganiserLayout,
  'organiser/[communityId]/index': () => <Text>Organiser</Text>,
  'organiser/[communityId]/edit': () => <Text>Edit</Text>,
};

const start = (initialUrl = '/') => renderRouter(app, { initialUrl });
/** Everything in one go: the second is asked for before the first page has been drawn. */
const together = (...moves: (() => void)[]) => act(async () => moves.forEach((move) => move()));

describe('a second tap while the page is opening', () => {
  test('opens it once, and one Back is enough', async () => {
    await start();
    await together(
      () => go('/person/ali'),
      () => go('/person/ali'),
      () => go('/person/ali'),
    );
    expect(open()).toEqual(['index', 'person/[id]/index ali']);
    await together(() => router.back());
    expect(open()).toEqual(['index']);
  });

  test('also when the page has already come in', async () => {
    await start('/notifications');
    const row = screen.getByText('Ali');
    await fireEvent.press(row);
    expect(open()).toEqual(['notifications', 'person/[id]/index ali']);
    await act(async () => row.props.onPress?.());
    await together(() => go('/person/ali'));
    expect(open()).toEqual(['notifications', 'person/[id]/index ali']);
  });

  test('also for the bell and the notifications, which ask with navigate', async () => {
    await start();
    const bell = () => router.navigate('/notifications' as Href);
    await together(bell, bell);
    const row = () => router.navigate('/person/ali' as Href);
    await together(row, row);
    expect(open()).toEqual(['index', 'notifications', 'person/[id]/index ali']);
  });

  test('for a page of a stack inside a tab, and inside the organiser pages', async () => {
    await start('/communities');
    await together(
      () => go('/communities/runners'),
      () => go('/communities/runners'),
    );
    expect(open()).toEqual(['index', '[id]/index runners']);
    await together(
      () => go('/organiser/runners/edit'),
      () => go('/organiser/runners/edit'),
    );
    expect(open()).toEqual(['index', '[id]/index runners', '[communityId]/edit']);
  });

  test('for a page over the tabs that opens a page of a tab', async () => {
    await start('/notifications');
    await together(
      () => go('/communities/runners'),
      () => go('/communities/runners'),
    );
    expect(open()).toEqual(['notifications', '[id]/index runners']);
    await together(() => router.back());
    expect(open()).toEqual(['notifications']);
  });
});

describe('what still opens', () => {
  test('the same page again after going back, also when all is asked for at once', async () => {
    await start();
    await together(() => go('/person/ali'));
    await together(() => router.back());
    await together(() => go('/person/ali'));
    expect(open()).toEqual(['index', 'person/[id]/index ali']);
    await together(
      () => router.back(),
      () => go('/person/ali'),
    );
    expect(open()).toEqual(['index', 'person/[id]/index ali']);
  });

  test('another person from a person, and the first one again from there', async () => {
    await start();
    for (const id of ['ali', 'sana', 'ali']) await together(() => go(`/person/${id}`));
    expect(open()).toEqual([
      'index',
      'person/[id]/index ali',
      'person/[id]/index sana',
      'person/[id]/index ali',
    ]);
  });

  test('two different pages in a row, and the same page with something else after the "?"', async () => {
    await start();
    await together(
      () => go('/chats'),
      () => go('/person/ali'),
      () => go('/person/ali?tab=photos'),
    );
    expect(open()).toEqual([
      'index',
      'chats/index',
      'person/[id]/index ali',
      'person/[id]/index ali photos',
    ]);
  });

  test('a page over the one that takes the place of the first', async () => {
    await start();
    await together(() => go('/chats'));
    await together(
      () => router.replace('/notifications' as Href),
      () => go('/person/ali'),
    );
    expect(open()).toEqual(['index', 'notifications', 'person/[id]/index ali']);
    await together(
      () => router.dismissTo('/' as Href),
      () => go('/person/ali'),
    );
    expect(open()).toEqual(['index', 'person/[id]/index ali']);
  });

  test('from a link that started the app: its own page once, and others over it', async () => {
    await start('/person/ali');
    expect(open()).toEqual(['person/[id]/index ali']);
    await together(() => go('/person/ali'));
    expect(open()).toEqual(['person/[id]/index ali']);
    await together(() => go('/person/sana'));
    await together(() => router.back());
    expect(open()).toEqual(['person/[id]/index ali']);
  });

  test('after an address that leads nowhere', async () => {
    const warned = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await start();
    await together(() => go('/organiser'));
    const now = open();
    await together(() => go('/person/ali'));
    expect(open()).toEqual([...now, 'person/[id]/index ali']);
    warned.mockRestore();
  });
});

describe('a page that is not in front any more', () => {
  /** What the page around a row answers when a finger comes down: true takes the tap away. */
  const taken = (testID: string) => {
    let node = screen.getByTestId(testID, { includeHiddenElements: true }).parent;
    while (node && !node.props.onStartShouldSetResponderCapture) node = node.parent;
    return (node!.props.onStartShouldSetResponderCapture as () => boolean)();
  };

  test('takes no taps while the next one comes in, never for longer, and takes them again after', async () => {
    await start('/person/ali');
    expect(taken('person-ali')).toBe(false);
    // The page that was opened sends people on: the stack alone would open it a second time.
    await together(() => go('/profile'));
    await waitFor(() => expect(open()).toEqual(['person/[id]/index ali', 'sign-in/index']));
    // renderRouter runs on a clock of its own.
    const later = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
    expect(taken('person-ali')).toBe(true);
    await later(LEFT_MS - 1);
    expect(taken('person-ali')).toBe(true);
    await later(1);
    expect(taken('person-ali')).toBe(false);
    await together(() => router.back());
    expect(taken('person-ali')).toBe(false);
    await together(() => go('/chats'));
    expect(taken('person-ali')).toBe(true);
  });
});

test('every stack of the app has the guard', () => {
  const root = join(__dirname, '../src/app');
  const layouts = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('_layout.tsx'))
    .map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }))
    .filter(({ text }) => /<Stack\b(?!\.)/.test(text));
  expect(layouts.length).toBeGreaterThan(4);
  for (const { file, text } of layouts)
    expect([file, text.split('UNSTABLE_router={openOnce}').length - 1]).toEqual([
      file,
      text.match(/<Stack\b(?!\.)/g)!.length,
    ]);
});
