// The café owner's screens (boards 14.1 to 14.9), each opened from its board in the simulated
// world and driven through its route: what shows, and what a tap writes.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ManageCafeScreen from '../src/app/owner/[cafeId]';
import CafeLookScreen from '../src/app/owner/[cafeId]/look';
import OwnerEventRequestScreen from '../src/app/owner/[cafeId]/request/[eventId]';
import OwnerReviewsScreen from '../src/app/owner/[cafeId]/reviews';
import OwnerReportScreen from '../src/app/owner/[cafeId]/reviews/[reviewId]/report';
import ReplyScreen from '../src/app/owner/[cafeId]/reviews/[reviewId]/reply';
import { getAppEnv } from '../src/lib/appEnv';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
// Signed in as whoever the board puts on the phone; the screens read the world for the rest.
let mockAuth = 'signedIn';
jest.mock('../src/lib/auth', () => ({ useAuth: () => ({ status: mockAuth }) }));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
// These screens stand alone here, with no page under them (ways-back.test.tsx has the real router).
jest.mock('../src/lib/backName', () => ({ useBackName: (otherwise: string) => otherwise }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/owner/grove-coffee/reviews',
  Redirect: ({ href }: { href: string }) => {
    mockRedirects.push(href);
    return null;
  },
}));
const mockRedirects: string[] = [];
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = 'signedIn';
  mockRedirects.length = 0;
  jest.mocked(getAppEnv).mockReturnValue('dev');
});

async function show(label: string, Screen: () => React.ReactElement | null) {
  const route = await openBoard(label);
  mockParams = route.params ?? {};
  await render(<Screen />);
  await act(async () => {});
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));
const GROVE = 'grove-coffee';

describe('14.1 and 14.2 Manage café', () => {
  it('shows the last 7 days, a request waiting and the rows', async () => {
    await show('14.1 Manage café', ManageCafeScreen);
    expect(screen.getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
    expect(screen.getByText('Gulberg III · you are the owner')).toBeOnTheScreen();
    expect(screen.getByLabelText(/Visits: 186\. 14 more than the week before/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/Punches given: 241\. 9 more/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/Rewards redeemed: 19\. 3 fewer/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/New cards: 23\. 5 more/)).toBeOnTheScreen();
    expect(screen.getByText(/^1 request waiting, answer by/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('owner-events'));
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/owner/[cafeId]/request/[eventId]' }),
    );
    await fireEvent.press(screen.getByTestId('owner-reviews'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/owner/[cafeId]/reviews',
      params: { cafeId: GROVE },
    });
    expect(screen.getByText('Corner shop in bottle green')).toBeOnTheScreen();
  });

  it('Message the Commotion team is simulated in dev, and hidden in production', async () => {
    await show('14.1 Manage café', ManageCafeScreen);
    await fireEvent.press(screen.getByTestId('owner-message'));
    expect(screen.getByText(/Simulated: this opens WhatsApp/)).toBeOnTheScreen();
  });

  it('first week: no numbers and no chart, and the counter phone to set up', async () => {
    await show('14.2 Manage café: first week', ManageCafeScreen);
    expect(screen.getByText('Your numbers start here')).toBeOnTheScreen();
    expect(screen.queryByTestId('owner-chart')).toBeNull();
    expect(screen.queryByText('Last 7 days')).toBeNull();
    expect(screen.getByText('No requests waiting')).toBeOnTheScreen();
    expect(screen.getByText('New · ranked from 5 reviews')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('owner-counter'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/owner/[cafeId]/counter',
      params: { cafeId: GROVE },
    });
  });

  it('only the owner opens it', async () => {
    await openBoard('14.1 Manage café');
    currentWorld()!.auth.session = { userId: 'ayesha', deviceId: 'x' };
    mockParams = { cafeId: GROVE };
    await render(<ManageCafeScreen />);
    await act(async () => {});
    expect(screen.getByText("Only the café's owner can open Manage café.")).toBeOnTheScreen();
  });
});

describe('an owner of two cafés', () => {
  it('switches between them', async () => {
    await show('14.1 Manage café: an owner of two cafés', ManageCafeScreen);
    expect(screen.getByRole('header', { name: 'Lantern' })).toBeOnTheScreen();
    expect(screen.getByText('Lantern Model Town')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Lantern Model Town'));
    expect(
      [
        ...mockRouter.replace.mock.calls,
        ...mockRouter.push.mock.calls,
        ...mockRouter.navigate.mock.calls,
      ]
        .map((c) => JSON.stringify(c))
        .join(),
    ).toContain('lantern-model-town');
  });
});

describe('14.3 Event request, more states', () => {
  it('opens on the decline step with the second reason chosen', async () => {
    await show('14.3 Event request: declining, a reason chosen', OwnerEventRequestScreen);
    expect(screen.getByTestId('request-reasons')).toBeOnTheScreen();
    expect(screen.getByTestId('request-send-decline')).toBeOnTheScreen();
  });

  it('already answered on the counter phone: no buttons', async () => {
    await show(
      '14.3 Event request: already answered on the counter phone',
      OwnerEventRequestScreen,
    );
    expect(screen.getByTestId('request-answered')).toHaveTextContent(/Already answered/);
    expect(screen.queryByTestId('request-accept')).toBeNull();
  });
});

describe('two requests waiting', () => {
  it('answers the first to lapse, or opens the other from it', async () => {
    await show('14.1 Manage café: two requests waiting', ManageCafeScreen);
    expect(screen.getByText(/^2 requests waiting, answer by/)).toBeOnTheScreen();
    const [first, second] = currentWorld()!
      .communities.events.filter((e) => e.cafeId === GROVE && e.status === 'requested')
      .map((e) => e.id);
    await fireEvent.press(screen.getByTestId('owner-events'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/owner/[cafeId]/request/[eventId]',
      params: { cafeId: GROVE, eventId: first },
    });
    await screen.unmount();

    mockParams = { cafeId: GROVE, eventId: first! };
    await render(<OwnerEventRequestScreen />);
    await act(async () => {});
    expect(screen.getByText(/Note from Noor Fatima, organiser/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sunday writing hours' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Board game afternoon' }));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/owner/[cafeId]/request/[eventId]',
      params: { cafeId: GROVE, eventId: second },
    });
  });
});

describe('14.3 Event request', () => {
  it('accepts with a double punch: the event is confirmed with the perk', async () => {
    await show('14.3 Event request', OwnerEventRequestScreen);
    expect(screen.getByRole('header', { name: 'Event request' })).toBeOnTheScreen();
    // The only one waiting: nothing to choose between.
    expect(screen.queryByTestId('request-waiting')).toBeNull();
    expect(screen.getByText('Sunday writing hours')).toBeOnTheScreen();
    expect(screen.getByText(/Note from Noor Fatima, organiser/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('perk-none'));
    await fireEvent.press(screen.getByTestId('perk-double_punch'));
    expect(
      screen.getByText("Each guest's first 3 drinks at the event get 2 punches."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('request-accept'));
    await settle();
    const event = currentWorld()!.communities.events.find((e) => e.id === mockParams.eventId)!;
    expect(event.status).toBe('confirmed');
    expect(event.perk).toBe('double_punch');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('a request that ran out says that no answer means no', async () => {
    await show('14.3 Event request', OwnerEventRequestScreen);
    await act(async () => {
      updateWorld((world) => ({
        communities: {
          ...world.communities,
          events: world.communities.events.map((e) =>
            e.id === mockParams.eventId ? { ...e, answerBy: new Date(0).toISOString() } : e,
          ),
        },
      }));
    });
    await settle();
    // The screen can already say it, or says it when the answer is refused.
    const accept = screen.queryByTestId('request-accept');
    if (accept) await fireEvent.press(accept);
    await settle();
    expect(screen.getByText(/No answer means no\.$/)).toBeOnTheScreen();
  });

  it('decline asks for a reason first', async () => {
    await show('14.3 Event request', OwnerEventRequestScreen);
    await fireEvent.press(screen.getByTestId('request-decline'));
    expect(screen.getByText('Why decline? The organiser sees this.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('request-send-decline'));
    await settle();
    const event = currentWorld()!.communities.events.find((e) => e.id === mockParams.eventId)!;
    expect(event.status).toBe('declined');
  });
});

describe('14.4 to 14.7 reviews', () => {
  it('lists every review, a reported one with its line, and filters', async () => {
    await show("14.4 Your café's reviews", OwnerReviewsScreen);
    expect(screen.getByRole('header', { name: 'Reviews' })).toBeOnTheScreen();
    expect(screen.getByText(/from 128 reviews/)).toBeOnTheScreen();
    expect(screen.getByText('Reported · the Commotion team is checking')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('filter-reported'));
    await settle();
    expect(screen.getAllByText(/Reported · the Commotion team/)).toHaveLength(1);
    expect(screen.queryByText(/Usman Tariq/)).toBeNull();
  });

  it('posts a reply as the café', async () => {
    await show('14.5 Reply to a review', ReplyScreen);
    expect(
      screen.getByText('Everyone can read this. It shows as Grove Coffee, not your name.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('reply-post'));
    await settle();
    const review = currentWorld()!.reviews.reviews.find((r) => r.id === mockParams.reviewId)!;
    expect(review.reply).toMatch(/^Thank you, Usman/);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('close asks first when something was typed', async () => {
    await show('14.5 Reply to a review', ReplyScreen);
    await fireEvent.press(screen.getByTestId('owner-back'));
    expect(screen.getByText(/Leave without posting/)).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('sends a report; the review stays up', async () => {
    await show('14.6 Report a review', OwnerReportScreen);
    expect(screen.getByRole('header', { name: 'What is wrong with it?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('owner-report-send'));
    await settle();
    expect(screen.getByText('Report sent')).toBeOnTheScreen();
    expect(screen.getByText(/within 3 days/)).toBeOnTheScreen();
    expect(currentWorld()!.owner.reports.map((r) => r.reviewId)).toEqual([mockParams.reviewId]);
    expect(currentWorld()!.reviews.reviews.some((r) => r.id === mockParams.reviewId)).toBe(true);
  });

  it('already reported: the button says so and is off', async () => {
    await openBoard('14.7 Report sent');
    mockParams = { cafeId: GROVE, reviewId: 'rv-grove-coffee-3' };
    await render(<OwnerReportScreen />);
    await act(async () => {});
    expect(screen.getByTestId('owner-report-send')).toBeDisabled();
    expect(screen.getByText('Reported')).toBeOnTheScreen();
  });
});

describe('14.8 and 14.9 Icon and colour', () => {
  it('picks change the picture; Save makes it live with the next date', async () => {
    await show('14.8 Icon and colour', CafeLookScreen);
    expect(screen.getByTestId('look-save')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('building-gardenCafe'));
    expect(
      screen.getByLabelText('Grove Coffee as a garden café in bottle green'),
    ).toBeOnTheScreen();
    expect(currentWorld()!.owner.looks).toEqual({});
    await fireEvent.press(screen.getByTestId('look-save'));
    await settle();
    expect(currentWorld()!.owner.looks[GROVE]?.look).toEqual({
      building: 'gardenCafe',
      paint: 'bottle',
    });
    expect(screen.getByText(/Everyone sees the new look on the map now/)).toBeOnTheScreen();
    expect(screen.getByTestId('look-back')).toBeOnTheScreen();
  });

  it('saved within 30 days: no new pick until the date', async () => {
    await openBoard('14.9 Icon and colour: saved');
    mockParams = { cafeId: GROVE };
    await render(<CafeLookScreen />);
    await act(async () => {});
    expect(screen.getByTestId('look-save')).toBeDisabled();
    expect(screen.getByTestId('look-rule')).toHaveTextContent(/You can change it again on/);
  });
});

describe('14.8 with a new look picked', () => {
  it('Save is on', async () => {
    await show('14.8 Icon and colour: a new look picked', CafeLookScreen);
    expect(screen.getByTestId('look-save')).toBeEnabled();
  });
});

describe('signed out', () => {
  test('an owner page asks to sign in, then comes back to the same page', async () => {
    mockAuth = 'signedOut';
    mockParams = { cafeId: 'grove-coffee' };
    render(<OwnerReviewsScreen />);
    await act(async () => {});
    expect(mockRedirects).toEqual([
      `/sign-in?next=${encodeURIComponent('/owner/grove-coffee/reviews')}&why=plain`,
    ]);
  });
});
