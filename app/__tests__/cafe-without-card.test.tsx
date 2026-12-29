// A café without a punch card or a brand, with general hours, as the server gives it since 20270119110000:
// what the app reads, and that no screen that shows a café needs a card. The new boards come later.
import { render, screen } from '@testing-library/react-native';

import { CafePageView } from '../src/components/cafe/CafePageView';
import { CafeSheet } from '../src/components/cafe/CafeSheet';
import { MapCard } from '../src/components/explore/MapCard';
import { RankedRow } from '../src/components/explore/RankedRows';
import type { CafePage, MapCafe } from '../src/data';
import { mapCafeOf, weekOf, type ExploreRow } from '../src/data/live/explore';
import { hasCard, hoursLine, hoursStatus } from '../src/lib/cafe';
import { trueAdditions } from '../src/lib/map/additions';
import { focusNote, spokenCafe } from '../src/lib/map/cafes';
import { cardLine, spokenRow } from '../src/lib/rankedList';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: () => {}, navigate: () => {} }),
  useFocusEffect: () => {},
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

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

describe('what the app reads', () => {
  it('has no card, no punches and no reward', () => {
    expect(cafe).toMatchObject({ slots: null, punches: null, rewardReady: false });
    expect(hasCard(cafe)).toBe(false);
    expect(hasCard({ slots: 6 })).toBe(true);
    expect(cardLine(cafe)).toBeNull();
    expect(focusNote(cafe)).toEqual({ tone: 'white', text: 'New, not ranked yet' });
  });

  it('is open by the general hours, and never closing soon', () => {
    expect(cafe).toMatchObject({ opens: at(12), closes: at(24), hoursConfirmed: false });
    expect(hoursStatus(cafe, at(11, 59))).toBe('closed');
    expect(hoursStatus(cafe, at(23, 45))).toBe('open');
    expect(hoursLine(cafe, at(23, 45))).toBe('Open until midnight');
    expect(hoursStatus({ ...cafe, hoursConfirmed: true }, at(23, 45))).toBe('closingSoon');
    expect(weekOf(row.hours, NOW)).toEqual([
      { days: 'Every day', hours: '12 pm to midnight', today: true },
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
    expect(spokenRow(cafe, at(18), { scale: 'area', withArea: true })).not.toMatch(/card|null/);
  });
});

describe('the screens there are', () => {
  it('shows the row in a list', async () => {
    await render(<RankedRow cafe={cafe} now={at(18)} scale="area" reduceMotion onOpen={none} />);
    expect(screen.getByText('Fernhouse')).toBeOnTheScreen();
    expect(screen.queryByText(/punch|card/)).toBeNull();
  });

  it('shows the card over the map', async () => {
    await render(
      <MapCard
        content={{ kind: 'cafe', cafe, now: at(18), place: 1, count: 30 }}
        maxHeight={400}
        onLayout={none}
        onCafe={none}
        onCafePage={none}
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
        events={[]}
        peekHeight={300}
        maxHeight={500}
        mapHeight={700}
        rise="peek"
        reduceMotion
        onOpen={none}
        onClose={none}
        onAction={none}
      />,
    );
    expect(screen.getByText('Fernhouse')).toBeOnTheScreen();
    expect(screen.queryByText(/punch|Your card|null/)).toBeNull();
  });

  it('shows the full page', async () => {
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
    await render(
      <CafePageView
        page={page}
        onBack={none}
        onShare={none}
        onCard={none}
        onReviews={none}
        onWriteReview={none}
        onAction={none}
        onEvent={none}
      />,
    );
    expect(screen.getByText('12 pm to midnight')).toBeOnTheScreen();
    expect(screen.queryByText(/punch|null/)).toBeNull();
  });
});
