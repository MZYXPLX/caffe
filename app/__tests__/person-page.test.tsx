// The person page and your own page (7.12 to 7.34), and the steps for meeting people safely
// (D117), through the real router on the simulated world.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import PersonScreen from '../src/app/person/[id]';
import ReportScreen from '../src/app/person/[id]/report';
import BlockedScreen from '../src/app/profile/blocked';
import YourPageScreen from '../src/app/profile/page';
import AnswerScreen from '../src/app/profile/page/answer';
import EditScreen from '../src/app/profile/page/edit';
import PhotoScreen from '../src/app/profile/page/photo';
import PromptScreen from '../src/app/profile/page/prompt';
import { ownFace } from '../src/components/friends/parts';
import { nearestReward } from '../src/components/people/OwnPageParts';
import { nameLook } from '../src/components/people/BigPrint';
import { moved, placeAfter } from '../src/components/people/PhotoGrid';
import { peopleData, type OpenPage, type PagePhoto, type WalletCard } from '../src/data';
import { AYESHA, OMAR_PAGE } from '../src/data/invented';
import { MINE } from '../src/data/sim/boards/hangouts';
import { SIM_MEETING_TERMS } from '../src/data/sim/rules/pages';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { ENOUGH_FOR_TODAY } from '../src/lib/dayLimit';
import { forgetPageChanges } from '../src/lib/pageChanges';
import { keepPicked } from '../src/lib/pickPhoto';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
let mockStatus: 'signedIn' | 'signedOut' | 'loading' = 'signedIn';
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: mockStatus, userId: 'ayesha', phone: '923000000000' }),
  useAuthIfAny: () => null,
}));
jest.mock('../src/lib/cropPhoto', () => ({
  cropPhoto: jest.fn(async () => ({ uri: 'data:image/jpeg;base64,AA==', bytes: null })),
}));

const mockPhone = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

jest.setTimeout(30_000);

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  index: () => <Text>Home screen</Text>,
  home: () => <Text>Home screen</Text>,
  'person/[id]/index': PersonScreen,
  'person/[id]/report': ReportScreen,
  'profile/index': () => <Text>Settings screen</Text>,
  'profile/blocked': BlockedScreen,
  'profile/page/index': YourPageScreen,
  'profile/page/edit': EditScreen,
  'profile/page/prompt': PromptScreen,
  'profile/page/answer': AnswerScreen,
  'profile/page/photo': PhotoScreen,
  'communities/[id]/index': () => <Text>Community</Text>,
  'communities/[id]/settings': () => <Text>Settings</Text>,
};

// The router's test library runs on fake timers.
const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function show(label: string) {
  const { pathname, params } = await openBoard(label);
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) =>
    encodeURIComponent(params![key]!),
  );
  await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(params)}` });
  await settle();
}
async function tap(testID: string) {
  // The screen on top: the ones under it stay mounted.
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
/** A finger that goes across a pile, or down an opened photo. */
async function swipe(id: string, translationX: number, translationY = 0) {
  const pan = createGestureController(id);
  // How far along it is. As on a phone, the first update says that nothing has moved yet.
  const at = (part: number) => ({
    translationX: translationX * part,
    translationY: translationY * part,
    absoluteX: 200 + Math.sign(translationX) * 8 + translationX * part,
    absoluteY: 400 + Math.sign(translationY) * 8 + translationY * part,
    velocityX: 0,
    velocityY: 0,
  });
  await act(async () => {
    pan.begin({ ...at(0), absoluteX: 200, absoluteY: 400 });
    pan.activate(at(0));
    pan.update(at(0));
    pan.update(at(1));
    pan.end(at(1));
  });
  await settle();
}
/** Everything around a view, up to the piles: what each is, how it looks and where it is among others. */
function around(testID: string) {
  const path: unknown[] = [];
  let view = screen.getByTestId(testID);
  while (view.props.testID !== 'photo-grid') {
    const parent = view.parent!;
    const { style, collapsable } = parent.props;
    path.push([parent.type, StyleSheet.flatten(style), collapsable, parent.children.indexOf(view)]);
    view = parent;
  }
  return path;
}
/** The photos in a pile of your page, by the last figure of their ids. */
const inPile = (pile: string) =>
  mine()
    .photos.filter((p) => p.pile === pile && !p.gone)
    .map((p) => p.id.slice(-1));
const pages = () => currentWorld()!.pages;
/** The person on the phone has not been checked by the team. */
const notVerified = () =>
  updateWorld(({ verification }) => {
    const { [AYESHA.id]: _, ...people } = verification.people;
    return { verification: { ...verification, people } };
  });
const mine = () => pages().pages[AYESHA.id]!;
const pick = (photo: { width: number; height: number }) =>
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'file:///yours.jpg', ...photo }],
  } as never);

beforeEach(() => {
  mockStatus = 'signedIn';
  forgetPageChanges();
  keepPicked(null);
  Object.assign(mockPhone, { width: 390, height: 844, fontScale: 1 });
  // An opened photo grows out of where its pile is on the screen.
  jest
    .requireActual<{ default: { measureInWindow: jest.Mock } }>(
      '@react-native/jest-preset/jest/MockNativeMethods',
    )
    .default.measureInWindow.mockImplementation((at: (...box: number[]) => void) =>
      at(120, 400, 240, 290),
    );
});

describe("somebody's page", () => {
  it('shows their page, and never a phone number', async () => {
    await show('7.12 Person page');
    expect(screen.getByLabelText('Omar Farooq')).toBeOnTheScreen();
    expect(screen.getByLabelText('Gulberg, Lahore, since June 2026')).toBeOnTheScreen();
    expect(screen.getByText('Gulberg, Lahore')).toBeOnTheScreen();
    expect(screen.getByText('Since Jun 2026')).toBeOnTheScreen();
    expect(screen.getByLabelText('71 visits')).toBeOnTheScreen();
    expect(screen.getByLabelText('11 cafés, 4 new this month')).toBeOnTheScreen();
    expect(screen.getByLabelText('14 events, hosted 6 of them')).toBeOnTheScreen();
    expect(screen.getByLabelText('9 hangouts, hosted 7 of them')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Margin Notes\. .*You are in it too\. 8 events$/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/\+92|XP|season|\brank/i)).toBeNull();
    // What only its owner sees.
    expect(screen.queryByText('Only you')).toBeNull();
    expect(screen.queryByText('Add a photo')).toBeNull();
    expect(screen.queryByTestId('nearest-reward')).toBeNull();
  });

  it('puts one answer under the name, one under Coffee and one under Activities', async () => {
    await show('7.12 Person page');
    const order = screen
      .getAllByTestId(/^(page-prompt-.+|pile-(Coffee|Activities))$/)
      .map((one) => one.props.testID as string);
    expect(order).toEqual([
      'page-prompt-talk_about',
      'pile-Coffee',
      'page-prompt-usual_order',
      'pile-Activities',
      'page-prompt-come_along',
    ]);
  });

  it('leaves out what was not added, and shows initials with no photo', async () => {
    await show('7.13 Person page, little added');
    expect(screen.queryByTestId('page-tick')).toBeNull();
    expect(screen.queryByTestId('page-communities')).toBeNull();
    expect(screen.queryByTestId('pile-Coffee')).toBeNull();
    expect(screen.queryByText(/new this month|hosted/)).toBeNull();
    expect(screen.getByLabelText('0 visits')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 hangout')).toBeOnTheScreen();
    await show('7.14 Person page, no photo');
    expect(screen.getByLabelText('No profile picture')).toBeOnTheScreen();
    expect(screen.getByText('MI', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId(/^pile-(Coffee|Activities)$/)).toBeNull();
  });

  it('swipes a pile round, and springs the only photo back', async () => {
    await show('7.12 Person page');
    const pile = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;
    await swipe('pile-pan-Coffee', 20);
    expect(pile('pile-Coffee')).toMatch(/^Coffee photos, 1 of 3/);
    await swipe('pile-pan-Coffee', -80);
    expect(pile('pile-Coffee')).toMatch(/^Coffee photos, 2 of 3/);
    expect(pile('pile-Activities')).toMatch(/^Activities photos, 1 of 3/);
    await fireEvent(screen.getByTestId('pile-Coffee'), 'accessibilityAction', {
      nativeEvent: { actionName: 'previous' },
    });
    expect(pile('pile-Coffee')).toMatch(/^Coffee photos, 1 of 3/);
    await show('7.12 Person page, one photo in one pile');
    await swipe('pile-pan-Coffee', -200);
    expect(pile('pile-Coffee')).toMatch(/^Coffee photos, 1 of 1/);
    expect(screen.queryByTestId('pile-Activities')).toBeNull();
  });

  it('opens the photo in front, goes on to the next, and puts it back', async () => {
    await show('7.12 Person page');
    await tap('pile-Coffee');
    expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 of 3');
    await swipe('viewer-pan', 120);
    expect(screen.getByTestId('viewer-count')).toHaveTextContent('2 of 3');
    await swipe('viewer-pan', 0, 40);
    expect(screen.getByTestId('photo-viewer')).toBeOnTheScreen();
    await swipe('viewer-pan', 0, 160);
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    // It stays in front in its pile.
    expect(screen.getByTestId('pile-Coffee')).toHaveProp(
      'accessibilityLabel',
      'Coffee photos, 2 of 3, placeholder. Open',
    );
    for (const way of ['viewer-close', 'viewer-outside']) {
      await tap('pile-Activities');
      await tap(way);
      expect(screen.queryByTestId('photo-viewer')).toBeNull();
    }
  });

  it('reports the photo that is open, already picked', async () => {
    await show('7.12 Person page');
    await swipe('pile-pan-Activities', 80);
    await tap('pile-Activities');
    await tap('viewer-report');
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(screen.getByTestId('which-photo-activities-2')).toBeChecked();
    await tap('report-send');
    expect(pages().reports[0]!.target).toEqual({ kind: 'photo', id: `${OMAR_PAGE}-photo-5` });
  });

  it.each([
    { width: 360, height: 640, fontScale: 1 },
    { width: 360, height: 640, fontScale: 2 },
  ])('shows all of it at $width wide, text at $fontScale', async (phone) => {
    Object.assign(mockPhone, phone);
    await show('7.12 Person page');
    expect(screen.getByLabelText('Omar Farooq')).toBeOnTheScreen();
    expect(screen.getByLabelText('11 cafés, 4 new this month')).toBeOnTheScreen();
    await tap('pile-Activities');
    expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 of 3');
  });

  it('shows its one pile under the numbers at 360 wide with the largest text', async () => {
    Object.assign(mockPhone, { width: 360, height: 640, fontScale: 2 });
    await show('7.12 Person page, one photo in one pile');
    const piles = screen.getAllByTestId(/^pile-(Coffee|Activities)$/);
    expect(piles).toHaveLength(1);
    // Both parts keep their numbers, also the one with no photo.
    expect(screen.getByRole('header', { name: 'Coffee' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Activities' })).toBeOnTheScreen();
    expect(screen.getByLabelText(/^\d+ visits?/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^\d+ hangouts?/)).toBeOnTheScreen();
    await tap(piles[0]!.props.testID as string);
    expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 of 1');
    // Nothing of what only the person sees: no black frame and no way to add.
    expect(screen.queryByLabelText(/Add a photo/)).toBeNull();
  });

  it('asks to sign in, and shows nothing of them before that', async () => {
    mockStatus = 'signedOut';
    await show('7.12 Person page');
    expect(screen.getByText('Sign in to see this page')).toBeOnTheScreen();
    expect(screen.getAllByTestId('sign-in-gate')).toHaveLength(1);
    expect(screen.queryByText(/Omar/)).toBeNull();
    for (const id of ['page-photo', 'person-more', 'try-again', 'person-message', 'ask-bar'])
      expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.getByRole('button', { name: 'Back' })).toBeOnTheScreen();
  });

  it('opens for somebody who is not verified', async () => {
    await openBoard('7.12 Person page');
    notVerified();
    await renderRouter(app, { initialUrl: `/person/${OMAR_PAGE}` });
    await settle();
    expect(screen.getByLabelText('Omar Farooq')).toBeOnTheScreen();
    expect(screen.queryByText(/verif/i)).toBeNull();
  });

  it.each([
    ['they blocked', { by: AYESHA.id, id: OMAR_PAGE }],
    ['who blocked them', { by: OMAR_PAGE, id: AYESHA.id }],
  ])('does not open for somebody %s, and never says why', async (_, block) => {
    await openBoard('7.12 Person page');
    updateWorld((now) => ({ pages: { ...now.pages, blocks: [block] } }));
    await renderRouter(app, { initialUrl: `/person/${OMAR_PAGE}` });
    await settle();
    expect(screen.getByText('You cannot open this page')).toBeOnTheScreen();
    expect(screen.queryByText(/Omar|block|hid|private|left/i)).toBeNull();
    for (const id of ['page-photo', 'person-more', 'try-again'])
      expect(screen.queryByTestId(id)).toBeNull();
  });

  it('says what the tick means for four seconds', async () => {
    await show('7.12 Person page');
    await tap('page-tick');
    expect(screen.getByText('A barista has scanned Omar at a café')).toBeOnTheScreen();
    await settle(4000);
    expect(screen.queryByTestId('tick-line')).toBeNull();
  });

  it('starts with the tick tapped, or a photo opened, on their boards', async () => {
    await show('7.16 Person page, the tick tapped');
    // There is time to look at it: it goes with a touch.
    await settle(5000);
    expect(screen.getByTestId('tick-line')).toBeOnTheScreen();
    await show('7.34 Person page, a photo opened');
    expect(screen.getByText('1 of 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('Coffee photo 1 of 3, placeholder')).toBeOnTheScreen();
  });

  it('is closed when private, deleted or without internet', async () => {
    await show('7.18 Person page, private');
    expect(screen.getByText('This page is private')).toBeOnTheScreen();
    expect(screen.queryByTestId('person-more')).toBeNull();
    await show('7.19 Person page, left Commotion');
    expect(screen.getByText('This person has left Commotion')).toBeOnTheScreen();
    await show('7.30 Person page, no internet');
    expect(screen.getByTestId('try-again')).toBeOnTheScreen();
    expect(screen.queryByTestId('my-code')).toBeNull();
    expect(screen.queryByTestId('page-photo')).toBeNull();
  });

  it('answers a request from the page', async () => {
    await show('7.15 Person page, your hangout is full');
    expect(screen.getByTestId('ask-accept')).toBeDisabled();
    await show('7.15 Person page, request withdrawn');
    expect(screen.getByText('Omar withdrew the request')).toBeOnTheScreen();
    expect(screen.queryByTestId('ask-accept')).toBeNull();
    await show('7.15 Person page, from Requests');
    await tap('ask-accept');
    expect(currentWorld()!.hangouts.hangouts.find((h) => h.id === MINE)).toMatchObject({
      guests: [OMAR_PAGE],
      waiting: [],
    });
  });

  it('blocks only after asking once, and undoes it from the list', async () => {
    await show('7.17 Person page, menu');
    await tap('menu-block');
    expect(screen.getByText('Block Omar?')).toBeOnTheScreen();
    // Zara blocked her, which she is not told.
    const hers = () => pages().blocks.filter(({ by }) => by === AYESHA.id);
    expect(hers()).toEqual([]);
    await tap('block-confirm');
    expect(hers()).toEqual([{ by: AYESHA.id, id: OMAR_PAGE }]);
    await show('7.17 People you blocked');
    await tap(`unblock-${OMAR_PAGE}`);
    expect(screen.queryByText('Omar')).toBeNull();
    expect(screen.getByText('Bilal')).toBeOnTheScreen();
  });

  it('says that it is enough for today past the limit, not to try again', async () => {
    const report = jest.spyOn(peopleData(), 'reportPerson');
    const photo = jest.spyOn(peopleData(), 'reportPhoto');
    for (const one of [report, photo]) one.mockResolvedValue({ ok: false, reason: 'day' });
    await show('7.20 Report a person or a photo');
    await tap('report-send');
    expect(screen.getByText(ENOUGH_FOR_TODAY)).toBeOnTheScreen();
    expect(screen.queryByText(/Could not send/)).toBeNull();
    for (const one of [report, photo]) one.mockRestore();
  });

  it('reports a photo, then offers to hide them', async () => {
    await show('7.20 Report a person or a photo');
    await tap('report-photo');
    await tap('which-photo-coffee-3');
    await tap('reason-3');
    await tap('report-send');
    expect(pages().reports[0]).toMatchObject({
      target: { kind: 'photo', id: `${OMAR_PAGE}-photo-3` },
      reason: 'Makes me feel unsafe',
    });
    expect(screen.getByText('Thank you for telling us')).toBeOnTheScreen();
    await tap('report-hide');
    expect(pages().hidden[AYESHA.id]).toEqual([OMAR_PAGE]);
  });

  it('reports a profile picture as the person, and says which photo it is', async () => {
    await show('7.20 Report a person or a photo');
    await tap('report-photo');
    expect(screen.getByTestId('which-picture')).toBeChecked();
    await tap('report-send');
    expect(pages().reports[0]).toMatchObject({
      target: { kind: 'person', id: OMAR_PAGE },
      note: 'The profile picture.',
    });
  });
});

describe('your own page', () => {
  it('puts the words at the end of a row under the others when text is large', async () => {
    const rowOf = (id: string, words: string) => {
      const { flexDirection } = StyleSheet.flatten(
        within(screen.getByTestId(id)).getByText(words).parent?.props.style,
      );
      return flexDirection;
    };
    await show('7.23 Edit your page');
    expect(rowOf('edit-area', 'Change in Settings')).toBe('row');
    Object.assign(mockPhone, { width: 360, height: 640, fontScale: 1.3 });
    await show('7.23 Edit your page');
    expect(rowOf('edit-area', 'Change in Settings')).toBeUndefined();
  });

  it('offers what is left to add, and asks for the terms before a photo', async () => {
    await show('7.27 Your page, first visit');
    for (const row of ['to-add-friend', 'to-add-prompt', 'to-add-community'])
      expect(screen.getByTestId(row)).toBeOnTheScreen();
    pick({ width: 1200, height: 1600 });
    // A black frame of the second pile.
    await tap('pile-Activities');
    expect(screen.getByText('Before you meet people')).toBeOnTheScreen();
    // No box: the line at the button is the confirmation (D120).
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText(/you confirm that you are 18 or over/)).toBeOnTheScreen();
    await tap('meeting-terms-accept');
    expect(Object.values(pages().terms)).toEqual([SIM_MEETING_TERMS]);
    expect(screen.getByTestId('photo-frame')).toBeOnTheScreen();
    expect(screen.getByTestId('photo-pile-activities')).toBeSelected();
    await tap('photo-use');
    expect(screen.getByTestId('pile-Activities')).toHaveProp(
      'accessibilityLabel',
      expect.stringMatching(/^Activities photos, 1 of 1/),
    );
    expect(screen.getByTestId('pile-Coffee')).toHaveProp(
      'accessibilityLabel',
      'Coffee photos. Add a photo',
    );
  });

  it('has the parts only you see, Edit and the gear', async () => {
    await show('7.22 Your page, as others see it');
    expect(screen.getByTestId('profile-friends')).toHaveProp(
      'accessibilityLabel',
      expect.stringMatching(/^Friends\. .*Only you see this$/),
    );
    expect(screen.getByTestId('nearest-reward')).toBeOnTheScreen();
    expect(screen.queryByText(/XP|season|\brank/i)).toBeNull();
    // Nobody reports their own photo.
    await tap('pile-Coffee');
    expect(screen.queryByTestId('viewer-report')).toBeNull();
    await tap('viewer-close');
    await tap('your-page-edit');
    expect(screen.getByTestId('edit-page')).toBeOnTheScreen();
    await show('7.22 Your page, as others see it');
    await tap('your-page-settings');
    expect(screen.getByText('Settings screen')).toBeOnTheScreen();
  });

  it('asks to sign in with nobody signed in: the gear stays, and there is nothing to edit', async () => {
    mockStatus = 'signedOut';
    await show('7.22 Your page, as others see it');
    expect(screen.getByText('Sign in to see your page')).toBeOnTheScreen();
    expect(screen.queryByText(/Ayesha|Only you/)).toBeNull();
    expect(screen.queryByTestId('your-page-edit')).toBeNull();
    await tap('your-page-settings');
    expect(screen.getByText('Settings screen')).toBeOnTheScreen();
  });

  it('is all there for somebody who is not verified', async () => {
    await openBoard('7.22 Your page, as others see it');
    notVerified();
    await renderRouter(app, { initialUrl: '/profile/page' });
    await settle();
    expect(screen.getByLabelText('Ayesha Rana')).toBeOnTheScreen();
    expect(screen.getByTestId('your-page-edit')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-friends')).toBeOnTheScreen();
    // The way to a picture is a row; nothing on the page is closed.
    expect(screen.getByTestId('to-add-picture')).toBeOnTheScreen();
    expect(screen.queryByText(/not verified|Verify to/i)).toBeNull();
  });

  it('shows the kept copy without internet, and says so', async () => {
    await show('7.22 Your page, no internet');
    expect(screen.getByTestId('page-photo')).toBeOnTheScreen();
    expect(screen.getByText(/Showing your page as of/)).toBeOnTheScreen();
  });

  it.each([1, 2])('can be edited at 360 wide, text at %s', async (fontScale) => {
    Object.assign(mockPhone, { width: 360, height: 640, fontScale });
    await show('7.23 Edit your page');
    expect(screen.getByText('Checked by video')).toBeOnTheScreen();
    expect(screen.getByTestId('edit-picture')).toBeOnTheScreen();
    expect(screen.getByTestId('pile-count-coffee')).toHaveTextContent('2 of 3');
    expect(screen.getAllByRole('button', { name: 'Add a photo to Activities' })).toHaveLength(2);
  });

  it('puts a photo in the other pile when its own is full', async () => {
    await show('7.26 Add a photo, Coffee is full');
    expect(screen.getByTestId('photo-pile-coffee')).toBeDisabled();
    expect(screen.getByTestId('photo-pile-activities')).toBeSelected();
    await tap('photo-use');
    await settle();
    expect(inPile('activities')).toHaveLength(2);
    expect(inPile('coffee')).toHaveLength(3);
  });

  it('refuses a photo that is too small', async () => {
    await show('7.26 Add a photo');
    pick({ width: 300, height: 400 });
    await tap('photo-another');
    expect(screen.getByTestId('photo-small')).toBeOnTheScreen();
    expect(screen.getByTestId('photo-use')).toBeDisabled();
  });

  it('removes a photo with Undo, and moves one for a screen reader', async () => {
    await show('7.23 Edit your page');
    await tap('remove-photo-coffee-1');
    expect(inPile('coffee')).toEqual(['2']);
    await tap('undo');
    expect(inPile('coffee')).toEqual(['1', '2']);
    const move = async (id: string, actionName: string) => {
      await fireEvent(screen.getByTestId(id), 'accessibilityAction', {
        nativeEvent: { actionName },
      });
      await settle();
    };
    await move('edit-photo-coffee-1', 'later');
    expect(inPile('coffee')).toEqual(['2', '1']);
    await move('edit-photo-coffee-1', 'other');
    expect([inPile('coffee'), inPile('activities')]).toEqual([['1'], ['3', '2']]);
    await tap('audience-hangouts');
    expect(mine().audience).toBe('hangouts');
  });

  it('takes a photo to the other pile under a finger, and moves nothing around it meanwhile', async () => {
    await show('7.23 Edit your page');
    const layout = (id: string, y: number) =>
      fireEvent(screen.getByTestId(id), 'layout', { nativeEvent: { layout: { y } } });
    await layout('pile-count-coffee', 0);
    await layout('pile-count-activities', 171);
    await layout('photo-row-coffee', 30);
    const hidden = { includeHiddenElements: true };
    // The tile itself is the first step up: it alone may go, into the hand.
    const before = around('edit-photo-coffee-1').slice(1);
    const still = { velocityX: 0, velocityY: 0 };
    const pan = createGestureController(`drag-${mine().photos[0]!.id}`);
    await act(async () => {
      pan.begin({ translationX: 0, translationY: 0, ...still });
      pan.activate({ translationX: 0, translationY: 0, ...still });
      pan.update({ translationX: 10, translationY: 184, ...still });
    });
    await settle(50);
    expect(screen.getByTestId('photo-in-hand', hidden)).toHaveStyle({ left: 0, top: 30 });
    // A zIndex on the pile put its views in anew on the phone, and the drag ended there and then.
    expect(around('edit-photo-coffee-1').slice(1)).toEqual(before);
    expect(inPile('coffee')).toEqual(['1', '2']);
    await act(async () => pan.end({ translationX: 10, translationY: 184, ...still }));
    await settle();
    expect(screen.queryByTestId('photo-in-hand', hidden)).toBeNull();
    expect([inPile('coffee'), inPile('activities')]).toEqual([['2'], ['1', '3']]);
  });

  it('takes the ways to add away when the page is full', async () => {
    await show('7.23 Edit your page, nothing left to add');
    expect(screen.queryByTestId(/^photo-add/)).toBeNull();
    // Nor can one go to the other pile: that is full too.
    expect(screen.getByTestId('edit-photo-coffee-1').props.accessibilityActions).toEqual([
      { name: 'later', label: 'Move later' },
    ]);
    expect(screen.queryByTestId('prompt-add')).toBeNull();
  });

  it('saves an answer, and refuses one with a number', async () => {
    await show('7.24 Pick a prompt');
    expect(screen.getAllByText('Answered')).toHaveLength(2);
    await tap('prompt-ask_me');
    await fireEvent.changeText(screen.getByTestId('answer-text'), 'Call 0300 1234567');
    await tap('answer-save');
    expect(screen.getByTestId('answer-error')).toHaveTextContent(
      'Leave out phone numbers and links',
    );
    await fireEvent.changeText(screen.getByTestId('answer-text'), 'Good parathas');
    await tap('answer-save');
    expect(mine().prompts.at(-1)).toEqual({ key: 'ask_me', answer: 'Good parathas' });
    expect(screen.getByTestId('edit-page')).toBeOnTheScreen();
  });

  it('asks for a photo once', async () => {
    await show('7.28 Add a photo first');
    expect(screen.getByTestId('photo-nudge')).toBeOnTheScreen();
    await tap('nudge-not-now');
    expect(screen.queryByTestId('photo-nudge')).toBeNull();
  });
});

it('uses the approved picture for their own round, never a photo of the page', () => {
  const page = {
    initials: 'AR',
    picture: { uri: 'file:///me.jpg' },
    photos: [{ id: 'one', uri: 'file:///coffee.jpg', pile: 'coffee' }],
  } as unknown as OpenPage;
  expect(ownFace(page)).toEqual({ initials: 'AR', photo: 'file:///me.jpg' });
  expect(ownFace({ ...page, picture: null })).toEqual({ initials: 'AR', photo: null });
});

it('works out where a dragged photo lands, and never in a full pile', () => {
  const grid = { step: 120, apart: 180 };
  const from = { pile: 'coffee', at: 0 } as const;
  const counts = { coffee: 3, activities: 1 };
  expect(placeAfter(from, 110, 20, grid, counts)).toEqual({ pile: 'coffee', at: 1 });
  expect(placeAfter(from, 900, 0, grid, counts)).toEqual({ pile: 'coffee', at: 2 });
  expect(placeAfter(from, -40, 170, grid, counts)).toEqual({ pile: 'activities', at: 0 });
  expect(placeAfter(from, 300, 170, grid, counts)).toEqual({ pile: 'activities', at: 1 });
  expect(placeAfter(from, 0, 170, grid, { coffee: 3, activities: 3 })).toEqual(from);
  // Up from the second pile; down from it there is nothing.
  const low = { pile: 'activities', at: 0 } as const;
  expect(placeAfter(low, 0, -170, grid, { coffee: 1, activities: 1 }).pile).toBe('coffee');
  expect(placeAfter(low, 0, 170, grid, { coffee: 1, activities: 1 })).toEqual(low);

  const photos = [
    ['a', 'coffee'],
    ['b', 'coffee'],
    ['c', 'activities'],
  ].map(([id, pile]) => ({ id, pile, uri: null }) as PagePhoto);
  expect(moved(photos, from, { pile: 'activities', at: 1 })).toEqual({
    coffee: ['b'],
    activities: ['c', 'a'],
  });
  expect(moved(photos, from, from)).toBeNull();
});

it('writes a long name on two lines, and smaller only as far as its longest word needs', () => {
  const tick = 31;
  expect(nameLook('Omar Farooq', 312, false, tick)).toMatchObject({ fontSize: 44, lineHeight: 48 });
  expect(nameLook('Omar Farooq', 288, true, tick)).toMatchObject({ fontSize: 40, lineHeight: 46 });
  expect(nameLook('Fatima Chaudhry', 312, false)).toMatchObject({ fontSize: 36, lineHeight: 42 });
  const long = nameLook('Abdulrahman Chaudhryshahbaz', 288, true);
  expect(long.fontSize).toBeLessThan(36);
  expect(long.fontSize).toBeGreaterThanOrEqual(28);
  expect(long.most).toBeCloseTo(1, 1);
});

it('finds the reward that is nearest, and not one that is ready', () => {
  const card = (id: string, punches: number, slots: number) =>
    ({ brand: { id, cafes: [{ id }] }, punches, slots }) as unknown as WalletCard;
  expect(nearestReward([card('a', 1, 6), card('b', 8, 10), card('c', 6, 6)])?.brand.id).toBe('b');
  expect(nearestReward([])).toBeNull();
});
