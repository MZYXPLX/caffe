// A café without a punch card or a brand, with general hours, as the server gives it since 20270119110000:
// what the app reads, and how each screen shows it (8.14 to 8.16).
import { fireEvent, render, screen } from '@testing-library/react-native';

import { CafePageView } from '../src/components/cafe/CafePageView';
import type { CafeActions } from '../src/components/cafe/useCafeActions';
import { CafeSheet } from '../src/components/cafe/CafeSheet';
import type { BeingHere } from '../src/components/checkIn/useBeingHere';
import { MapCard } from '../src/components/explore/MapCard';
import { RankedRow } from '../src/components/explore/RankedRows';
import type { CafePage, MapCafe } from '../src/data';
import { mapCafeOf, weekOf, type ExploreRow } from '../src/data/live/explore';
import { NOBODY_HERE } from '../src/lib/beingHere';
import { hasCard, hoursLine, hoursStatus } from '../src/lib/cafe';
import { trueAdditions } from '../src/lib/map/additions';
import { focusNote, spokenCafe } from '../src/lib/map/cafes';
import { spokenRow } from '../src/lib/rankedList';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: () => {}, navigate: () => {} }),
  useFocusEffect: () => {},
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

// A phone 390 wide at the normal text size: Jest's own window has the largest one.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const GENERAL = Object.fromEntries(DAYS.map((day) => [day, [['12:00', '00:00']]]));
const at = (hour: number, minute = 0) => hour * 60 + minute;
/** Tuesday, 6 pm in Lahore. */
const NOW = new Date('2026-12-22T13:00:00Z');

const row: ExploreRow = {
  id: 'fern',
  name: 'Fernhouse',
  short_name: 'Fernhouse',
  brand_id: null,
  brand_name: null,
  area: 'Gulberg III',
  city: 'Lahore',
  lat: 31.51,
  lon: 74.35,
  building: 'pavementCafe',
  paint: 'cream',
  hours: GENERAL,
  hours_confirmed: false,
  visits_30_days: null,
  reward_text: null,
  has_card: false,
  slots: null,
  punches: null,
  reward_ready: false,
  check_ins_last_hour: 0,
  popular_place: null,
  cafes_in_area: 30,
  is_popular: false,
  days_since_joined: null,
  is_new: false,
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
  events: [],
};
const cafe = mapCafeOf(row, { lat: 31.52, lon: 74.35 }, NOW);
const none = () => {};
const here: BeingHere = {
  mine: null,
  waiting: false,
  failed: false,
  busy: false,
  problem: null,
  checkIn: async () => null,
  answer: async () => true,
  leave: async () => true,
  sheets: null,
};

describe('what the app reads', () => {
  it('has no card, no punches and no reward', () => {
    expect(cafe).toMatchObject({ slots: null, punches: null, rewardReady: false });
    expect(hasCard(cafe)).toBe(false);
    expect(hasCard({ slots: 6 })).toBe(true);
    expect(focusNote(cafe)).toEqual({ tone: 'white', text: 'New' });
  });

  it('is open by the general hours, and never closing soon', () => {
    expect(cafe).toMatchObject({ opens: at(12), closes: at(24), hoursConfirmed: false });
    expect(hoursStatus(cafe, at(11, 59))).toBe('closed');
    expect(hoursStatus(cafe, at(23, 45))).toBe('open');
    expect(hoursLine(cafe, at(23, 45))).toBe('Open until 12\u00a0am · Not confirmed');
    expect(hoursStatus({ ...cafe, hoursConfirmed: true }, at(23, 45))).toBe('closingSoon');
    expect(weekOf(row.hours, NOW)).toEqual([
      { days: 'Every day', hours: '12\u00a0pm to 12\u00a0am', today: true },
    ]);
  });

  it('is never new or closing on the map', () => {
    const context = { now: at(23, 45), events: [], cafes: [cafe] };
    expect(trueAdditions(cafe, context)).toEqual([]);
    const partner: MapCafe = {
      ...cafe,
      hoursConfirmed: true,
      activity: { ...cafe.activity!, daysSinceJoined: 3 },
    };
    expect(trueAdditions(partner, context)).toEqual(['closing', 'new']);
  });

  it('says nothing of a card aloud', () => {
    expect(spokenCafe(cafe, at(18))).not.toMatch(/card|null/);
    expect(spokenRow(cafe, at(18), { withArea: true })).not.toMatch(/card|null/);
  });
});

describe('the screens there are', () => {
  it('shows the row in a list', async () => {
    await render(<RankedRow cafe={cafe} now={at(18)} onOpen={none} />);
    expect(screen.getByText('Fernhouse')).toBeOnTheScreen();
    expect(screen.getByText(/Open until 12 am · Not confirmed$/)).toBeOnTheScreen();
    expect(screen.queryByText(/punch|card/)).toBeNull();
  });

  it('shows the card over the map', async () => {
    await render(
      <MapCard
        content={{ kind: 'cafe', cafe, now: at(18), place: 1, count: 30, at: NOBODY_HERE }}
        maxHeight={400}
        onLayout={none}
        onCafe={none}
        onCafePage={none}
        onStep={none}
        onShowClosed={none}
        onEvent={none}
        onCommunities={none}
        onNoCards={none}
      />,
    );
    expect(screen.getByText('Fernhouse')).toBeOnTheScreen();
    expect(screen.queryByText(/punch|card/)).toBeNull();
  });

  it('shows the sheet', async () => {
    await render(
      <CafeSheet
        cafe={cafe}
        now={at(18)}
        position={null}
        at={NOBODY_HERE}
        here={here}
        peekHeight={300}
        maxHeight={500}
        mapHeight={700}
        rise="peek"
        reduceMotion
        onOpen={none}
        onClose={none}
        onTurnOnLocation={none}
      />,
    );
    expect(screen.getByText('Fernhouse')).toBeOnTheScreen();
    expect(screen.getByText('No punch card here yet')).toBeOnTheScreen();
    expect(screen.getByText('Open until 12 am · Not confirmed')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Open')).toBeNull();
    expect(screen.getByText('Turn on location to see how far it is')).toBeOnTheScreen();
    expect(screen.queryByText(/partner|Your card|null/)).toBeNull();
  });

  const actions: CafeActions = {
    onShowCard: none,
    onPlan: none,
    onStart: none,
    onOpenHangout: none,
    planError: null,
    onAsk: jest.fn(),
    asked: false,
    askError: null,
    onCard: none,
    sheets: null,
  };
  const showPage = (facts: Partial<CafeActions> = {}, onIsYours: (() => void) | null = null) => {
    const page: CafePage = {
      cafe,
      clock: at(18),
      position: null,
      details: {
        description: null,
        address: 'Example address',
        photos: [],
        week: weekOf(row.hours, NOW),
        rewardText: null,
        scores: null,
        tags: [],
        reviews: [],
      },
      events: [],
    };
    return render(
      <CafePageView
        page={page}
        cafeActions={{ ...actions, ...facts }}
        at={NOBODY_HERE}
        here={here}
        onCheckIn={none}
        onBack={none}
        onShare={none}
        onReviews={none}
        onWriteReview={none}
        onTurnOnLocation={none}
        onEvent={none}
        onTicket={none}
        onIsYours={onIsYours}
      />,
    );
  };

  it('shows the full page, with the question for a card', async () => {
    await showPage();
    expect(screen.getByText('12 pm to 12 am · Not confirmed')).toBeOnTheScreen();
    expect(screen.getByText('Today 12 pm to 12 am · Not confirmed')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'No punch card here yet' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ask for a punch card here' }));
    expect(actions.onAsk).toHaveBeenCalledTimes(1);
    // Nothing on it that is not there: no photos and no card. A check-in is enough for a review.
    expect(screen.queryByTestId('cafe-photo')).toBeNull();
    expect(
      screen.getByText(
        'No reviews yet. Checked in at Fernhouse in the last 30 days? Be the first to review it.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Write a review' })).toBeOnTheScreen();
    expect(screen.queryByText(/verified|partner|null/)).toBeNull();
  });

  it('keeps the button under the line that says it was not sent', async () => {
    await showPage({ askError: 'No internet. Try again when you are back online.' });
    expect(screen.getByTestId('ask-card-error')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ask for a punch card here' })).toBeEnabled();
  });

  it('thanks them in the button’s place once they asked (8.15)', async () => {
    await showPage({ asked: true });
    expect(
      screen.getByText("Thanks for asking. We'll tell you if Fernhouse gets one."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('ask-card')).toBeNull();
  });

  it('has "Is this your café?" only with a WhatsApp number to send it to', async () => {
    await showPage();
    expect(screen.queryByText('Is this your café?')).toBeNull();
    const yours = jest.fn();
    await showPage({}, yours);
    await fireEvent.press(screen.getByRole('button', { name: 'Is this your café?' }));
    expect(yours).toHaveBeenCalledTimes(1);
  });
});
