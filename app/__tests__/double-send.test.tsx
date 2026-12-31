// A button that sends something, tapped twice quickly: while the first is on its way the second does
// nothing, so nobody sees an error or two answers. Each page is the real one; the server's answer is
// held back. And what the phone opens over the app (photos, the share sheet, a web page) opens once.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as WebBrowser from 'expo-web-browser';
import { Share, Text } from 'react-native';

import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import ReportMessageScreen from '../src/app/chats/report/[message]';
import EventScreen from '../src/app/communities/event/[id]';
import PayScreen from '../src/app/communities/pay/[id]';
import ReportCommunityScreen from '../src/app/communities/report';
import HangoutScreen from '../src/app/hangouts/[id]';
import ReportReviewScreen from '../src/app/report-review/[id]';
import WriteReviewScreen from '../src/app/write-review/[id]';
import { openLegal } from '../src/components/LegalLine';
import { trackScreen } from '../src/components/states';
import { chatsData, communitiesData, hangoutsData, paymentsData, reviewsData } from '../src/data';
import { COMING_MS, openedOnce, openShare } from '../src/lib/overTheApp';
import { pickPhoto } from '../src/lib/pickPhoto';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/proofPicture', () => ({
  proofPicture: jest.fn(async () => new Uint8Array(1)),
}));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn', userId: 'ayesha', phone: '923000000000' }),
  useAuthIfAny: () => null,
}));
jest.setTimeout(60_000);

const app = {
  _layout: () => <Stack screenLayout={trackScreen} screenOptions={{ headerShown: false }} />,
  index: () => <Text>Start</Text>,
  '(tabs)/communities/[id]/index': CommunityScreen,
  'communities/event/[id]': EventScreen,
  'communities/pay/[id]': PayScreen,
  'communities/report': ReportCommunityScreen,
  'hangouts/[id]/index': HangoutScreen,
  'chats/report/[message]': ReportMessageScreen,
  'report-review/[id]': ReportReviewScreen,
  'write-review/[id]': WriteReviewScreen,
};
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
const tap = (testID: string) => fireEvent.press(screen.getAllByTestId(testID).at(-1)!);

afterEach(() => jest.restoreAllMocks());

describe('sent once', () => {
  test.each([
    ['joining a community', '12.3 Community page', ['join'], [communitiesData, 'join']],
    ['following a community', '12.3 Community page', ['follow'], [communitiesData, 'follow']],
    ['going to an event', '12.6 Event page', ['event-button'], [communitiesData, 'rsvp']],
    ['asking to join a hangout', '21.6 Hangout page', ['hangout-ask'], [hangoutsData, 'ask']],
    ['a report', '12.11 Report a community or event', ['report-send'], [communitiesData, 'report']],
    ['a report of a message', '7.20 Report a message', ['report-send'], [chatsData, 'report']],
    [
      'the picture of a payment',
      'P2 Your payment, a place held',
      ['pay-pick', 'pay-send'],
      [paymentsData, 'sendProof'],
    ],
    [
      'a review',
      '8.11 Write a review',
      ['overall-star-4', 'review-post', 'review-terms-accept'],
      [reviewsData, 'postReview'],
    ],
  ] as const)('%s', async (_, board, buttons, [source, name]) => {
    if (name === 'sendProof')
      jest
        .mocked(launchImageLibraryAsync)
        .mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///a.png' }] } as never);
    await show(board);
    const sent = jest
      .spyOn(source() as never, name as never)
      .mockImplementation((() => new Promise(() => {})) as never);
    for (const before of buttons.slice(0, -1)) {
      await tap(before);
      await settle();
    }
    const button = buttons.at(-1)!;
    await tap(button);
    // A button that has gone with its sheet cannot be tapped again.
    const again = async () => void (screen.queryAllByTestId(button).length && (await tap(button)));
    await again();
    await settle();
    await again();
    expect(sent).toHaveBeenCalledTimes(1);
  });

  test('hiding a reviewer, and it can be tried again when it did not get there', async () => {
    await show('8.13 Report sent');
    const hide = jest.spyOn(reviewsData(), 'hideAuthorOf');
    let fail = (_: Error) => {};
    hide.mockImplementationOnce(() => new Promise((_, no) => (fail = no)));
    hide.mockResolvedValueOnce({ ok: true } as never);
    await tap('report-hide');
    await tap('report-hide');
    expect(hide).toHaveBeenCalledTimes(1);
    await act(async () => fail(new Error('no answer')));
    await tap('report-hide');
    await settle();
    expect(hide).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('report-hide')).toBeNull();
  });
});

describe('opened over the app once', () => {
  beforeEach(() => jest.useFakeTimers());
  const later = (ms: number) => jest.advanceTimersByTime(ms);

  test('the photos: the second tap is as if they were closed, and they open again after', async () => {
    const open = jest.mocked(launchImageLibraryAsync);
    open.mockClear();
    let pick = (_: never) => {};
    open.mockImplementationOnce(() => new Promise((done) => (pick = done as never)));
    const first = pickPhoto();
    expect(await pickPhoto()).toBeNull();
    pick({ canceled: false, assets: [{ uri: 'file:///a.png', width: 1, height: 2 }] } as never);
    expect(await first).toEqual({ uri: 'file:///a.png', width: 1, height: 2 });
    expect(open).toHaveBeenCalledTimes(1);
    await pickPhoto();
    expect(open).toHaveBeenCalledTimes(2);
  });

  test('the share sheet and a web page, which say they are open before they are', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await openShare({ message: 'One' });
    await openShare({ message: 'One' });
    expect(share).toHaveBeenCalledTimes(1);
    await openShare({ message: 'Two' });
    later(COMING_MS);
    await openShare({ message: 'Two' });
    expect(share).toHaveBeenCalledTimes(3);
    const page = jest.mocked(WebBrowser.openBrowserAsync);
    page.mockClear();
    await Promise.all([openLegal('terms'), openLegal('terms'), openLegal('privacy')]);
    expect(page).toHaveBeenCalledTimes(2);
  });

  test('never stuck: after an error at once, and without any answer after a while', async () => {
    const open = jest.fn<Promise<string>, []>().mockRejectedValueOnce(new Error('no'));
    const opens = openedOnce(open, 'closed');
    await expect(opens()).rejects.toThrow('no');
    open.mockImplementation(() => new Promise(() => {}));
    void opens();
    expect(await opens()).toBe('closed');
    later(5000);
    void opens();
    expect(open).toHaveBeenCalledTimes(3);
  });
});
