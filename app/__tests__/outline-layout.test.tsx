// What loads lands where its outline was (18.7): each screen is opened on a first, slow read, and the
// boxes it and its outline share are laid out as on a phone 360 wide, at the usual text size and at
// 200%, and compared. The outlines use the screens' own style objects, so a box is found by its style.
// How many lines a name takes and how many rows there are is up to the data, and not compared: every
// text is laid out on one line, and a box with more or fewer of the same rows only by its width. Only
// the first screen counts: nobody sees the rest move. The Leaderboard's pages are hidden
// (lib/leaderboardShown): outline-layout-leaderboard.test runs this file for them.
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
import { LEADERBOARD_SHOWN } from '../src/lib/firstVersion';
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
  '(tabs)/home',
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
  '(tabs)/hangouts',
  'hangouts/[id]/index',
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
  await act(async () => jest.advanceTimersByTimeAsync(SLOW_ANSWER_MS * 4));
  expect(screen.queryByTestId('outline')).toBeNull();
  return [before, layOut(tree(), phone)];
}

const TEXT_ONLY = new Set(['Text', 'TextInput']);
/** How far off a guess at how wide some words are may put what stands beside them. */
const WORDS = 12;

/** Boxes as high as what the data has to say. Where they start and how wide they are still counts. */
const HIGH_AS_DATA = new Map<string, string>(
  Object.entries({
    'components/wallet/WalletList cards': 'one can say when its reward ends',
    'components/wallet/WalletList card': 'one can say when its reward ends',
    'components/wallet/WalletList bottom': 'what it gives goes under the cups when it is long',
    'components/wallet/RewardReady section': 'a café can add a note about its reward',
    'components/wallet/RewardReady content': 'as the section',
    'components/cafe/ReviewBlock box': 'tags, the words and a reply of the café are all optional',
    'components/cafe/ReviewBlock bordered': 'as the box',
    'components/communities/CommunityPageView card': 'the café can give a perk',
    'components/communities/CommunityPageView placesRow': 'the café can give a perk',
    'components/communities/CommunityPageView placesStack': 'the café can give a perk',
    'components/season/ChallengeView steps': 'as many as the challenge asks for',
    'components/season/ChallengeView box': 'as its steps',
    'components/season/parts content': 'as the challenge in it',
    'components/hangouts/HangoutRow words':
      'a long title takes a line more, and one for women says so',
    'components/hangouts/HangoutRow row': 'as the words in it',
    'components/hangouts/HangoutsTabView group': 'as the rows in it',
    'components/hangouts/HangoutsTabView body': 'as the groups in it',
    'components/people/PersonPageView first': 'the answer under the name is optional',
    'components/people/PersonPageView numbers': 'how many cafés were new is left out without any',
    'components/owner/ManageCafeView bar': 'a bar of the chart: its height is the number',
    'components/owner/ManageCafeView barColumn': 'a bar of the chart: its height is the number',
  }),
);
/** The same, but only with large text. */
const HIGH_WHEN_LARGE = new Map<string, string>(
  Object.entries({
    'components/explore/RankedRows row': 'a long name takes a line more',
    'components/explore/RankedRows words': 'a long name takes a line more',
    'components/explore/RankedRows nameLine': 'a long name takes a line more',
    'components/people/PersonPageView who': 'a long name takes a line more, and the tick another',
    'components/ui/TextField frame': 'only a phone knows how high its text box is',
    'components/ui/TextField wrap': 'as the text box in it',
    'app/profile fields': 'as the text box in it',
  }),
);
/** Parts that only some people or events have: no outline can know, and what is under them moves down. */
const ONLY_SOMETIMES = new Map<string, string>(
  Object.entries({
    'components/communities/EventPageView perk': 'the café gives a perk',
    'components/people/PersonPageView prompt': 'they answered a prompt',
  }),
);
/** Boxes that are not in the same place by themselves. */
const NOT_COMPARED = new Map<string, string>(
  Object.entries({
    'components/FormScreen spacer': 'what is left over at the foot',
    'components/cafe/ReviewsView content': 'its bar is over the outline, and scrolls once loaded',
    'components/home/HomeHeader block': 'the whole outline stands in it, under the real bar',
    'components/season/ChallengeView segment': 'as many as the challenge asks for, sharing the row',
    'components/communities/CommunitiesTabView icons': 'the plus comes only for who may submit one',
    'components/communities/CommunitiesTabView icon': 'as the row of icons',
    'components/hangouts/HangoutsTabView chips': 'the third comes only for a verified woman',
  }),
);
/** Styles that only say "take the rest", "a line above" or how one row looks, with no place of their own. */
const NO_PLACE = / (flex|divider|\w+Rule|unread|dot|yours|cardDone)$/;

/** What shows of a box on the first screen: nobody sees the rest move. */
function onScreen(box: Box, phone: Phone): Box {
  const [left, top] = [Math.max(0, box.x), Math.max(0, box.y)];
  const width = Math.max(0, Math.min(box.x + box.width, phone.width) - left);
  const height = Math.max(0, Math.min(box.y + box.height, phone.height) - top);
  return { ...box, x: left, y: top, width, height };
}

/** The shared boxes by the name of their style, each with the names of those inside it. */
function named(all: Box[], phone: Phone) {
  const holds = all.map(() => [] as string[]);
  const found = new Map<string, { box: Box; high: number; inside: string[] }[]>();
  all.forEach((box, i) => {
    if (TEXT_ONLY.has(box.node.type)) return;
    const shown = onScreen(box, phone);
    if (shown.width === 0 || shown.height === 0) return;
    for (const [name, style] of shared) {
      if (NO_PLACE.test(name) || NOT_COMPARED.has(name)) continue;
      if (Object.keys(StyleSheet.flatten(style as never)).length === 0) continue;
      if (!wears(box.node.props.style, style)) continue;
      found.set(name, [
        ...(found.get(name) ?? []),
        { box: shown, high: box.height, inside: holds[i]! },
      ]);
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

/**
 * Every box both have that is not in the same place, or not as wide or as high, in the one as in the
 * other. Where the data decided a height, what comes under it is only compared across the page.
 */
function differences([before, after]: [Box[], Box[]], phone: Phone): string[] {
  const [outline, loaded] = [named(before, phone), named(after, phone)];
  const far = WORDS * phone.fontScale;
  const foot = ({ y, height }: Box) => Math.min(y + height, phone.height);
  const large = phone.fontScale > 1;
  const pairs = [...outline].flatMap(([name, boxes]) =>
    boxes.slice(0, loaded.get(name)?.length ?? 0).map((one, i) => {
      const other = loaded.get(name)![i]!;
      // A line round your own row is a point wider on each side.
      const high = Math.abs(one.high - other.high) <= 2;
      const listed = HIGH_AS_DATA.has(name) || (large && HIGH_WHEN_LARGE.has(name));
      const asData = listed || countsDiffer(one.inside, other.inside);
      // From where on the data has moved things: inside a listed box already, under any other.
      const from = Math.min(...[one.box, other.box].map((b) => (listed ? b.y : foot(b))));
      return { name: `${name} ${i + 1}`, box: one.box, real: other.box, high, asData, from };
    }),
  );
  const moved = pairs.filter(({ high, asData }) => asData && !high).map(({ from }) => from);
  const extra = [...ONLY_SOMETIMES.keys()]
    .filter((name) => !outline.has(name))
    .flatMap((name) => (loaded.get(name) ?? []).map(({ box }) => box.y - 1));
  const sure = Math.min(phone.height, ...moved, ...extra);
  return pairs.flatMap(({ name, box, real, high, asData }) => {
    const same =
      Math.abs(box.x - real.x) <= far &&
      Math.abs(box.width - real.width) <= far &&
      (Math.min(box.y, real.y) > sure ||
        Math.abs(box.y - real.y) <= 4 ||
        // A bar of the chart, or a band over a photo, grows up from its foot.
        (asData && Math.abs(foot(box) - foot(real)) <= 4)) &&
      (high || asData || (foot(box) === phone.height && foot(real) === phone.height));
    return same ? [] : [`${name}: ${at(box)} -> ${at(real)}`];
  });
}

const LEADERBOARD = ['(tabs)/leaderboard/index', '(tabs)/leaderboard/challenge/[id]'];

/** With the Leaderboard on, Home, Profile and a person's page have their parts about it too. */
const cases = (
  LEADERBOARD_SHOWN ? ['(tabs)/home', 'profile', 'person/[id]/index', ...LEADERBOARD] : MAIN
).flatMap((page) =>
  OUTLINE_PAIRS[page]!.flatMap((pair) =>
    [1, 2].map((fontScale) => ({ page, fontScale, name: pair.name, label: outlineLabel(pair) })),
  ),
);

afterEach(() => jest.useRealTimers());

it.each(cases)('$name lands in its outline, text at $fontScale', async (one) => {
  mockPhone.fontScale = one.fontScale;
  const phone = { ...mockPhone, fontScale: one.fontScale, oneLine: true };
  expect(differences(await both(one.page, one.label, phone), phone)).toEqual([]);
});
