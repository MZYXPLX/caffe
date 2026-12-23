// What loads lands where its outline was (18.7): each screen is opened on a first, slow read, and the
// boxes it and its outline share are laid out as on a phone 360 wide, at the usual text size and at
// 200%, and compared. The outlines use the screens' own style objects, so a box is found by its style.
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { act, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { OUTLINE_AFTER_MS } from '../src/components/outlines/parts';
import { OUTLINE_PAIRS, outlineLabel } from '../src/data/sim/boards/outlines';
import { SLOW_ANSWER_MS } from '../src/data/sim/connection';
import { AuthProvider } from '../src/lib/auth';
import { drawnWith, find, layOut, type Box, type Json, type Phone } from '../testing/layout';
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
    { initialUrl: `${path}?${new URLSearchParams([...query]).toString()}` },
  );
  await act(async () => jest.advanceTimersByTimeAsync(OUTLINE_AFTER_MS + 200));
  expect(screen.getByTestId('outline')).toBeOnTheScreen();
  const before = layOut(tree(), phone);
  await act(async () => jest.advanceTimersByTimeAsync(SLOW_ANSWER_MS * 2));
  expect(screen.queryByTestId('outline')).toBeNull();
  return [before, layOut(tree(), phone)];
}

const TEXT_ONLY = new Set(['Text', 'TextInput']);
const boxes = (all: Box[], style: object) =>
  drawnWith(all, style).filter(({ node }) => !TEXT_ONLY.has(node.type));
const at = ({ x, y, width, height }: Box) =>
  `${Math.round(width)} x ${Math.round(height)} at ${Math.round(x)}, ${Math.round(y)}`;

/** Every box both have that is not as wide or as high in the one as in the other. */
function differences([before, after]: [Box[], Box[]]): string[] {
  return shared.flatMap(([name, style]) => {
    if (Object.keys(StyleSheet.flatten(style as never)).length === 0) return [];
    const [outline, loaded] = [boxes(before, style), boxes(after, style)];
    return outline.slice(0, loaded.length).flatMap((box, i) => {
      const real = loaded[i]!;
      const same =
        Math.abs(box.x - real.x) <= 1 &&
        Math.abs(box.width - real.width) <= 1 &&
        Math.abs(box.height - real.height) <= 1;
      return same ? [] : [`${name} ${i + 1}: ${at(box)} -> ${at(real)}`];
    });
  });
}

const cases = MAIN.flatMap((page) =>
  OUTLINE_PAIRS[page]!.flatMap((pair) =>
    [1, 2].map((fontScale) => ({ page, fontScale, name: pair.name, label: outlineLabel(pair) })),
  ),
);

afterEach(() => jest.useRealTimers());

it.each(cases)('$name lands in its outline, text at $fontScale', async (one) => {
  mockPhone.fontScale = one.fontScale;
  const pages = await both(one.page, one.label, { ...mockPhone, fontScale: one.fontScale });
  expect(differences(pages)).toEqual([]);
});
