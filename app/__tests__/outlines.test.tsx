// Every screen that waits for data has an outline of its own (18.7): none is forgotten, no two are the
// same, each shows late, is heard once and makes way for its screen. That what loads lands where its
// outline was is measured in outline-layout.test.tsx.
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Line, Outline, OUTLINE_AFTER_MS } from '../src/components/outlines/parts';
import { NO_OUTLINE, OUTLINES } from '../src/components/outlines/registry';
import { OUTLINE_PAIRS } from '../src/data/sim/boards/outlines';
import { AuthProvider } from '../src/lib/auth';
import { outlineShown } from '../src/lib/outlineVoice';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

const SRC = join(__dirname, '../src');
const under = (dir: string): string[] =>
  readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? under(path) : /\.tsx$/.test(entry.name) ? [path] : [];
  });
const pages = under('app')
  .filter((file) => !file.endsWith('_layout.tsx'))
  .map((file) => file.slice('app/'.length, -'.tsx'.length));

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, bottom: 16, left: 0, right: 0 },
};
const late = () => act(async () => jest.advanceTimersByTimeAsync(OUTLINE_AFTER_MS));

// A minute later each time: an outline takes over from one that went just now.
let clock = Date.now();
beforeEach(() => jest.useFakeTimers({ now: (clock += 60_000) }));
afterEach(() => jest.useRealTimers());

describe('every page', () => {
  it('has its outline, or the reason why it needs none', () => {
    const listed = [...Object.keys(OUTLINES), ...Object.keys(NO_OUTLINE)];
    expect([...listed].sort()).toEqual([...pages].sort());
  });

  it('that waits is on the preview page, as its outline and loaded', () => {
    const drawn = Object.entries(OUTLINES).map(([page, all]) => [page, Object.keys(all).sort()]);
    const shown = Object.entries(OUTLINE_PAIRS).map(([page, all]) => [
      page,
      all.map((one) => one.says).sort(),
    ]);
    expect(Object.fromEntries(shown)).toEqual(Object.fromEntries(drawn));
  });

  it('waits with no spinner: only work under way, and signing in, has one', () => {
    const spinning = [...under('app'), ...under('components')].filter((file) =>
      /<ActivityIndicator/.test(readFileSync(join(SRC, file), 'utf8')),
    );
    expect(spinning.sort()).toEqual([
      // "Setting up the counter".
      'app/counter-setup.tsx',
      'app/sign-in/invite.tsx',
      'app/sign-in/landing.tsx',
      'app/sign-in/name.tsx',
      'app/sign-in/welcome.tsx',
      // The camera starts; a ticket is looked up.
      'components/door/DoorScanner.tsx',
      // The camera starts; "Checking the code".
      'components/friends/FriendCamera.tsx',
      // Signing in with Google or Apple is under way (6.13).
      'components/signIn/ProviderButtons.tsx',
      'components/staff/Scanner.tsx',
      'components/staff/ShiftScreens.tsx',
    ]);
  });
});

describe('the outlines', () => {
  const all = Object.entries(OUTLINES).flatMap(([page, names]) =>
    Object.entries(names).map(([name, draw]) => ({ page, name, draw })),
  );
  const trees = new Map<string, string>();

  it.each(all)(
    '$page: $name is drawn, and is one thing to a screen reader',
    async ({ page, name, draw }) => {
      const view = await render(
        <SafeAreaProvider initialMetrics={metrics}>
          <AuthProvider>{draw()}</AuthProvider>
        </SafeAreaProvider>,
      );
      expect(screen.queryByTestId(`outline-${name.replace(/\s+/g, '-')}`)).toBeNull();
      await late();
      const outline = screen.getByTestId('outline');
      expect(outline.props).toMatchObject({
        accessible: true,
        accessibilityLabel: `Loading ${name}`,
        accessibilityState: { busy: true },
        pointerEvents: 'none',
      });
      // The accents have meanings, and nothing here has any yet.
      // A style is read as it is drawn: a pink edge painted over in grey is grey.
      const tree = JSON.stringify(view.toJSON(), (key, value: unknown) =>
        key === 'style' ? StyleSheet.flatten(value as never) : value,
      );
      for (const accent of ['#FF7ABF', '#74E4DF', '#962D4F', '#F2B66D', '#FF8F8F']) {
        expect(tree).not.toContain(accent);
      }
      const drawing = tree.split(name).join('').split(name.replace(/\s+/g, '-')).join('');
      expect(trees.get(drawing)).toBeUndefined();
      trees.set(drawing, page);
    },
  );
});

describe('the outline part', () => {
  const said = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  beforeEach(() => said.mockClear());

  it('never shows for a quick answer', async () => {
    const view = await render(
      <Outline name="quick">
        <Line />
      </Outline>,
    );
    await act(async () => jest.advanceTimersByTimeAsync(OUTLINE_AFTER_MS - 1));
    expect(screen.queryByTestId('outline-quick')).toBeNull();
    await view.rerender(<></>);
    await late();
    expect(said).not.toHaveBeenCalled();
  });

  it('is heard once however many blocks it has, and again when the screen is there', async () => {
    const view = await render(
      <>
        <Outline name="your cards">
          <Line />
          <Line />
        </Outline>
        <Outline name="your cards" quiet>
          <Line />
        </Outline>
      </>,
    );
    await late();
    expect(said.mock.calls).toEqual([['Loading your cards']]);
    await view.rerender(<></>);
    await act(async () => jest.advanceTimersByTimeAsync(200));
    expect(said.mock.calls).toEqual([['Loading your cards'], ['Your cards loaded']]);
  });

  it('goes on without a blink when another outline of the same screen follows it', async () => {
    const view = await render(
      <Outline key="a" name="your page">
        <Line />
      </Outline>,
    );
    await late();
    await view.rerender(
      <Outline key="b" name="your page">
        <Line />
      </Outline>,
    );
    expect(screen.getByTestId('outline-your-page')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(500));
    expect(said.mock.calls).toEqual([['Loading your page']]);
  });

  it('says nothing when the person has left', async () => {
    const gone = outlineShown('somewhere', () => false);
    gone();
    await act(async () => jest.advanceTimersByTimeAsync(500));
    expect(said.mock.calls).toEqual([['Loading somewhere']]);
  });
});
