// The screens of paid events (D127): boards P1 to P20 through their real screens, each with its words,
// and laid out at 360 px wide with the text at 100% and at 200%.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { View } from 'react-native';

import CafePageScreen from '../src/app/(tabs)/explore/cafe/[id]';
import EventScreen from '../src/app/communities/event/[id]';
import PayScreen from '../src/app/communities/pay/[id]';
import OrganiserEventsScreen from '../src/app/organiser/[communityId]';
import ManageEventScreen from '../src/app/organiser/[communityId]/event/[eventId]';
import EventPaymentsScreen from '../src/app/organiser/[communityId]/event/[eventId]/payments';
import EventPriceScreen from '../src/app/organiser/[communityId]/event/[eventId]/price';
import PostEventScreen from '../src/app/organiser/[communityId]/post';
import { communitiesData, paymentsData } from '../src/data';
import { playSignedOut, skipAhead } from '../src/data/sim/actions';
import { answerAsOrganisers } from '../src/data/sim/paymentSource';
import { simSource } from '../src/data/sim/source';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { WORDS_REFUSED } from '../src/lib/pageRefusal';
import { proofPicture } from '../src/lib/proofPicture';
import { find, layOut, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/proofPicture', () => ({ proofPicture: jest.fn() }));
let mockSignedOut = false;
jest.mock('../src/lib/auth', () => ({
  ...jest.requireActual<object>('../src/lib/auth'),
  useAuthIfAny: () => ({ status: mockSignedOut ? 'signedOut' : 'signedIn' }),
}));
const mockPhone = { width: 360, height: 780, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const SWAP = 'book-swap';
const JPEG = { uri: 'data:image/jpeg;base64,AA==', bytes: new Uint8Array([255, 216]) };
const settle = () => act(async () => new Promise((done) => setTimeout(done, 60)));
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
type Screen = () => React.ReactElement | null;
async function show(label: string, Page: Screen) {
  mockParams = (await openBoard(label)).params ?? {};
  await render(
    <View testID="page">
      <Page />
    </View>,
  );
  await settle();
}
const picks = (uri: string) =>
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri, width: 1080, height: 2400 }],
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockSignedOut = false;
  mockPhone.fontScale = 1;
  jest.mocked(proofPicture).mockResolvedValue(JPEG);
});

const BOARDS: [label: string, page: Screen, says: RegExp][] = [
  ['P1 Event page with a price', EventScreen, /^Rs 500 for a place$/],
  ['P2 Your payment, a place held', PayScreen, /^Your place is held$/],
  ['P3 Your payment, walking in', PayScreen, /^Your place is held$/],
  ['P4 Your payment, the organisers are looking', PayScreen, /^The organisers are looking$/],
  ['P5 Your payment, not received', PayScreen, /You can send one more screenshot/],
  ['P6 Your payment, received', PayScreen, /^The organisers say it arrived$/],
  ['P7 Your payment, not received twice', PayScreen, /^The amount is wrong\.$/],
  ['P8 Your payment, time ran out', PayScreen, /^Your time ran out$/],
  ['P9 Cancel a paid place', PayScreen, /^Cancel and lose your place\?$/],
  ['P10 Your payment, event cancelled', PayScreen, /^The organisers owe you a refund$/],
  [
    'P11 Your payment, refunded by the organisers',
    PayScreen,
    /^The organisers say you were refunded$/,
  ],
  ['P12 Event page, a place held', EventScreen, /^Your place is held$/],
  [
    'P12 Event page, the organisers are looking',
    EventScreen,
    /^The organisers are looking at your payment$/,
  ],
  ['P13 Event page, no new paid places', EventScreen, /cannot take payments right now/],
  ['P14 Post an event, its price', PostEventScreen, /^When somebody cancels$/],
  ['P15 Manage an event with payments', ManageEventScreen, /^1 payment to look at$/],
  ['P16 The price of an event', EventPriceScreen, /^Save the price$/],
  ['P17 The price, not switched on', EventPriceScreen, /^Our team switches on prices/],
  ['P18 Payments', EventPaymentsScreen, /^To look at$/],
  ['P19 Payments, event cancelled', EventPaymentsScreen, /^Refunds to make$/],
  ['P20 Payments, a deleted account', EventPaymentsScreen, /^A deleted account$/],
];

describe('every state', () => {
  it.each(BOARDS)('%s', async (label, Page, says) => {
    await show(label, Page);
    expect(screen.getAllByText(says)[0]).toBeOnTheScreen();
    // Nothing on the screen is Commotion's word on money.
    expect(screen.queryByText(/Commotion (received|refunded|guarantees|returns)/)).toBeNull();
  });

  it.each(BOARDS.flatMap(([label, page]) => [1, 2].map((scale) => [label, scale, page] as const)))(
    '%s fits 360 px with the text at %s',
    async (label, scale, Page) => {
      mockPhone.fontScale = scale;
      await show(label, Page);
      const page = find(screen.toJSON() as unknown as Json, 'page')!;
      for (const box of layOut(page, mockPhone)) {
        if (box.node.type !== 'Text' && box.node.type !== 'TextInput') continue;
        expect(box.x).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(360.5);
      }
    },
  );
});

describe('the person', () => {
  it('reads the price and the rule, and goes to pay with a place held', async () => {
    await show('P1 Event page with a price', EventScreen);
    expect(
      screen.getByText('Full refund if you cancel at least 24 hours before the start.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/a place is held for up to 24 hours/)).toBeOnTheScreen();
    // The account is only for a person who takes a place.
    expect(screen.queryByText(/03000000000/)).toBeNull();
    await fireEvent.press(screen.getByText('Going, Rs 500'));
    await settle();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/pay/[id]',
      params: { id: SWAP },
    });
    expect(screen.getByText('Pay for your place')).toBeOnTheScreen();
  });

  it('copies the number, and sends the picture they chose', async () => {
    await show('P2 Your payment, a place held', PayScreen);
    await press('copy-number');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('03000000000');
    expect(screen.getByText('Copied')).toBeOnTheScreen();
    // Closed without a picture: nothing changes.
    await press('pay-pick');
    expect(screen.queryByTestId('pay-send')).toBeNull();
    picks('file:///screenshot.png');
    await press('pay-pick');
    expect(screen.getByTestId('picked')).toBeOnTheScreen();
    await press('pay-send');
    expect(proofPicture).toHaveBeenCalledWith('file:///screenshot.png');
    expect(screen.getByTestId('pay-sent')).toBeOnTheScreen();
    expect(screen.queryByTestId('pay-details')).toBeNull();
    await act(() => answerAsOrganisers(true));
    await settle();
    expect(screen.getByTestId('pay-received')).toBeOnTheScreen();
  });

  it('is told when a picture cannot be read, and keeps their time', async () => {
    await show('P2 Your payment, a place held', PayScreen);
    jest.mocked(proofPicture).mockRejectedValueOnce(new Error('no'));
    picks('file:///broken');
    await press('pay-pick');
    await press('pay-send');
    expect(screen.getByText(/This picture could not be read/)).toBeOnTheScreen();
    expect(screen.getByTestId('pay-holding')).toBeOnTheScreen();
  });

  it('sees the place go back while they look', async () => {
    await show('P3 Your payment, walking in', PayScreen);
    await act(() => skipAhead(10 * 60_000));
    await settle();
    expect(screen.getByTestId('pay-lapsed')).toBeOnTheScreen();
    expect(screen.queryByTestId('pay-pick')).toBeNull();
  });

  it('reads the rule before a paid place is given up', async () => {
    await show('P9 Cancel a paid place', PayScreen);
    expect(screen.getByTestId('pay-cancel-words')).toHaveTextContent(/owe you Rs 500/);
    await press('pay-cancel-yes');
    expect(screen.getByTestId('pay-cancelled')).toBeOnTheScreen();
    expect(screen.getByText('The organisers owe you a refund')).toBeOnTheScreen();
  });

  it('cancels a paid place from the event only through that rule', async () => {
    await openBoard('P6 Your payment, received');
    mockParams = { id: SWAP };
    await render(<EventScreen />);
    await settle();
    await fireEvent.press(screen.getByText('Cancel my place'));
    await settle();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/pay/[id]',
      params: { id: SWAP, cancel: '1' },
    });
    expect(screen.getByText("You're going")).toBeOnTheScreen();
  });

  it('says if a refund came or not', async () => {
    await show('P11 Your payment, refunded by the organisers', PayScreen);
    await press('refund-missing');
    await press('problem-send');
    expect(screen.getByText('Our team has it')).toBeOnTheScreen();
    await press('report-payment-close');
    expect(screen.getByText('You told us the refund did not come')).toBeOnTheScreen();
    await press('refund-arrived');
    expect(screen.getByText('You said the refund arrived')).toBeOnTheScreen();
  });

  it('comes back to the payment after signing in', async () => {
    mockSignedOut = true;
    await show('P2 Your payment, a place held', PayScreen);
    await act(playSignedOut);
    await settle();
    await fireEvent.press(screen.getByText('Sign in'));
    expect(mockRouter.push).toHaveBeenCalledWith(
      `/sign-in?next=${encodeURIComponent(`/communities/pay/${SWAP}`)}`,
    );
  });

  it('reads the price on the event before walking in from the café’s page', async () => {
    await openBoard('A10 Café page, walk in');
    updateWorld(({ payments, communities }) => ({
      payments: {
        ...payments,
        allowed: ['p:zara'],
        prices: [
          {
            eventId: 'margin-notes',
            rs: 300,
            refundRule: 'none',
            refundText: '',
            details: {
              method: 'jazzcash',
              bank: null,
              name: 'Zara Example',
              number: '03000000000',
            },
            setBy: 'p:zara',
            setAt: communities.startedAt,
          },
        ],
      },
    }));
    mockParams = { id: 'juniper' };
    await render(<CafePageScreen />);
    await settle();
    await press('walk-in-button-margin-notes');
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ id: 'margin-notes' }) }),
    );
    expect(currentWorld()!.payments.payments).toEqual([]);
  });
});

describe('the organisers', () => {
  const waiting = () => currentWorld()!.payments.payments.find((p) => p.state === 'sent')!.id;

  it('look at a picture, and are asked before "Received" is written down', async () => {
    await show('P18 Payments', EventPaymentsScreen);
    const id = waiting();
    await press(`received-${id}`);
    expect(currentWorld()!.payments.payments.find((p) => p.id === id)!.state).toBe('sent');
    await press('received-yes');
    expect(currentWorld()!.payments.payments.find((p) => p.id === id)!.state).toBe('received');
    expect(screen.queryByTestId('payments-look')).toBeNull();
  });

  it('read from 30 minutes before the start that the place stays, of a guest without a name too', async () => {
    await show('P18 Payments', EventPaymentsScreen);
    const id = waiting();
    const { userId, eventId } = currentWorld()!.payments.payments.find((p) => p.id === id)!;
    const event = currentWorld()!.communities.events.find((e) => e.id === eventId)!;
    const me = currentWorld()!.auth.session!.userId;
    await act(async () => {
      updateWorld(({ pages }) => ({
        pages: { ...pages, blocks: [...pages.blocks, { by: userId!, id: me }] },
      }));
      await skipAhead(Date.parse(event.startsAt) - simSource.now().getTime() - 29 * 60_000);
    });
    await settle();
    const row = within(screen.getByTestId(`payment-${id}`));
    expect(row.getByText('Guest with a ticket')).toBeOnTheScreen();
    await press(`received-${id}`);
    expect(screen.getByText(/the payment from this person\./)).toBeOnTheScreen();
    await press('received-no');
    await press(`not-received-${id}`);
    expect(screen.getByTestId('not-received-next')).toHaveTextContent(
      'From 30 minutes before the start their place does not change.',
    );
  });

  it('give a reason for "Not received", and a note for "Something else"', async () => {
    await show('P18 Payments', EventPaymentsScreen);
    const id = waiting();
    await press(`not-received-${id}`);
    expect(screen.getByTestId('not-received-next')).toHaveTextContent(/one more screenshot/);
    await press('not-received-yes');
    expect(currentWorld()!.payments.payments.find((p) => p.id === id)!.state).toBe('sent');
    await press('reason-other');
    await fireEvent.changeText(screen.getByTestId('reason-note'), 'Half of it came.');
    await press('not-received-yes');
    expect(currentWorld()!.payments.payments.find((p) => p.id === id)).toMatchObject({
      state: 'again',
      answers: [{ received: false, reason: 'other', note: 'Half of it came.' }],
    });
  });

  it('say that a refund was sent, one person at a time', async () => {
    await show('P19 Payments, event cancelled', EventPaymentsScreen);
    const owed = () =>
      currentWorld()!.payments.payments.filter((p) => p.refund?.state === 'owed').length;
    const before = owed();
    const first = currentWorld()!.payments.payments.find(
      (p) => p.refund?.state === 'owed' && p.state !== 'sent',
    )!;
    await press(`refunded-${first.id}`);
    await press('refunded-yes');
    expect(owed()).toBe(before - 1);
  });

  it('see the payment of somebody who deleted their account', async () => {
    await show('P20 Payments, a deleted account', EventPaymentsScreen);
    expect(screen.getAllByText('A deleted account').length).toBeGreaterThan(1);
    expect(screen.getAllByText('The picture cannot be shown').length).toBeGreaterThan(0);
    expect(screen.queryByText(/null|undefined/)).toBeNull();
  });

  it('see what waits in Your events and on the event', async () => {
    await openBoard('P15 Manage an event with payments');
    mockParams = { communityId: 'margin-notes' };
    await render(<OrganiserEventsScreen />);
    await settle();
    expect(screen.getByText('1 payment to look at')).toBeOnTheScreen();
    await screen.unmount();
    await show('P15 Manage an event with payments', ManageEventScreen);
    await press('manage-payments');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]/event/[eventId]/payments',
      params: { communityId: 'margin-notes', eventId: SWAP },
    });
    // Cancelling says who is owed, and goes on to the list.
    await press('manage-cancel');
    expect(screen.getByTestId('cancel-refunds')).toHaveTextContent(/^2 people sent you/);
  });

  it('change the price, and are told which field is wrong', async () => {
    await show('P16 The price of an event', EventPriceScreen);
    await fireEvent.changeText(screen.getByTestId('price-rs'), '50');
    await press('price-save');
    expect(screen.getByText('A whole number from Rs 100 to Rs 25,000.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('price-rs'), '1,500');
    await press('refund-rule-none');
    await press('price-save');
    expect(mockRouter.back).toHaveBeenCalled();
    expect(currentWorld()!.payments.prices).toMatchObject([
      { eventId: SWAP, rs: 1500, refundRule: 'none' },
    ]);
  });

  it('are told when a word is not allowed, about refunds and in a note', async () => {
    const no = { ok: false as const, reason: 'words' };
    await show('P16 The price of an event', EventPriceScreen);
    jest.spyOn(paymentsData(), 'setPrice').mockResolvedValueOnce(no);
    await press('price-save');
    expect(screen.getByText(WORDS_REFUSED)).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    await screen.unmount();
    await show('P18 Payments', EventPaymentsScreen);
    await press(`not-received-${waiting()}`);
    await press('reason-wrong_amount');
    jest.spyOn(paymentsData(), 'answer').mockResolvedValueOnce(no);
    await press('not-received-yes');
    expect(screen.getByText(WORDS_REFUSED)).toBeOnTheScreen();
    // The question stays open, with what they wrote.
    expect(screen.getByTestId('reason-note')).toBeOnTheScreen();
  });

  it('set the price before the event goes out, and both go in one', async () => {
    await show('P14 Post an event, its price', PostEventScreen);
    // Not filled in yet: it says what is missing, and stays.
    await press('price-use');
    expect(screen.getByTestId('price-problem')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('price-rs'), '800');
    await fireEvent.changeText(screen.getByTestId('pay-name'), 'Zara Example');
    await fireEvent.changeText(screen.getByTestId('pay-number'), '+92 300 0000000');
    await press('price-use');
    expect(screen.getByTestId('post-price-value')).toHaveTextContent('Rs 800');
    await fireEvent.changeText(screen.getByTestId('post-title'), 'Quiet hour');
    const alone = jest.spyOn(paymentsData(), 'setPrice');
    const post = jest.spyOn(communitiesData(), 'post');
    await press('post-send');
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]![0].price).toMatchObject({
      rs: 800,
      details: { method: 'jazzcash', bank: null, name: 'Zara Example', number: '03000000000' },
    });
    expect(alone).not.toHaveBeenCalled();
    const made = currentWorld()!.communities.events.find((e) => e.title === 'Quiet hour')!;
    expect(currentWorld()!.payments.prices).toContainEqual(
      expect.objectContaining({ eventId: made.id, rs: 800 }),
    );
  });

  it('are told when the price is refused, and nothing went out', async () => {
    await show('P14 Post an event, its price', PostEventScreen);
    await fireEvent.changeText(screen.getByTestId('price-rs'), '800');
    await fireEvent.changeText(screen.getByTestId('pay-name'), 'Zara Example');
    await fireEvent.changeText(screen.getByTestId('pay-number'), '03000000000');
    await press('price-use');
    await fireEvent.changeText(screen.getByTestId('post-title'), 'Quiet hour');
    jest
      .spyOn(communitiesData(), 'post')
      .mockResolvedValueOnce({ ok: false, reason: 'not_approved' });
    await press('post-send');
    expect(screen.getByTestId('post-error')).toHaveTextContent(
      /^The price was refused, so nothing was posted\./,
    );
    // The form keeps all of it, the price too.
    expect(screen.getByTestId('post-title').props.value).toBe('Quiet hour');
    await press('post-price');
    expect(screen.getByTestId('price-rs').props.value).toBe('800');
    expect(screen.getByTestId('pay-number').props.value).toBe('03000000000');
    await press('price-none');
    expect(screen.getByTestId('post-price-value')).toHaveTextContent('Free');
  });
});
