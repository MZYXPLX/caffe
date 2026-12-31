// The smallest phone, 360 by 640, with the largest text: people's pages, the friend code and its camera.
// What a screen is for shows at once, and a page that goes on under its buttons says so.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import MyFriendCodeScreen from '../src/app/friends/code';
import ScanFriendScreen from '../src/app/friends/scan';
import PersonScreen from '../src/app/person/[id]';
import ReportScreen from '../src/app/person/[id]/report';
import VerifyScreen from '../src/app/verify';
import { fitWords } from '../src/components/people/fitWords';
import { find, layOut, type Box, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const SMALL = { width: 360, height: 640, scale: 2, fontScale: 2 };
const USUAL = { width: 390, height: 844, scale: 2, fontScale: 1 };
const mockPhone = { ...SMALL };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn', userId: 'ayesha', phone: '923000000000' }),
  useAuthIfAny: () => null,
}));

jest.setTimeout(30_000);
beforeEach(() => Object.assign(mockPhone, SMALL));

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  index: () => null,
  'person/[id]/index': PersonScreen,
  'person/[id]/report': ReportScreen,
  'friends/code': MyFriendCodeScreen,
  'friends/scan': ScanFriendScreen,
  verify: VerifyScreen,
};

const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function show(label: string) {
  const { pathname, params } = await openBoard(label);
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) =>
    encodeURIComponent(params![key]!),
  );
  await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(params)}` });
  await settle();
}
/** Where the parts of the screen with this test id land on the phone. */
function lay(testID: string) {
  const boxes = layOut(find(screen.toJSON() as unknown as Json, testID)!, mockPhone);
  const words = (box: Box) => (box.node.children ?? []).filter((one) => typeof one === 'string');
  return {
    at: (id: string) => boxes.find((box) => box.node.props.testID === id)!,
    said: (text: string) => boxes.find((box) => words(box).join('') === text)!,
  };
}
const foot = (box: Box) => box.y + box.height;

describe('a page of a person', () => {
  it.each([
    ['7.15 Person page, from Requests', 1],
    ['7.15 Person page, from Requests', 2],
    ['7.15 Person page, your hangout is full', 1],
    ['7.15 Person page, your hangout is full', 2],
  ])('shows the whole name over Accept and Decline: %s, text at %s', async (board, fontScale) => {
    Object.assign(mockPhone, { fontScale });
    await show(board);
    const { at, said } = lay('person-page');
    expect(foot(said('Farooq'))).toBeLessThanOrEqual(at('ask-bar').y);
    // The photo gives the room, not the name, as far as a head stays whole in it.
    const photo = at('page-picture');
    expect(photo.height).toBeGreaterThanOrEqual(0.62 * photo.width);
    const written = StyleSheet.flatten(said('Farooq').node.props.style as TextStyle);
    const larger = fontScale === 2 && !board.includes('full');
    expect(written?.fontSize).toBeGreaterThanOrEqual(larger ? 60 : 40);
  });

  it.each([1, 2])('shows all of the line of the tick, text at %s', async (fontScale) => {
    Object.assign(mockPhone, { fontScale });
    await show('7.16 Person page, the tick tapped');
    const { at } = lay('person-page');
    expect(foot(at('tick-line'))).toBeLessThanOrEqual(SMALL.height - 24);
    // Under the polaroid where there is room, or else over the foot of the photo.
    if (fontScale === 1) expect(at('tick-line').y).toBe(foot(at('page-photo')) + 30);
    else expect(foot(at('tick-line'))).toBe(foot(at('page-picture')) - 8);
  });

  it('lies on a usual phone as it is drawn', async () => {
    Object.assign(mockPhone, USUAL);
    await show('7.12 Person page');
    const { at } = lay('person-page');
    expect(at('page-photo')).toMatchObject({ x: 21, y: 60, width: 348, height: 474 });
    expect(at('page-picture')).toMatchObject({ x: 39, y: 78, width: 312, height: 340 });
  });
});

describe('what stays at the bottom', () => {
  type Host = ReturnType<typeof screen.getByTestId>;
  const scroller = (view: Host): Host | null => {
    if (view.type === 'RCTScrollView') return view;
    for (const child of view.children) {
      const found = typeof child === 'string' ? null : scroller(child);
      if (found) return found;
    }
    return null;
  };
  const scrolls = async (needs: number, room: number) => {
    const page = scroller(screen.getByTestId('person-report'))!;
    await fireEvent(page, 'layout', { nativeEvent: { layout: { height: room } } });
    await fireEvent(page, 'contentSizeChange', 360, needs);
  };
  const line = () => screen.queryByTestId('foot-line');

  it('has a line over it while the page goes on under it', async () => {
    await show('7.20 Report a person or a photo');
    expect(line()).toBeNull();
    await scrolls(900, 520);
    expect(line()).toBeOnTheScreen();
    await scrolls(500, 520);
    expect(line()).toBeNull();
  });

  it('has none on a usual phone, as on the boards', async () => {
    Object.assign(mockPhone, USUAL);
    await show('7.20 Report a person or a photo');
    await scrolls(900, 720);
    expect(line()).toBeNull();
  });
});

describe('the friend code and its camera', () => {
  it('shows all of the code over the button, and the rest of the words under it', async () => {
    await show('7.43 Your friend code');
    const { at, said } = lay('friend-code-screen');
    const code = at('friend-qr');
    expect(foot(code)).toBeLessThanOrEqual(at('friend-code-scan').y - 12);
    expect(said('Let a friend scan this').y).toBeLessThan(code.y);
    expect(
      said('You become friends at once. No app yet? The code shows where to get it.').y,
    ).toBeGreaterThan(foot(code));
  });

  it('says why it needs the camera before anything else', async () => {
    await show('7.44 Scan, the camera refused');
    const { said, at } = lay('friend-scan-off');
    expect(said('The camera is off for Commotion').y).toBeLessThan(120);
    expect(at('friend-scan-mine')).toBeTruthy();
  });
});

describe('the verification', () => {
  it('leaves the picture its room: only the one button stays at the bottom', async () => {
    await show('V3 The picture in its square');
    const { at } = lay('verify-picture-step');
    expect(at('verify-use-picture').y).toBeGreaterThan(SMALL.height - 120);
    expect(at('verify-choose-picture').y).toBeGreaterThan(SMALL.height);
  });

  it.each([
    [360, 640],
    [375, 667],
    [360, 740],
    [390, 844],
    [412, 892],
  ])('shows all of the picture at the usual text size, on %i by %i', async (width, height) => {
    Object.assign(mockPhone, { width, height, fontScale: 1 });
    await show('V3 The picture in its square');
    const { at } = lay('verify-picture-step');
    const picture = at('photo-frame');
    const use = at('verify-use-picture');
    const other = at('verify-take-picture');
    expect(foot(picture)).toBeLessThanOrEqual(use.y - 12);
    expect(picture.width).toBeGreaterThan(width - 48);
    // The other two buttons stay at the bottom where all of it fits over them too, as on the board.
    if (height > 800) expect(other.y).toBeGreaterThan(foot(use));
    else expect(other.y).toBeGreaterThan(foot(picture));
  });

  it('says what is wrong right under your own picture', async () => {
    await show('V7 The video, no face or poor light');
    // It says so once there has been no face for a while.
    await settle(5000);
    const { at } = lay('verify-video');
    expect(at('verify-frame').height).toBe(200);
    expect(at('verify-hint').y).toBeLessThan(at('verify-record').y - 80);
  });
});

describe('a long name', () => {
  it('leaves the button under it on the screen at the usual text size, and the prints their size on a usual phone', async () => {
    mockPhone.fontScale = 1;
    await show('7.45 You are friends now, long names');
    // With the phone's own bars, 24 each, over and under it.
    expect(foot(lay('friend-added').at('add-friends'))).toBeLessThanOrEqual(SMALL.height - 48);
    Object.assign(mockPhone, USUAL);
    await show('7.45 You are friends now, long names');
    expect(lay('friend-added').at('friend-prints').width).toBe(316);
  });

  it('gets smaller only where its longest word does not fit', () => {
    // As wide as the letters are, not as many as they are: an m is three times an i.
    expect(fitWords('Muhammad Khan', 328, 42, 2).most * 42 * 5.59).toBeLessThanOrEqual(328);
    expect(fitWords('Muhammad Khan', 350, 46, 2)).toMatchObject({ fontSize: 46 });
    expect(fitWords('Omar is your friend now', 328, 34, 1.5)).toEqual({ fontSize: 34, most: 1.5 });
    expect(fitWords('Muhammad-Abdullah', 328, 34, 1.5).fontSize).toBeLessThan(34);
    expect(fitWords('Muhammad-\u200bAbdullah', 328, 34, 1.5)).toEqual({ fontSize: 34, most: 1.5 });
  });
});
