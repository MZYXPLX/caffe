// The simulated world on the phone (D63): it keeps its state through a restart, starts again on
// Reset, changes with what happens, tells the screens, and is never in a production build.
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { readFileSync, readdirSync } from 'fs';
import { join, relative, sep } from 'path';
import { Text } from 'react-native';

import PreviewScreen from '../src/app/preview';
import { SimBanner } from '../src/components/SimBanner';
import { Button } from '../src/components/ui';
import { dataSource, useHome, useWallet } from '../src/data';
import {
  BOARD_SECTIONS,
  findBoard,
  counterAddCustomer,
  counterUndoLast,
  currentWorld,
  flushWorld,
  loadWorld,
  nextBanner,
  playAsCustomer,
  resetWorld,
  sessionAccount,
  setCounter,
  setLocation,
  setServices,
  simSendCode,
  simVerifyCode,
  skipAhead,
} from '../src/data/sim';
import { COUNTER_DELAY_MS, counterScanPass } from '../src/data/sim/counter';
import { FIRST_DAY } from '../src/data/sim/seed';
import { forgetWorldForTests } from '../src/data/sim/store';
import { liveSource } from '../src/data/live/source';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { lahore, lahoreMidnight } from '../src/lib/lahore';
import { punchesOf } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockEnv = jest.mocked(getAppEnv);

const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
let mockSearch: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({
      replace: mockReplace,
      push: jest.fn(),
      navigate: jest.fn(),
      dismissTo: mockDismissTo,
      canGoBack: () => false,
    }),
    useLocalSearchParams: () => mockSearch,
    usePathname: () => '/',
    Redirect: ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>,
  };
});

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const saved = () =>
  [...(SecureStore as unknown as { __dump(): Map<string, string> }).__dump().keys()].filter((k) =>
    k.startsWith('caffe.sim'),
  );

beforeEach(() => {
  mockEnv.mockReturnValue('staging');
});

describe('the store', () => {
  it('keeps its state when the app restarts', async () => {
    await loadWorld();
    await setCounter({ scanDrinks: 2 });
    await dataSource().checkInPass('grove-coffee');
    const visit = await new Promise((resolve) => {
      jest.useFakeTimers();
      const stop = dataSource().watchCheckIns('grove-coffee', (v) => {
        stop();
        resolve(v);
      });
      void jest.advanceTimersByTimeAsync(3000).then(() => jest.useRealTimers());
    });
    expect(visit).toMatchObject({ punches: 2, confirmedBy: 'Bilal' });
    expect(punchesOf(currentWorld()!, 'ayesha', 'grove')).toBe(0);
    await flushWorld();
    expect(saved().length).toBeGreaterThan(0);

    // A restart: nothing in memory, the saved world read back.
    forgetWorldForTests();
    expect(currentWorld()).toBeNull();
    const again = await loadWorld();
    expect(punchesOf(again, 'ayesha', 'grove')).toBe(0);
    expect(again.loyalty.rewards.filter((r) => r.brandId === 'grove')).toHaveLength(1);
  });

  it('starts again on Reset, at 5 pm today or on the 4th, keeping the services switch', async () => {
    await loadWorld();
    await setServices('server');
    await setLocation({ kind: 'away' });
    await skipAhead(3 * 24 * 60 * 60 * 1000);
    await resetWorld();
    const world = currentWorld()!;
    expect(world.settings.services).toBe('server');
    expect(world.place.location).toEqual({ kind: 'cafe', cafeId: 'grove-coffee' });
    const now = new Date(Date.now() + world.clock.offsetMs);
    const real = new Date();
    expect(lahore(now).hour).toBe(17);
    // A month younger than that has no four mornings for Ayesha's challenge (world-days.test.ts).
    const early = Math.max(0, FIRST_DAY - lahore(real).date);
    expect(lahoreMidnight(now)).toBe(lahoreMidnight(real, early));
    // The pass's 30-second beat stays the phone's.
    expect(Math.abs(world.clock.offsetMs % 30_000)).toBe(0);
  });

  it('starts a part afresh when its saved shape is an older one, keeping the others', async () => {
    await loadWorld();
    await setLocation({ kind: 'away' });
    await flushWorld();
    await SecureStore.setItemAsync(
      'caffe.sim.auth',
      JSON.stringify({ v: 0, data: { accounts: [] } }),
    );
    // The old shape may have been saved in chunks: the first write decides.
    forgetWorldForTests();
    const world = await loadWorld();
    expect(world.auth.accounts.length).toBeGreaterThan(0);
    expect(world.place.location).toEqual({ kind: 'away' });
  });
});

describe('what happens in the world', () => {
  it('updates a screen that is showing when the barista scans', async () => {
    jest.useFakeTimers();
    try {
      await loadWorld();
      await setCounter({ scanDrinks: 1 });
      const home = await renderHook(() => useHome());
      const wallet = await renderHook(() => useWallet());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      const grove = () => {
        const loaded = home.result.current;
        return loaded.status === 'ready'
          ? loaded.data?.cards.find((c) => c.cafe.id === 'grove-coffee')?.punches
          : undefined;
      };
      expect(grove()).toBe(4);
      const stop = dataSource().watchCheckIns('grove-coffee', () => {});
      await act(async () => {
        await jest.advanceTimersByTimeAsync(3000);
      });
      stop();
      expect(grove()).toBe(5);
      const cards =
        wallet.result.current.status === 'ready' ? wallet.result.current.data?.cards : undefined;
      expect(cards?.find((c) => c.brand.id === 'grove')?.punches).toBe(5);
    } finally {
      jest.useRealTimers();
    }
  });

  it('lands a scan at another branch of the chain, under that branch (D48)', async () => {
    jest.useFakeTimers();
    try {
      await loadWorld();
      await setCounter({ scanDrinks: 0 });
      const onScan = jest.fn();
      const stop = dataSource().watchCheckIns('lantern', onScan);
      await jest.advanceTimersByTimeAsync(0);
      expect(await counterScanPass('lantern-model-town', 1)).not.toBeNull();
      await jest.advanceTimersByTimeAsync(0);
      stop();
      expect(onScan).toHaveBeenCalledTimes(1);
      expect(onScan.mock.calls[0][0]).toMatchObject({
        cafe: { id: 'lantern-model-town' },
        punches: 1,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('scans the code with no café named, and it lands whichever café scanned it', async () => {
    jest.useFakeTimers();
    try {
      await loadWorld();
      await setCounter({ scanDrinks: 1 });
      const onScan = jest.fn();
      let stop = dataSource().watchCheckIns('', onScan);
      // On screen, as somebody who opened "Show my card" with no café in mind has it.
      await dataSource().checkInPass('');
      await jest.advanceTimersByTimeAsync(COUNTER_DELAY_MS);
      stop();
      expect(onScan).toHaveBeenCalledTimes(1);
      expect(onScan.mock.calls[0][0]).toMatchObject({ cafe: { id: 'grove-coffee' }, punches: 1 });

      await setCounter({ scanDrinks: 0 });
      stop = dataSource().watchCheckIns('', onScan);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(await counterScanPass('lantern-model-town', 2)).not.toBeNull();
      await jest.advanceTimersByTimeAsync(0);
      stop();
      expect(onScan.mock.calls[1][0]).toMatchObject({
        cafe: { id: 'lantern-model-town' },
        punches: 2,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  describe('a second check-in while the code that was scanned still shows', () => {
    /** A code window's start, so the phone's clock is the window's. */
    const T0 = 1_800_000_000_000;
    const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);
    const groveVisits = () =>
      currentWorld()!.loyalty.visits.filter(
        (v) => v.userId === 'ayesha' && v.cafeId === 'grove-coffee' && v.method === 'pass',
      );
    const notes = () => currentWorld()!.inbox.counter.map((n) => n.text);
    const USED = 'Grove Coffee counter: This code was used. Waiting for the next code.';
    let before = 0;

    /** Ayesha checks in at Grove one second into a code window, and closes the pass. */
    beforeEach(async () => {
      jest.useFakeTimers({ now: T0 + 1000 });
      await loadWorld();
      await setCounter({ scanDrinks: 1 });
      before = groveVisits().length;
      const onScan = jest.fn();
      const stop = dataSource().watchCheckIns('grove-coffee', onScan);
      await wait(3000);
      stop();
      expect(onScan).toHaveBeenCalledTimes(1);
      expect(groveVisits()).toHaveLength(before + 1);
      expect(notes()).toEqual([]);
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('waits for the next code, then records one visit for each', async () => {
      const onScan = jest.fn();
      const stop = dataSource().watchCheckIns('grove-coffee', onScan);
      await wait(3000);
      expect(onScan).not.toHaveBeenCalled();
      expect(notes()).toEqual([USED]);
      // To the end of the window: nothing more.
      await wait(T0 + 30_000 - Date.now());
      expect(groveVisits()).toHaveLength(before + 1);
      // The next code shows, and is scanned as the first one was.
      await wait(3000);
      expect(onScan).toHaveBeenCalledTimes(1);
      expect(onScan.mock.calls[0]![0]).toMatchObject({ punches: 1 });
      await wait(90_000);
      stop();
      expect(onScan).toHaveBeenCalledTimes(1);
      expect(notes()).toEqual([USED]);
      const made = groveVisits().slice(before);
      expect(made).toHaveLength(2);
      expect(made[1]!.codeWindow).toBe(made[0]!.codeWindow! + 1);
    });

    it('waits too when the visit on that code was undone', async () => {
      expect(await counterUndoLast()).toMatchObject({ status: 'undone' });
      const onScan = jest.fn();
      const stop = dataSource().watchCheckIns('grove-coffee', onScan);
      await wait(3000);
      expect(onScan).not.toHaveBeenCalled();
      expect(notes()).toEqual([
        'Grove Coffee counter: That visit was undone. Waiting for the next code.',
      ]);
      await wait(30_000);
      stop();
      expect(onScan).toHaveBeenCalledTimes(1);
    });

    it('stops waiting when the pass closes', async () => {
      const onScan = jest.fn();
      const stop = dataSource().watchCheckIns('grove-coffee', onScan);
      await wait(3000);
      expect(notes()).toEqual([USED]);
      stop();
      await wait(90_000);
      expect(onScan).not.toHaveBeenCalled();
      expect(groveVisits()).toHaveLength(before + 1);
    });

    it('never scans with the drinks at 0, at first or after the wait', async () => {
      const onScan = jest.fn();
      const stop = dataSource().watchCheckIns('grove-coffee', onScan);
      await wait(3000);
      await setCounter({ scanDrinks: 0 });
      await wait(90_000);
      stop();
      const stopAgain = dataSource().watchCheckIns('grove-coffee', onScan);
      await wait(90_000);
      stopAgain();
      expect(onScan).not.toHaveBeenCalled();
      expect(notes()).toEqual([USED]);
      expect(groveVisits()).toHaveLength(before + 1);
    });
  });

  it('undoes the last visit, with its punches, XP and reward', async () => {
    await loadWorld();
    const before = (await dataSource().home())!;
    await counterAddCustomer('grove-coffee', '+923009876543', 6);
    const added = currentWorld()!.auth.accounts.find((a) => a.phone === '+923009876543')!;
    expect(punchesOf(currentWorld()!, added.id, 'grove')).toBe(0);
    expect(currentWorld()!.loyalty.rewards.some((r) => r.userId === added.id)).toBe(true);
    const undone = await counterUndoLast();
    expect(undone).toMatchObject({ status: 'undone', punches_removed: 6, xp_removed: 70 });
    const world = currentWorld()!;
    expect(world.loyalty.rewards.filter((r) => r.userId === added.id && !r.voidedAt)).toEqual([]);
    const after = (await dataSource().home())!;
    expect(after.season?.standing).toEqual(before.season?.standing);
  });

  it('sends the notice a week before a reward expires, once', async () => {
    await loadWorld();
    const notices = () =>
      currentWorld()!.inbox.pushes.filter((p) => p.kind === 'expiring' && p.userId === 'ayesha');
    expect(notices()).toHaveLength(1);
    await resetWorld();
    await playAsCustomer('ayesha');
    await setCounter({ scanDrinks: 2 });
    await new Promise<void>((resolve) => {
      jest.useFakeTimers();
      const stop = dataSource().watchCheckIns('grove-coffee', () => {
        stop();
        resolve();
      });
      void jest.advanceTimersByTimeAsync(3000).then(() => jest.useRealTimers());
    });
    expect(notices()).toHaveLength(1);
    await skipAhead(85 * 24 * 60 * 60 * 1000);
    // Lantern's has gone by then; Grove's, earned today, is in its last week.
    const all = notices();
    expect(all).toHaveLength(2);
    expect(all.at(-1)).toMatchObject({
      title: expect.stringMatching(/^Your reward at Grove Coffee ends in \d days$/),
    });
    await skipAhead(60_000);
    expect(notices()).toHaveLength(2);
  });

  it('signs in any +92 number with the code from the WhatsApp message', async () => {
    await loadWorld();
    const phone = '+923211234567';
    expect(await simSendCode(phone)).toMatchObject({ ok: true });
    const banner = nextBanner(currentWorld()!)!;
    expect(banner.from).toEqual({ channel: 'whatsapp', to: phone });
    const code = /^\d{6}/.exec(banner.text)![0];
    expect(await simSendCode(phone)).toEqual({ ok: false, waitSeconds: 60 });
    expect(await simVerifyCode(phone, code === '000000' ? '000001' : '000000')).toEqual({
      ok: false,
      reason: 'wrong',
    });
    expect(await simVerifyCode(phone, code)).toEqual({ ok: true });
    const home = (await dataSource().home())!;
    expect(home.customer).toMatchObject({ firstName: '', initials: '' });
    expect(home.cards).toEqual([]);
    expect(home.season?.standing).toBeNull();
  });

  it('puts a customer added at the counter on their card, with the WhatsApp invite', async () => {
    await loadWorld();
    const result = await counterAddCustomer('grove-coffee', '+923211234567', 1);
    expect(result).toMatchObject({ status: 'added', invite_sent: true });
    const message = nextBanner(currentWorld()!)!;
    expect(message.text).toContain('Grove Coffee gave you a punch card.');
    const id = new URL(message.link!, 'https://caffe.example').searchParams.get('invite')!;
    expect(await dataSource().counterInvite(id)).toMatchObject({
      card: { cafe: { name: 'Grove Coffee' }, punches: 1 },
      xpEarned: 50,
    });
    expect(await counterAddCustomer('grove-coffee', '+923000000011', 1)).toEqual({
      status: 'has_app',
    });
  });
});

describe('signing in on the simulated services', () => {
  function Status() {
    const { status, simulated, sendCode, verifyCode, signOut } = useAuth();
    return (
      <>
        <Text testID="status">{`${status}${simulated ? ', simulated' : ''}`}</Text>
        <Button label="Send" onPress={() => void sendCode('+923211234567')} />
        <Button
          label="Verify"
          onPress={() => {
            const text = currentWorld()!.inbox.messages.at(-1)!.text;
            void verifyCode('+923211234567', /^\d{6}/.exec(text)![0]);
          }}
        />
        <Button label="Sign out" onPress={() => void signOut()} />
      </>
    );
  }
  const press = async (name: string) => {
    await fireEvent.press(screen.getByRole('button', { name }));
    await act(async () => {});
  };

  it('shows the code on the banner, signs the number in, and keeps it through a restart', async () => {
    const app = (
      <AuthProvider>
        <Status />
        <SimBanner />
      </AuthProvider>
    );
    await render(app);
    // The world starts with Ayesha signed in.
    expect(await screen.findByText('signedIn, simulated')).toBeOnTheScreen();
    await press('Sign out');
    expect(screen.getByTestId('status')).toHaveTextContent('signedOut, simulated');
    await press('Send');
    const banner = await screen.findByTestId('sim-banner');
    expect(within(banner).getByText('WhatsApp to +92 321 1234567, simulated')).toBeOnTheScreen();
    expect(within(banner).getByText(/^\d{6} is your verification code\./)).toBeOnTheScreen();
    await press('Verify');
    expect(screen.getByTestId('status')).toHaveTextContent('signedIn, simulated');
    const signedInAs = sessionAccount(currentWorld()!)!.phone;
    expect(signedInAs).toBe('+923211234567');

    await flushWorld();
    await screen.unmount();
    forgetWorldForTests();
    await render(app);
    expect(await screen.findByText('signedIn, simulated')).toBeOnTheScreen();
    expect(sessionAccount(currentWorld()!)!.phone).toBe('+923211234567');
  });
});

describe('boards', () => {
  it.each(
    BOARD_SECTIONS.flatMap((section) =>
      section.boards.map((board) => [board.label, board] as const),
    ),
  )('opens %s', async (_label, board) => {
    await loadWorld();
    await setCounter({ scanDrinks: 15 });
    const route = await board.open();
    expect(route.pathname).toMatch(/^\//);
    for (const value of Object.values(route.params ?? {})) expect(value).not.toBe('');
    // Reset first: the counter set before is gone unless the board sets it.
    expect(currentWorld()!.settings.counter.scanDrinks).not.toBe(15);
  });
});

describe('boards by number', () => {
  it('finds a board by its number on the sheet, the nth of a number, or its label', () => {
    expect(findBoard('5.1')?.label).toBe('5.1 Explore, the map');
    expect(findBoard('8.7', 2)?.label).toBe('8.7 Café list, location off');
    expect(findBoard('9.3 Punch added, one drink')?.number).toBe('9.3');
    expect(findBoard('99.1')).toBeNull();
    expect(findBoard('8.7', 9)).toBeNull();
  });

  // V boards are the verification screens, which are not on the sheet.
  it('labels every board with a number that is on the sheet, or V, A or P', () => {
    for (const board of BOARD_SECTIONS.flatMap((section) => section.boards)) {
      expect(board.number).toMatch(/^(([5-9]|1[0-8]|21)\.\d+|[AVP]\d+)$/);
      expect(board.label.startsWith(`${board.number} `)).toBe(true);
    }
  });
});

describe('the preview page', () => {
  afterEach(() => {
    mockSearch = {};
  });

  it('opens the board its URL names, once', async () => {
    mockSearch = { board: '5.1' };
    await render(<PreviewScreen />);
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledTimes(1));
    expect(mockDismissTo.mock.calls[0]![0]).toMatchObject({ pathname: '/explore' });
  });

  it('says when the URL names no board', async () => {
    mockSearch = { board: '5.99' };
    await render(<PreviewScreen />);
    expect(await screen.findByRole('alert', { name: 'There is no board 5.99.' })).toBeOnTheScreen();
  });

  it('shows only the parts its URL names, and they work', async () => {
    mockSearch = { part: 'location,simulated-barista' };
    await render(<PreviewScreen />);
    expect(await screen.findByText('Simulated barista')).toBeOnTheScreen();
    expect(screen.getByTestId('preview-location,simulated-barista')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Away from cafés' }));
    await waitFor(() => expect(currentWorld()!.place.location).toEqual({ kind: 'away' }));
    for (const other of ['On the phone', 'Counter phone', 'Version', 'Boards', 'Reset the world']) {
      expect(screen.queryByText(other)).toBeNull();
    }
  });

  it.each([
    ['on-the-phone', 'Signed out'],
    ['counter-phone', 'Counter at Juniper'],
    ['connection', 'No internet'],
    ['version', 'First version'],
    ['verification', 'A verified woman'],
    ['payments', 'They say received'],
    ['reset', 'Reset the world'],
  ])('has %s for the flows, with "%s"', async (part, label) => {
    await (part === 'verification' ? playAsCustomer('hira') : loadWorld());
    mockSearch = { part };
    await render(<PreviewScreen />);
    expect(await screen.findByText(label)).toBeOnTheScreen();
  });

  it('controls the world, and says that opening a board resets it', async () => {
    await render(<PreviewScreen />);
    expect(await screen.findByText('Opening a board resets the world.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Away from cafés' }));
    await waitFor(() => expect(currentWorld()!.place.location).toEqual({ kind: 'away' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reset the world' }));
    await waitFor(() =>
      expect(currentWorld()!.place.location).toEqual({ kind: 'cafe', cafeId: 'grove-coffee' }),
    );
  });

  it('says whose world the screens read while sign-in uses the test server', async () => {
    await render(<PreviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Test server' }));
    expect(
      await screen.findByText(
        "Sign-in uses the caffe-dev test server. The screens still read the world's person: Ayesha Rana, +92 300 0000011",
      ),
    ).toBeOnTheScreen();
  });

  it('offers no customer by number while phone codes are off, and undoes a visit', async () => {
    await render(<PreviewScreen />);
    await screen.findByRole('button', { name: 'Undo the last visit' });
    expect(screen.queryByRole('button', { name: 'Add the customer' })).toBeNull();
    // The rule itself stays, for the day the codes are on. Hira had a message at the start.
    expect(currentWorld()!.inbox.messages).toHaveLength(1);
    await act(async () => void (await counterAddCustomer('grove-coffee', '+923211234567', 1)));
    expect(currentWorld()!.inbox.messages).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo the last visit' }));
    expect(await screen.findByText('Undone: 1 punch taken off.')).toBeOnTheScreen();
  });

  it('signs out, and keeps a code listed after its banner has gone', async () => {
    await render(<PreviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Signed out' }));
    expect(await screen.findByText('Nobody is signed in.')).toBeOnTheScreen();
    await act(async () => {
      await simSendCode('+923211234567');
    });
    expect(
      screen.getByText(/^WhatsApp to \+92 321 1234567: \d{6} is your verification code\./),
    ).toBeOnTheScreen();
  });

  it('checks in at each café it can stand the customer at', async () => {
    await render(<PreviewScreen />);
    for (const [name, cafeId] of [
      ['At Juniper', 'juniper'],
      ['At Lantern', 'lantern'],
      ['At Lantern Model Town', 'lantern-model-town'],
      ['At Grove', 'grove-coffee'],
    ] as const) {
      await fireEvent.press(screen.getByRole('button', { name }));
      await act(async () => {});
      const home = (await dataSource().home())!;
      expect(home.nearby?.cafe.id).toBe(cafeId);
      expect(home.nearby!.distanceMetres).toBeLessThanOrEqual(150);
      expect(await dataSource().checkInPass(cafeId)).not.toBeNull();
    }
  });

  it('gives the first-visit bonus at a new café, from its own barista', async () => {
    await loadWorld();
    expect(await counterScanPass('juniper', 1)).toMatchObject({
      status: 'recorded',
      xp: { drinks: 10, first_visit: 40 },
    });
  });
});

describe('a production build', () => {
  beforeEach(() => {
    mockEnv.mockReturnValue('prod');
  });

  it('reads the server (A1), and never the simulated world', async () => {
    expect(dataSource()).toBe(liveSource);
    expect(await dataSource().home()).toBeNull();
    expect(() => loadWorld()).toThrow('not in production builds');
    await expect(resetWorld()).rejects.toThrow('not in production builds');
    expect(currentWorld()).toBeNull();
    expect(saved()).toEqual([]);
  });

  it('opens Explore instead of the preview page, and shows no banner', async () => {
    await render(<PreviewScreen />);
    expect(screen.getByTestId('redirect')).toHaveTextContent('/explore');
    await render(<SimBanner />);
    await act(async () => {});
    expect(screen.queryByTestId('sim-banner')).toBeNull();
    expect(currentWorld()).toBeNull();
  });

  it('is gated wherever the world is used outside the data layer', () => {
    const src = join(__dirname, '..', 'src');
    const users = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !file.startsWith(`data${sep}`))
      .filter((file) => /['"][^'"]*\/data\/sim['"]/.test(readFileSync(join(src, file), 'utf8')))
      .map((file) => relative(src, join(src, file)).split(sep).join('/'))
      .sort();
    // Each checks the build first: sign-in, the profile and the counter phone (simulated sign-in
    // only), the banner, the preview page and its parts about verifying, paid
    // events and tickets. The last one stands in for the world in a store build and takes only its types.
    expect(users).toEqual([
      'app/preview.tsx',
      'components/SimBanner.tsx',
      'components/payments/PaymentControls.tsx',
      'components/tickets/DoorControls.tsx',
      'components/verify/VerificationControls.tsx',
      'lib/auth.tsx',
      'lib/counterSource.ts',
      'lib/profile.ts',
      'storeBuild/sim.ts',
    ]);
    const standIn = readFileSync(join(src, 'storeBuild/sim.ts'), 'utf8');
    expect(standIn.match(/^import (?!type ).*\/data\/sim'/gm)).toBeNull();
  });
});

it('shows nothing to check twice when nothing changed', async () => {
  // A read that finds the same data keeps the same result, so a screen does not redraw.
  await loadWorld();
  const hook = await renderHook(() => useWallet());
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  const first = hook.result.current;
  await act(async () => {
    await setLocation({ kind: 'cafe', cafeId: 'grove-coffee' });
  });
  expect(hook.result.current).toBe(first);
});
