// What loads lands where its outline was (18.7): each screen is opened on a first, slow read, and the
// boxes it and its outline share are laid out as on a phone 360 wide, at the usual text size and at
// 200%, and compared. The outlines use the screens' own style objects, so a box is found by its style.
// How many lines a name takes and how many rows there are is up to the data, and not compared: every
// text is laid out on one line, and a box with more or fewer of the same rows only by its width.
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { OUTLINE_AFTER_MS } from '../src/components/outlines/parts';
import { GROVE } from '../src/data/sim/boards/kit';
import { OUTLINE_PAIRS, outlineLabel } from '../src/data/sim/boards/outlines';
import { SLOW_ANSWER_MS } from '../src/data/sim/connection';
import { AuthProvider } from '../src/lib/auth';
import { find, layOut, wears, type Box, type Json, type Phone } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
const mockPhone = { width: 360, height: 780, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

const SRC = join(__dirname, '../src');
const files = (dir: string): string[] =>
  readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? files(path) : /\.tsx$/.test(entry.name) ? [path] : [];
  });
/** Every style a screen shares, by its name: "components/wallet/WalletList cards". */
const shared: [string, object][] = [...files('app'), ...files('components')]
  .filter((file) => /^export const styles/m.test(readFileSync(join(SRC, file), 'utf8')))
  .flatMap((file) =>
    Object.entries(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require(`../src/${file}`) as { styles: Record<string, object> }).styles,
    ).map(([name, style]): [string, object] => [`${file.replace('.tsx', '')} ${name}`, style]),
  );

const MAIN = [
  '(tabs)/index',
  '(tabs)/explore/index',
  '(tabs)/explore/list',
  '(tabs)/explore/cafe/[id]',
  '(tabs)/explore/reviews/[id]',
  '(tabs)/wallet/index',
  '(tabs)/wallet/[cafe]/index',
  '(tabs)/wallet/[cafe]/reward',
  'check-in',
  '(tabs)/communities/index',
  '(tabs)/communities/[id]/index',
  'communities/event/[id]',
  '(tabs)/leaderboard/index',
  '(tabs)/leaderboard/challenge/[id]',
  'profile',
  'notifications',
  'person/[id]/index',
  'owner/[cafeId]/index',
];

/** The board opens this one through the map; here it is opened by itself. */
const BY_ITSELF: Record<string, string> = {
  '(tabs)/explore/cafe/[id]': `/explore/cafe/${GROVE}`,
};

const tree = () => find(screen.toJSON() as unknown as Json, 'page')!;

/** The page while it loads, and once it has: both laid out. */
async function both(page: string, label: string, phone: Phone): Promise<[Box[], Box[]]> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Page = (require(`../src/app/${page}`) as { default: ComponentType }).default;
  const route = await openBoard(label);
  const query = new Map(Object.entries(route.params ?? {}));
  const path = route.pathname.replace(/\[(\w+)\]/g, (_, name: string) => {
    const value = query.get(name)!;
    query.delete(name);
    return value;
  });
  jest.useFakeTimers();
  await renderRouter(
    {
      _layout: () => (
        <AuthProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </AuthProvider>
      ),
      [page]: () => (
        <View testID="page" style={{ flex: 1 }}>
          <Page />
        </View>
      ),
    },
    { initialUrl: BY_ITSELF[page] ?? `${path}?${new URLSearchParams([...query]).toString()}` },
  );
  const map = screen.queryByTestId('map-area');
  if (map) {
    const layout = { width: phone.width, height: 560 };
    await fireEvent(map, 'layout', { nativeEvent: { layout } });
  }
  await act(async () => jest.advanceTimersByTimeAsync(OUTLINE_AFTER_MS + 200));
  expect(screen.getByTestId('outline')).toBeOnTheScreen();
  const before = layOut(tree(), phone);
  await act(async () => jest.advanceTimersByTimeAsync(SLOW_ANSWER_MS * 2));
  expect(screen.queryByTestId('outline')).toBeNull();
  return [before, layOut(tree(), phone)];
}

const TEXT_ONLY = new Set(['Text', 'TextInput']);
/** How far off a guess at how wide some words are may put what stands beside them. */
const WORDS = 12;

/** The shared boxes by the name of their style, each with the names of those inside it. */
function named(all: Box[]) {
  const holds = all.map(() => [] as string[]);
  const found = new Map<string, { box: Box; inside: string[] }[]>();
  all.forEach((box, i) => {
    if (TEXT_ONLY.has(box.node.type)) return;
    for (const [name, style] of shared) {
      if (Object.keys(StyleSheet.flatten(style as never)).length === 0) continue;
      if (!wears(box.node.props.style, style)) continue;
      found.set(name, [...(found.get(name) ?? []), { box, inside: holds[i]! }]);
      for (let up = box.parent; up >= 0; up = all[up]!.parent) holds[up]!.push(name);
    }
  });
  return found;
}

const at = ({ x, y, width, height }: Box) =>
  `${Math.round(width)} x ${Math.round(height)} at ${Math.round(x)}, ${Math.round(y)}`;

/** The same parts, but not as many of each: a list with more rows, a card with a second line. */
function countsDiffer(one: string[], other: string[]) {
  const kinds = [...new Set(one)].sort().join();
  return one.length !== other.length && kinds === [...new Set(other)].sort().join();
}

/** Every box both have that is not as wide or as high in the one as in the other. */
function differences([before, after]: [Box[], Box[]], fontScale: number): string[] {
  const [outline, loaded] = [named(before), named(after)];
  const far = WORDS * fontScale;
  return [...outline].flatMap(([name, boxes]) =>
    boxes.slice(0, loaded.get(name)?.length ?? 0).flatMap(({ box, inside }, i) => {
      const real = loaded.get(name)![i]!;
      const same =
        Math.abs(box.x - real.box.x) <= far &&
        Math.abs(box.width - real.box.width) <= far &&
        (countsDiffer(inside, real.inside) || Math.abs(box.height - real.box.height) <= 1);
      return same ? [] : [`${name} ${i + 1}: ${at(box)} -> ${at(real.box)}`];
    }),
  );
}

const cases = MAIN.flatMap((page) =>
  OUTLINE_PAIRS[page]!.flatMap((pair) =>
    [1, 2].map((fontScale) => ({ page, fontScale, name: pair.name, label: outlineLabel(pair) })),
  ),
);

afterEach(() => jest.useRealTimers());

it.each(cases)('$name lands in its outline, text at $fontScale', async (one) => {
  mockPhone.fontScale = one.fontScale;
  const pages = await both(one.page, one.label, {
    ...mockPhone,
    fontScale: one.fontScale,
    oneLine: true,
  });
  expect(differences(pages, one.fontScale)).toEqual([]);
});
