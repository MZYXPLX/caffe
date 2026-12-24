// The person page and your own page (7.12 to 7.32), and the steps for meeting people safely
// (D117), through the real router on the simulated world.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import PersonScreen from '../src/app/person/[id]';
import ReportScreen from '../src/app/person/[id]/report';
import BlockedScreen from '../src/app/profile/blocked';
import YourPageScreen from '../src/app/profile/page';
import AnswerScreen from '../src/app/profile/page/answer';
import EditScreen from '../src/app/profile/page/edit';
import PhotoScreen from '../src/app/profile/page/photo';
import PromptScreen from '../src/app/profile/page/prompt';
import { moved, placeAfter } from '../src/components/people/PhotoGrid';
import { peopleData } from '../src/data';
import { AYESHA, OMAR_PAGE } from '../src/data/invented';
import { MINE } from '../src/data/sim/boards/hangouts';
import { SIM_MEETING_TERMS } from '../src/data/sim/rules/pages';
import { currentWorld } from '../src/data/sim/store';
import { ENOUGH_FOR_TODAY } from '../src/lib/dayLimit';
import { forgetPageChanges } from '../src/lib/pageChanges';
import { keepPicked } from '../src/lib/pickPhoto';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn', userId: 'ayesha', phone: '923000000000' }),
  useAuthIfAny: () => null,
}));
jest.mock('../src/lib/cropPhoto', () => ({
  cropPhoto: jest.fn(async () => ({ uri: 'data:image/jpeg;base64,AA==', bytes: null })),
}));

jest.setTimeout(30_000);

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  index: () => <Text>Home screen</Text>,
  'person/[id]/index': PersonScreen,
  'person/[id]/report': ReportScreen,
  'profile/index': () => <Text>Profile screen</Text>,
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
const pages = () => currentWorld()!.pages;
const mine = () => pages().pages[AYESHA.id]!;
const pick = (photo: { width: number; height: number }) =>
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'file:///yours.jpg', ...photo }],
  } as never);

beforeEach(() => {
  forgetPageChanges();
  keepPicked(null);
});

describe("somebody's page", () => {
  it('shows their page, and never a phone number', async () => {
    await show('7.12 Person page');
    expect(screen.getByLabelText('Omar Farooq')).toBeOnTheScreen();
    expect(screen.getByLabelText('1,240 XP this season, rank: #31 in Lahore')).toBeOnTheScreen();
    expect(screen.getByText('You are both in Margin Notes')).toBeOnTheScreen();
    expect(screen.getByLabelText('On Commotion since: June 2026')).toBeOnTheScreen();
    expect(screen.getByLabelText('Photo 6 of 6, placeholder')).toBeOnTheScreen();
    expect(screen.queryByText(/\+92/)).toBeNull();
  });

  it('leaves out what was not added, and shows initials with no photo', async () => {
    await show('7.13 Person page, little added');
    expect(screen.queryByTestId('page-tick')).toBeNull();
    expect(screen.queryByText('Communities')).toBeNull();
    expect(screen.getByText('Not ranked yet')).toBeOnTheScreen();
    await show('7.14 Person page, no photo');
    expect(screen.getByText('MI', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('says what the tick means for four seconds', async () => {
    await show('7.12 Person page');
    await tap('page-tick');
    expect(screen.getByText('A barista has scanned Omar at a partner café')).toBeOnTheScreen();
    await settle(4000);
    expect(screen.queryByTestId('tick-line')).toBeNull();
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
  });

  it('answers a request from the page', async () => {
    await show('7.15 Person page, your hangout is full');
    expect(screen.getByTestId('ask-accept')).toBeDisabled();
    await show('7.15 Person page, request withdrawn');
    expect(screen.getByText('Omar is not waiting for an answer any more')).toBeOnTheScreen();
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
    expect(pages().blocks).toEqual([]);
    await tap('block-confirm');
    expect(pages().blocks).toEqual([{ by: AYESHA.id, id: OMAR_PAGE }]);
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
    await tap('which-photo-3');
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
});

describe('your own page', () => {
  it('offers what is left to add, and asks for the terms before a photo', async () => {
    await show('7.27 Your page, first visit');
    expect(screen.getByTestId('to-add-prompt')).toBeOnTheScreen();
    pick({ width: 1200, height: 1600 });
    await tap('to-add-photo');
    expect(screen.getByText('Before you meet people')).toBeOnTheScreen();
    // No box: the line at the button is the confirmation (D120).
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText(/you confirm that you are 18 or over/)).toBeOnTheScreen();
    await tap('meeting-terms-accept');
    expect(Object.values(pages().terms)).toEqual([SIM_MEETING_TERMS]);
    expect(screen.getByTestId('photo-frame')).toBeOnTheScreen();
    await tap('photo-use');
    expect(screen.queryByTestId('to-add-photo')).toBeNull();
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
    await tap('remove-photo-1');
    expect(mine().photos.filter((p) => !p.gone)).toHaveLength(2);
    await tap('undo');
    expect(mine().photos.filter((p) => !p.gone)).toHaveLength(3);
    await fireEvent(screen.getByTestId('edit-photo-1'), 'accessibilityAction', {
      nativeEvent: { actionName: 'later' },
    });
    await settle();
    expect(mine().photos.map((p) => p.id.slice(-1))).toEqual(['2', '1', '3']);
    await tap('audience-hangouts');
    expect(mine().audience).toBe('hangouts');
  });

  it('takes the ways to add away when the page is full', async () => {
    await show('7.23 Edit your page, nothing left to add');
    expect(screen.queryByTestId('photo-add')).toBeNull();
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

it('works out where a dragged photo lands', () => {
  const tile = { width: 100, height: 125 };
  expect(placeAfter(0, 110, 0, tile, 6)).toBe(1);
  expect(placeAfter(0, 220, 135, tile, 6)).toBe(5);
  expect(placeAfter(4, -900, -900, tile, 6)).toBe(0);
  expect(placeAfter(0, 220, 300, tile, 4)).toBe(3);
  expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
});
