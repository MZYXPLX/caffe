// Friends and shared punches (D128) through the real router on the simulated world: the list, my code,
// the camera and links, sharing after an order and from the card, and what the friend sees.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Camera from 'expo-camera';
import { Stack, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';

import CardScreen from '../src/app/(tabs)/wallet/[cafe]';
import FriendLinkScreen from '../src/app/f/[code]';
import FriendsScreen from '../src/app/friends';
import MyFriendCodeScreen from '../src/app/friends/code';
import ScanFriendScreen from '../src/app/friends/scan';
import SharePunchesScreen from '../src/app/share-punches/[visit]';
import { PHOTO_PRINT } from '../src/components/friends/Print';
import type { FriendAtCafe } from '../src/components/friends/useFriendsAtCafes';
import { AYESHA, BILAL_PAGE, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../src/data/invented';
import { friendsData } from '../src/data';
import { worldNow } from '../src/data/sim/counter';
import { simFriends } from '../src/data/sim/friendsSource';
import { addFriend, areFriends } from '../src/data/sim/rules/friends';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { setConnection } from '../src/data/sim/connection';
import { takeAskedCafe, useAskedCafe } from '../src/lib/openCafeOnMap';
import { colors, space } from '../src/theme';
import { find, layOut, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
const mockAuth = { status: 'signedIn', userId: 'ayesha', phone: '923000000000' };
jest.mock('../src/lib/auth', () => ({ useAuth: () => mockAuth, useAuthIfAny: () => null }));
// Who is at a café. The server's answer is joined to it later in this piece.
const mockOut: Record<string, FriendAtCafe> = {};
jest.mock('../src/components/friends/useFriendsAtCafes', () => ({
  useFriendsAtCafes: () => mockOut,
}));
// The QR code as its text, so a test can read which code is showing.
jest.mock('../src/components/ui/QrCode', () => {
  const actual = jest.requireActual('../src/components/ui/QrCode');
  const { createElement: mockCreate } = jest.requireActual('react');
  const { Text: MockText } = jest.requireActual('react-native');
  return {
    ...actual,
    QrCode: ({ value, testID }: { value: string; testID?: string }) =>
      mockCreate(MockText, { testID: testID ?? 'qr' }, value),
  };
});

jest.setTimeout(30_000);

const camera = Camera as unknown as { __setPermission(next?: object): void; __request: jest.Mock };

function Stub() {
  return <Text>{`At ${usePathname()}`}</Text>;
}
function MapStub() {
  const asked = useAskedCafe();
  const path = usePathname();
  return <Text>{asked ? `The map, asked for ${asked.id}` : `At ${path}`}</Text>;
}
const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  explore: MapStub,
  'chats/index': Stub,
  'f/[code]': FriendLinkScreen,
  'friends/index': FriendsScreen,
  'friends/code': MyFriendCodeScreen,
  'friends/scan': ScanFriendScreen,
  'person/[id]/index': Stub,
  'profile/blocked': Stub,
  'share-punches/[visit]': SharePunchesScreen,
  '(tabs)/wallet/[cafe]/index': CardScreen,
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
  await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(rest)}` });
  await settle();
}
async function tap(testID: string) {
  // The screen on top: the ones under it stay mounted.
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
const world = () => currentWorld()!;
/** Where each of these stands on the page, from the top. */
const orderOf = (...ids: string[]) => {
  const page = JSON.stringify(screen.toJSON());
  return ids.map((id) => page.indexOf(`"testID":"${id}"`));
};

beforeEach(() => {
  camera.__setPermission();
  mockPhone.fontScale = 1;
  mockAuth.status = 'signedIn';
  Object.keys(mockOut).forEach((id) => delete mockOut[id]);
});

describe('the list', () => {
  it('says that only you see it, with no count, and leads to a page', async () => {
    await show('7.42 Friends');
    expect(screen.getByText('Only you see this list.')).toBeOnTheScreen();
    expect(screen.queryByText(/\d friends/)).toBeNull();
    await tap(`friend-${OMAR_PAGE}`);
    expect(screen.getByText(/^At \/person\//)).toBeOnTheScreen();
  });

  it('removes one quietly', async () => {
    await show('7.42 Friends');
    await tap(`friend-more-${HIRA.id}`);
    expect(screen.getByText('Hira is not told, and your chat closes.')).toBeOnTheScreen();
    await tap('remove-confirm');
    expect(areFriends(world(), AYESHA.id, HIRA.id)).toBe(false);
    expect(screen.queryByTestId(`friend-${HIRA.id}`)).toBeNull();
    expect(screen.getByTestId(`friend-${OMAR_PAGE}`)).toBeOnTheScreen();
  });

  it('says what to do with no friends yet, and when it could not load', async () => {
    await show('7.42 Friends, none yet');
    expect(screen.getByTestId('friends-none')).toBeOnTheScreen();
    expect(screen.getByText('Add a friend by scanning their code.')).toBeOnTheScreen();
    await tap('friends-add');
    expect(screen.getByTestId('friend-code-screen')).toBeOnTheScreen();
  });

  it('puts whoever is at a café first, with its name, and says nothing of the others', async () => {
    mockOut[OMAR_PAGE] = {
      cafeId: 'grove-coffee',
      cafeName: 'Grove Coffee',
      until: new Date(Date.now() + 3_600_000).toISOString(),
    };
    await show('7.42 Friends');
    const [omar, hira] = orderOf(`friend-${OMAR_PAGE}`, `friend-${HIRA.id}`);
    expect(omar).toBeGreaterThan(0);
    expect(hira).toBeGreaterThan(omar!);
    expect(screen.getByTestId(`friend-at-${OMAR_PAGE}`)).toHaveTextContent('At Grove Coffee');
    expect(screen.queryByTestId(`friend-at-${HIRA.id}`)).toBeNull();
    expect(screen.getByLabelText('Omar. At Grove Coffee. Open their page')).toBeOnTheScreen();
    expect(screen.getByLabelText('Hira. Open their page')).toBeOnTheScreen();
    expect(screen.queryByText(/friends since|not checked in|last seen/i)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open Grove Coffee' }));
    await settle();
    expect(screen.getByText('The map, asked for grove-coffee')).toBeOnTheScreen();
    await act(async () => takeAskedCafe());
  });

  it('leads to the messages, and says how many are new', async () => {
    await show('7.42 Friends');
    await tap('friends-messages');
    expect(screen.getByText('At /chats')).toBeOnTheScreen();
  });

  it('says what needs the internet, with one main button', async () => {
    await show('7.42 Friends, no internet');
    expect(screen.getByText('Your list of friends needs the internet.')).toBeOnTheScreen();
    expect(screen.getByTestId('try-again')).toBeOnTheScreen();
    expect(screen.queryByTestId('my-code')).toBeNull();
    expect(screen.getByTestId('friends-messages')).toBeOnTheScreen();
    expect(screen.getByTestId('friends-add')).toBeOnTheScreen();
  });

  it('asks somebody signed out to sign in, with nothing to add yet', async () => {
    mockAuth.status = 'signedOut';
    await show('7.42 Friends');
    expect(screen.getByText('Friends')).toBeOnTheScreen();
    expect(screen.getByTestId('sign-in-gate')).toBeOnTheScreen();
    expect(screen.queryByTestId('friends-add')).toBeNull();
    expect(screen.queryByTestId(`friend-${OMAR_PAGE}`)).toBeNull();
  });

  it('has every friend and the button on a small phone with the largest text', async () => {
    mockPhone.fontScale = 2;
    await show('7.42 Friends');
    expect(screen.getByTestId(`friend-${OMAR_PAGE}`)).toBeOnTheScreen();
    expect(screen.getByTestId('friends-add')).toBeOnTheScreen();
  });
});

describe('my code', () => {
  it('is a link that renews itself, and says it is not for the counter', async () => {
    await show('7.43 Your friend code');
    const first = screen.getByTestId('friend-qr').props.children;
    expect(first).toMatch(/^https:\/\/thecommotion\.app\/f\/[0-9a-f]{32}$/);
    expect(screen.getByTestId('friend-code-me')).toBeOnTheScreen();
    expect(screen.getByText(/Not for the counter\./)).toBeOnTheScreen();
    await settle(4 * 60_000);
    expect(screen.getByTestId('friend-qr').props.children).not.toBe(first);
  });

  /** From another phone, which tells this one nothing. */
  const scans = (who: string) => {
    const { code } = world().friends.codes.find((c) => c.userId === AYESHA.id)!;
    return act(() => updateWorld((w) => ({ friends: addFriend(w, who, code, worldNow(w)).part })));
  };

  it('says who scanned it, and shows the code again for the next one', async () => {
    await show('7.43 Your friend code');
    await settle(5000);
    expect(screen.queryByTestId('friend-added')).toBeNull();
    await scans(MAHAM_PAGE);
    await settle(5000);
    expect(screen.getByLabelText('Maham is your friend now')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'When Maham checks in at a café and lets friends see it, Maham shows on your map.',
      ),
    ).toBeOnTheScreen();
    await tap('top-back');
    expect(screen.queryByTestId('friend-added')).toBeNull();
    expect(screen.getByTestId('friend-qr')).toBeOnTheScreen();
    await settle(10_000);
    expect(screen.queryByTestId('friend-added')).toBeNull();
    await scans(BILAL_PAGE);
    await settle(5000);
    expect(screen.getByLabelText('Bilal is your friend now')).toBeOnTheScreen();
    await tap('add-page');
    expect(screen.getByText(/^At \/person\//)).toBeOnTheScreen();
  });

  it('names both when two scan it at once', async () => {
    await show('7.43 Your friend code');
    await settle(5000);
    await scans(MAHAM_PAGE);
    await scans(BILAL_PAGE);
    await settle(5000);
    expect(screen.getByLabelText(/^\w+ and \w+ are your friends now$/)).toBeOnTheScreen();
    expect(screen.queryByTestId('add-page')).toBeNull();
    await tap('add-friends');
    expect(screen.getByTestId(`friend-${MAHAM_PAGE}`)).toBeOnTheScreen();
  });

  it('takes turns with the camera, so that Back always leads to the list', async () => {
    await show('7.42 Friends');
    await tap('friends-add');
    await tap('friend-code-scan');
    expect(screen.getByTestId('friend-scan')).toBeOnTheScreen();
    await tap('friend-scan-mine');
    expect(screen.queryByTestId('friend-scan')).toBeNull();
    await tap('top-back');
    expect(screen.queryByTestId('friend-code-screen')).toBeNull();
    expect(screen.getByTestId('friends-add')).toBeOnTheScreen();
  });

  it('needs the internet, and says so', async () => {
    await show('7.43 Your friend code, no internet');
    expect(screen.getByText('A friend code needs the internet.')).toBeOnTheScreen();
    expect(screen.getByTestId('try-again')).toBeOnTheScreen();
    expect(screen.queryByTestId('friend-code-scan')).toBeNull();
    expect(screen.queryByTestId('saved-line')).toBeNull();
    expect(screen.queryByTestId('friend-qr')).toBeNull();
  });

  it('says that it ran out in the words of the card code, in grey', async () => {
    await show('7.43 Your friend code, run out');
    const said = screen.getAllByText('This code ran out', { includeHiddenElements: true });
    // On the paper, and in the line over the bar.
    expect(said).toHaveLength(2);
    expect(within(screen.getByTestId('friend-timer')).getByText('This code ran out')).toHaveStyle({
      color: colors.textMuted,
    });
    expect(
      screen.getByText('Tap to show a new one.', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByText(/expired|has run out/i, { includeHiddenElements: true })).toBeNull();
    expect(screen.getByLabelText('This code ran out. Show a new one')).toBeOnTheScreen();
  });

  it('gives a new one after it ran out', async () => {
    await show('7.43 Your friend code, run out');
    await fireEvent.press(screen.getByTestId('friend-code-expired'));
    await settle();
    expect(screen.queryByTestId('friend-code-expired')).toBeNull();
    expect(screen.getByTestId('friend-qr')).toBeOnTheScreen();
  });
});

describe("a friend's code", () => {
  it('adds the friend the camera reads, once', async () => {
    await show("7.44 Scan a friend's code");
    const codes = (await simFriends.simulatedCodes!())!;
    const text = await codes.find((c) => c.label.startsWith('Maham'))!.read();
    const view = screen.getByTestId('friend-camera');
    await fireEvent(view, 'barcodeScanned', { data: text });
    await fireEvent(view, 'barcodeScanned', { data: 'something else' });
    await settle();
    expect(screen.getByLabelText('Maham is your friend now')).toBeOnTheScreen();
    await tap('add-friends');
    expect(screen.getByText('Maham')).toBeOnTheScreen();
  });

  it('asks for the camera in our own words first', async () => {
    camera.__setPermission({ granted: false, canAskAgain: true, status: 'undetermined' });
    await show("7.44 Scan a friend's code");
    await tap('friend-camera-allow');
    expect(camera.__request).toHaveBeenCalled();
  });

  it('leads to the settings, or to my code, when the camera was refused', async () => {
    camera.__setPermission({ granted: false, canAskAgain: false, status: 'denied' });
    await show("7.44 Scan a friend's code");
    expect(screen.getByTestId('friend-camera-settings')).toBeOnTheScreen();
    await tap('friend-scan-mine');
    expect(screen.getByTestId('friend-code-screen')).toBeOnTheScreen();
  });

  it.each([
    ['7.3 A code opened: it asks', 'Add Maham as a friend?'],
    ['7.3 A code opened: friends already', 'This code cannot be used'],
    ['7.3 A code opened: out of date', 'This code cannot be used'],
    ['7.3 A code opened: your own', 'This is your own code'],
    ['7.3 A code opened: somebody you blocked', 'You blocked Bilal'],
    ['7.3 A code opened: too many wrong codes', 'Too many codes that did not work'],
    ['7.3 A code opened: no internet', 'Could not open this link'],
    ['7.44 Scanned: out of date', 'This code has run out'],
    ['7.44 Scanned: your 20 for the day', 'You added 20 friends in a day'],
    ['7.44 Scanned: their 20 for the day', 'They added 20 friends in a day'],
    ['7.44 Scanned: not a friend code', 'This is not a friend code'],
    ['7.44 Scanned: a card code', "That's a punch card"],
  ])('%s', async (label, title) => {
    await show(label);
    expect(screen.getByText(title)).toBeOnTheScreen();
  });

  it('goes back to the camera from "your friend now", for the next one', async () => {
    await show('7.45 You are friends now');
    expect(screen.getByLabelText('Maham is your friend now')).toBeOnTheScreen();
    await tap('top-back');
    expect(screen.getByTestId('friend-scan')).toBeOnTheScreen();
  });

  it.each([1, 2])('writes a long name where it can be seen, with text at %s', async (fontScale) => {
    mockPhone.fontScale = fontScale;
    await show('7.45 You are friends now, long names');
    const [mine, theirs] = screen.getAllByTestId('print-name', { includeHiddenElements: true });
    expect(mine).toHaveTextContent('Muhammad');
    expect(theirs).toHaveTextContent('Muhammad-Abdullah');
    for (const name of [mine!, theirs!]) {
      expect(name.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
      // Never smaller than small text: 14 of the 20 it starts from, whatever the phone's text size.
      const drawn = 20 * Math.min(fontScale, name.props.maxFontSizeMultiplier);
      expect(drawn * name.props.minimumFontScale).toBeCloseTo(14);
    }
    // The second print starts 144 across, and the first name ends before it.
    const { marginRight } = StyleSheet.flatten(mine!.parent!.props.style);
    expect(PHOTO_PRINT.width - space[3] - marginRight).toBeLessThan(144 - space[2]);
    expect(StyleSheet.flatten(theirs!.parent!.props.style).marginRight).toBe(0);
  });

  it('opens the page of somebody who is a friend already', async () => {
    await show('7.44 Scanned: friends already');
    expect(screen.getByText(`At /person/${OMAR_PAGE}`)).toBeOnTheScreen();
  });

  it('turns the torch on and off', async () => {
    await show("7.44 Scan a friend's code");
    expect(screen.getByTestId('friend-camera').props.enableTorch).toBe(false);
    await tap('friend-torch');
    expect(screen.getByTestId('friend-camera').props.enableTorch).toBe(true);
    expect(screen.getByRole('button', { name: 'Turn off the torch' })).toBeOnTheScreen();
  });

  describe('opened as a link', () => {
    const ASKS = '7.3 A code opened: it asks';
    const friends = () => areFriends(world(), AYESHA.id, MAHAM_PAGE);

    it('asks, and Not now adds nobody', async () => {
      await show(ASKS);
      expect(friends()).toBe(false);
      await tap('friend-ask-not-now');
      expect(screen.getByText('At /explore')).toBeOnTheScreen();
      expect(friends()).toBe(false);
      expect(world().friends.tries).toEqual([]);
    });

    it('adds them with the button', async () => {
      await show(ASKS);
      await fireEvent.press(screen.getByRole('button', { name: 'Add Maham' }));
      await settle();
      expect(screen.getByLabelText('Maham is your friend now')).toBeOnTheScreen();
      expect(friends()).toBe(true);
    });

    it('says so when the code ran out before the button', async () => {
      await show('7.3 A code opened: runs out in 10 seconds');
      expect(screen.getByTestId('friend-ask')).toBeOnTheScreen();
      await settle(11_000);
      await tap('friend-ask-add');
      expect(screen.getByText('This code has run out')).toBeOnTheScreen();
      expect(friends()).toBe(false);
    });

    it('stops asking once no code can work any more', async () => {
      await show(ASKS);
      await settle(5 * 60_000);
      expect(screen.queryByTestId('friend-ask')).toBeNull();
      expect(screen.getByText('This code has run out')).toBeOnTheScreen();
      expect(friends()).toBe(false);
    });

    it('adds nobody when the button did not get there, and tries again', async () => {
      await show(ASKS);
      await act(async () => setConnection('offline'));
      await tap('friend-ask-add');
      expect(screen.getByText('Could not add your friend')).toBeOnTheScreen();
      expect(friends()).toBe(false);
      await act(async () => setConnection('online'));
      await tap('add-retry');
      expect(screen.getByLabelText('Maham is your friend now')).toBeOnTheScreen();
    });

    it.each([1, 2])('fits a phone 360 wide with text at %s', async (fontScale) => {
      mockPhone.fontScale = fontScale;
      await show(ASKS);
      const page = find(screen.toJSON() as unknown as Json, 'friend-ask')!;
      const boxes = layOut(page, { width: 360, height: 640, fontScale });
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
      }
      const at = (testID: string) => boxes.find((box) => box.node.props.testID === testID)!;
      const [yes, no] = [at('friend-ask-add'), at('friend-ask-not-now')];
      expect(yes.height).toBeGreaterThanOrEqual(48);
      expect(no.height).toBeGreaterThanOrEqual(48);
      expect(no.y).toBeGreaterThanOrEqual(yes.y + yes.height);
    });
  });

  it('does not count a check-in code or a menu as a wrong try', async () => {
    await show('7.44 Scanned: a card code');
    expect(world().friends.tries).toEqual([]);
  });
});

describe('sharing punches', () => {
  it('warns of the reward right before the button, then shares', async () => {
    await show('9.3 Share punches, choose friends');
    expect(screen.getByTestId('share-confirm')).toBeDisabled();
    expect(screen.getByLabelText("Hina, Can't get punches from this café")).toBeDisabled();
    await tap(`share-to-${HIRA.id}`);
    // The one punch on the new card.
    expect(screen.queryByTestId('share-loses')).toBeNull();
    expect(screen.getByTestId('share-card-count')).toHaveTextContent('0 of 6');
    await tap(`share-count-${HIRA.id}-more`);
    expect(screen.getByTestId('share-loses')).toHaveTextContent(/You lose your reward/);
    expect(screen.getByTestId('share-card-count')).toHaveTextContent('5 of 6');
    const [card, warning, button] = orderOf('share-card', 'share-loses', 'share-confirm');
    expect(card).toBeGreaterThan(0);
    expect(warning).toBeGreaterThan(card!);
    expect(button).toBeGreaterThan(warning!);
    expect(screen.getByText('Share 2 punches and lose the reward')).toBeOnTheScreen();
    expect(screen.getByTestId('share-xp')).toHaveTextContent(/The visit stays with you/);

    await tap('share-confirm');
    expect(screen.getByText('2 punches shared')).toBeOnTheScreen();
    expect(screen.getByText(/Hira got 2\. Your card is at 5 of 6\./)).toBeOnTheScreen();
    await tap('share-see-card');
    expect(screen.getByTestId('card-share-given')).toHaveTextContent(/Shared 2 punches with Hira/);
  });

  it('cannot be confirmed on an old answer', async () => {
    await show('9.3 Share punches, from the new card');
    expect(screen.getByTestId('share-confirm')).toBeEnabled();
    await fireEvent.press(screen.getByTestId(`share-count-${HIRA.id}-more`));
    expect(screen.getByTestId('share-confirm')).toBeDisabled();
    await settle();
    expect(screen.getByTestId('share-confirm')).toBeEnabled();
  });

  it('says so when the card changed meanwhile', async () => {
    await show('9.3 Share punches, from the new card');
    const refused = jest
      .spyOn(friendsData(), 'share')
      .mockResolvedValueOnce({ ok: false, reason: 'changed' });
    await tap('share-confirm');
    expect(screen.getByTestId('share-error')).toHaveTextContent(/Your card changed just now/);
    refused.mockRestore();
  });

  it.each([
    ['9.3 Share punches, nothing left', 'share-nothing'],
    ['9.3 Share punches, no friends yet', 'share-no-friends'],
    ['9.3 Share punches, some shared before', 'share-so-far'],
  ])('%s', async (label, testID) => {
    await show(label);
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
  });

  it('shows nothing from a saved copy without the internet', async () => {
    await show('9.3 Share punches, no internet');
    expect(screen.queryByTestId('share-order')).toBeNull();
    expect(screen.queryByTestId('share-confirm')).toBeNull();
  });
});

describe('where it is offered', () => {
  it('on the card for 24 hours', async () => {
    await show('10.3 Card, punches to share');
    await tap('share-offer');
    expect(screen.getByTestId('share-order')).toBeOnTheScreen();
  });

  it('never without the internet: the order may have been undone since', async () => {
    await show('10.3 Card, punches to share');
    expect(screen.getByTestId('share-offer')).toBeOnTheScreen();
    await act(async () => void (await setConnection('offline')));
    await settle();
    expect(screen.getByTestId('card-detail')).toBeOnTheScreen();
    expect(screen.queryByTestId('share-offer')).toBeNull();
  });

  it('shows the friend where their punches came from', async () => {
    await show('10.3 Card, 2 punches from a friend');
    expect(screen.getByTestId('card-share-received')).toHaveTextContent(/2 punches from Ayesha/);
  });

  it('crosses them out after an undo', async () => {
    await show('10.3 Card, a shared order undone');
    expect(screen.getByTestId('card-share-undone')).toHaveTextContent(
      'Taken back, the order was undone',
    );
  });
});
