// S1 step 4: the café rules (the 150 m check-in, "New" under 5 reviews, open, closing soon and
// closed) and the full café page (canvas 4e).
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, Share, Text } from 'react-native';

import CafeScreen from '../src/app/(tabs)/explore/cafe/[id]';
import NotBuiltScreen from '../src/app/not-built';
import { ExploreStateProvider, useExploreState } from '../src/components/explore/selection';
import type { MapCafe } from '../src/data';
import { POSITION } from '../src/data/invented/explore';
import { getAppEnv } from '../src/lib/appEnv';
import {
  afterSheetDrag,
  CLOSING_SOON_MINUTES,
  distanceMetres,
  hoursLine,
  hoursStatus,
  isRanked,
  mainAction,
  mainActionLabel,
  RANKED_FROM_REVIEWS,
  ratingText,
  statusChips,
} from '../src/lib/cafe';
import {
  cardRouteLabel,
  openWalkingDirections,
  routeLabel,
  routeSpokenLabel,
  walkingDirectionsUrl,
} from '../src/lib/directions';
import { colors } from '../src/theme';
import { colourUses } from '../testing/screenJson';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const mockGetAppEnv = jest.mocked(getAppEnv);
const at = (hour: number, minute = 0) => hour * 60 + minute;
/** A spot so many metres north of the invented customer. */
const north = (metres: number) => ({ lat: POSITION.lat + metres / 111_320, lon: POSITION.lon });

const cafe = (facts: Partial<MapCafe> = {}): MapCafe => ({
  id: 'grove-coffee',
  name: 'Grove Coffee',
  shortName: 'Grove',
  area: 'Gulberg III',
  city: 'Lahore',
  ...POSITION,
  opens: at(7, 30),
  closes: at(18),
  slots: 6,
  punches: 4,
  challenge: false,
  walkMinutes: 4,
  rating: 4.6,
  reviews: 128,
  rank: { area: 'Gulberg', inArea: 2, inCity: 14 },
  ...facts,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockGetAppEnv.mockReturnValue('dev');
});

describe('check in only within 150 m', () => {
  it('measures metres on the ground', () => {
    expect(distanceMetres(POSITION, north(150))).toBeCloseTo(150, 5);
  });

  it.each([
    [0, 'checkIn'],
    [149, 'checkIn'],
    [150, 'checkIn'],
    [151, 'route'],
    [330, 'route'],
  ])('at %i m the main action is %s', (metres, action) => {
    expect(mainAction(north(metres), cafe(), at(17))).toBe(action);
  });

  it('waits for opening time at a closed café, and never offers a route from inside', () => {
    expect(mainAction(north(40), cafe(), at(19))).toBe('checkInLater');
    expect(mainActionLabel('checkInLater', cafe())).toBe('Check in opens at 7:30 am');
  });

  it('asks for location when there is none', () => {
    expect(mainAction(null, cafe(), at(17))).toBe('turnOnLocation');
    expect(mainActionLabel('turnOnLocation', cafe())).toBe('Turn on location');
  });

  it('names the action as the canvas does', () => {
    expect(mainActionLabel('checkIn', cafe())).toBe('Check in at Grove');
    expect(mainActionLabel('route', cafe())).toBe('Route in Google Maps · 4\u00A0min');
    expect(mainActionLabel('route', cafe({ walkMinutes: null }))).toBe('Route in Google Maps');
  });
});

describe('Route in Google Maps (CLAUDE.md, Check-in)', () => {
  it('links to walking directions with only the café’s coordinates', () => {
    const link = walkingDirectionsUrl({ lat: 31.5102, lon: 74.3456 });
    expect(link).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=31.510200,74.345600&travelmode=walking',
    );
    expect(() => walkingDirectionsUrl({ lat: Number.NaN, lon: 74.3 })).toThrow();
  });

  it('says where it goes, as the boards do', () => {
    expect(routeLabel(4)).toBe('Route in Google Maps · 4\u00A0min');
    expect(routeLabel(null)).toBe('Route in Google Maps');
    expect(cardRouteLabel('Grove')).toBe('Route to Grove in Google Maps');
    expect(routeSpokenLabel('Grove Coffee', 4)).toBe(
      'Route to Grove Coffee, 4 min walk. Opens Google Maps',
    );
    expect(routeSpokenLabel('Grove Coffee', null)).toBe('Route to Grove Coffee. Opens Google Maps');
  });

  it('tells the screen when the phone could not open it', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
    expect(await openWalkingDirections({ lat: 31.5, lon: 74.3 })).toBe(true);
    openURL.mockRejectedValueOnce(new Error('No app can open this link'));
    expect(await openWalkingDirections({ lat: 31.5, lon: 74.3 })).toBe(false);
  });
});

describe('"New" until 5 reviews', () => {
  it('ranks a café from 5 reviews', () => {
    expect(RANKED_FROM_REVIEWS).toBe(5);
    expect(isRanked(cafe({ reviews: 4 }))).toBe(false);
    expect(isRanked(cafe({ reviews: 5 }))).toBe(true);
  });

  it('shows New, never stars or a rank, under 5 reviews', () => {
    const fresh = cafe({ reviews: 4, rating: 4.9 });
    expect(ratingText(fresh)).toBe('New, not ranked yet');
    expect(statusChips(fresh, at(17))).toEqual(['open', 'new']);
  });

  it('shows stars, reviews and the neighbourhood rank from 5', () => {
    expect(ratingText(cafe())).toBe('4.6 (128) · #2 in Gulberg');
    expect(ratingText(cafe({ reviews: 5, rating: 4 }))).toBe('4.0 (5) · #2 in Gulberg');
    expect(statusChips(cafe(), at(17))).toEqual(['open']);
  });
});

describe('open, closing soon and closed', () => {
  it('is open until 30 minutes before closing', () => {
    expect(CLOSING_SOON_MINUTES).toBe(30);
    expect(hoursStatus(cafe(), at(17, 29))).toBe('open');
    expect(hoursLine(cafe(), at(17))).toBe('Open until 6 pm');
  });

  it('is closing soon in its last 30 minutes', () => {
    expect(hoursStatus(cafe(), at(17, 30))).toBe('closingSoon');
    expect(hoursLine(cafe(), at(17, 35))).toBe('Closing at 6 pm, in 25 min');
    expect(hoursLine({ ...cafe(), walkMinutes: null }, at(17, 59))).toBe(
      'Closing at 6 pm, in 1 min',
    );
    // Board 8.2: the walk is longer than the time left.
    expect(hoursLine({ ...cafe(), walkMinutes: 4 }, at(17, 57))).toBe(
      'Closing at 6 pm, in 3 min, you may not make it',
    );
  });

  it('is closed from closing time, opening later today or tomorrow', () => {
    expect(hoursStatus(cafe(), at(18))).toBe('closed');
    expect(hoursLine(cafe(), at(19))).toBe('Closed now · opens 7:30 am tomorrow');
    expect(hoursLine(cafe(), at(3, 10))).toBe('Closed now · opens 7:30 am');
    expect(statusChips(cafe(), at(19))).toEqual(['closed']);
  });

  it('follows a café open past midnight', () => {
    const late = cafe({ opens: at(16), closes: at(28) });
    expect(hoursLine(late, at(23))).toBe('Open until 4 am');
    expect(hoursLine(late, at(3, 40))).toBe('Closing at 4 am, in 20 min');
    expect(hoursLine(late, at(5))).toBe('Closed now · opens 4 pm');
    expect(hoursLine(cafe({ closes: at(24) }), at(23, 45))).toBe('Closing at midnight, in 15 min');
  });
});

describe('dragging the sheet', () => {
  it('opens the page from 40 up or a flick up, and puts it away from 80 down', () => {
    expect(afterSheetDrag(-40, 0)).toBe('open');
    expect(afterSheetDrag(-12, -0.8)).toBe('open');
    expect(afterSheetDrag(-30, 0)).toBe('stay');
    expect(afterSheetDrag(60, 0)).toBe('stay');
    expect(afterSheetDrag(80, 0)).toBe('close');
    expect(afterSheetDrag(20, 0.9)).toBe('close');
  });
});

/** Shows what the page leaves picked on the map. */
function Picked() {
  const { selection } = useExploreState();
  return <Text testID="picked">{`${selection?.id ?? 'none'} ${selection?.show ?? ''}`}</Text>;
}

/** The café's page in a board's world: Ayesha in Gulberg III at 5 pm, unless a board says more. */
async function renderPage(id: string, board = '8.6 Full café page') {
  await openBoard(board);
  await renderHere(id);
}

async function renderHere(id: string) {
  mockParams = { id };
  await render(
    <ExploreStateProvider>
      <CafeScreen />
      <Picked />
    </ExploreStateProvider>,
  );
  await act(async () => {});
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const page = () => within(screen.getByTestId('cafe-page'));

describe('4e the full café page', () => {
  it('shows the café, its hours and how to reach it', async () => {
    await renderPage('grove-coffee');
    expect(page().getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
    expect(page().getByLabelText('Open')).toBeOnTheScreen();
    expect(page().getByText(/^A cosy corner for slow mornings/)).toBeOnTheScreen();
    expect(page().getByText('18-B MM Alam Road, Gulberg III · 4 min walk')).toBeOnTheScreen();
    expect(page().getByText('Today 7:30 am to 6 pm')).toBeOnTheScreen();
    const today = within(page().getByTestId('hours-today'));
    expect(today.getByText('Monday to Thursday')).toHaveStyle({
      color: colors.text,
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
    });
    expect(page().getByText('Friday')).toHaveStyle({ color: colors.textMuted });
  });

  it('marks the photos as placeholders until the café supplies them', async () => {
    await renderPage('grove-coffee');
    expect(page().getAllByTestId('cafe-photo')).toHaveLength(3);
    expect(page().getByText('Photo 1 of 3 · counter and bar')).toBeOnTheScreen();
    expect(page().getAllByText('Supplied by Grove')).toHaveLength(3);
  });

  it('shows your card and the café’s reward words', async () => {
    await renderPage('grove-coffee');
    expect(page().getByRole('header', { name: "Grove's punch card" })).toBeOnTheScreen();
    expect(page().getByText('6 punches = 1 standard drink')).toBeOnTheScreen();
    expect(page().getByLabelText('4 of 6 punches, 2 more for your reward')).toBeOnTheScreen();
    // The card in Wallet (canvas 8b).
    await press('Open my card');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/wallet/grove-coffee');
  });

  it('shows the rating and rank in white, with the three parts and tags', async () => {
    await renderPage('grove-coffee');
    const rating = within(page().getByTestId('cafe-rating'));
    expect(rating.getByText('4.6')).toHaveStyle({ color: colors.white, fontSize: 34 });
    // Second in the invented city too, by the ranking rule (lib/ranking).
    expect(rating.getByText('#2 in Gulberg · #2 in Lahore')).toBeOnTheScreen();
    expect(rating.getByText('128 reviews from verified visits')).toBeOnTheScreen();
    expect(rating.getByLabelText('Coffee, 4.8 out of 5')).toBeOnTheScreen();
    expect(rating.getByLabelText('Atmosphere, 4.5 out of 5')).toBeOnTheScreen();
    expect(rating.getByLabelText('Service, 4.4 out of 5')).toBeOnTheScreen();
    expect(rating.getByText('Good for work · 41')).toBeOnTheScreen();
  });

  it('shows reviews from verified visits, with the café’s reply', async () => {
    await renderPage('grove-coffee');
    const reviews = page().getAllByTestId('cafe-review');
    expect(reviews).toHaveLength(2);
    const first = within(reviews[0]!);
    expect(first.getByText('Zainab Qureshi')).toBeOnTheScreen();
    expect(first.getByText(/^Verified visit · \d{1,2} [A-Z][a-z]{2}$/)).toBeOnTheScreen();
    expect(first.getByLabelText('5 of 5 stars')).toBeOnTheScreen();
    expect(first.getByText('Reply from Grove Coffee')).toHaveStyle({ color: colors.white });
    await press('See all 128 reviews');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/explore/reviews/[id]',
      params: { id: 'grove-coffee' },
    });
  });

  it('calls the café in the dialler and shares it', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await renderPage('grove-coffee');
    await press('Call Grove');
    expect(openURL).toHaveBeenLastCalledWith('tel:+923000000001');
    await press('Share café');
    expect(share).toHaveBeenCalledWith({
      message: 'Grove Coffee, 18-B MM Alam Road, Gulberg III. On Commotion.',
    });
  });

  it('routes from afar in Google Maps, staying on the page', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderPage('grove-coffee');
    expect(page().queryByText(/^You are at/)).toBeNull();
    expect(page().getByText('Route in Google Maps · 4 min')).toBeOnTheScreen();
    await press('Route to Grove Coffee, 4 min walk. Opens Google Maps');
    expect(openURL).toHaveBeenCalledWith(
      expect.stringMatching(
        /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=31\.\d{6},74\.\d{6}&travelmode=walking$/,
      ),
    );
    expect(mockRouter.back).not.toHaveBeenCalled();
    // Nothing is picked to draw a walk on the map.
    expect(screen.getByTestId('picked')).not.toHaveTextContent(/route/);
  });

  it('goes back to the map from the back button', async () => {
    await renderPage('grove-coffee');
    await press('Back');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('checks in from inside the café', async () => {
    await renderPage('grove-coffee', '8.5 Café sheet, you are here');
    expect(page().getByText('You are at Grove Coffee')).toBeOnTheScreen();
    expect(page().getByText('18-B MM Alam Road, Gulberg III')).toBeOnTheScreen();
    await press('Check in at Grove');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith({
      pathname: '/check-in',
      params: { cafe: 'grove-coffee' },
    });
  });

  it('shows the closing soon and closed states', async () => {
    await renderPage('grove-coffee', '8.2 Café sheet, closing soon');
    expect(page().getByLabelText('Closing soon')).toBeOnTheScreen();
    await renderPage('grove-coffee', '8.5 You are here, after closing');
    expect(page().getByLabelText('Closed')).toBeOnTheScreen();
    expect(page().getByRole('button', { name: 'Check in opens at 7:30 am' })).toBeDisabled();
  });

  it('shows New, not a rank, under 5 reviews', async () => {
    await renderPage('grove-coffee', '8.4 Café sheet, a new café');
    expect(page().getByLabelText('New')).toBeOnTheScreen();
    const rating = within(page().getByTestId('cafe-rating-new'));
    expect(rating.getByText('New')).toHaveStyle({ color: colors.white });
    expect(
      rating.getByText('3 reviews from verified visits. Cafés are ranked from 5.'),
    ).toBeOnTheScreen();
    expect(page().queryByText(/#2 in Gulberg/)).toBeNull();
    expect(page().queryByLabelText(/^Coffee, /)).toBeNull();
  });

  it('says so where you hold no card yet', async () => {
    await renderPage('juniper');
    expect(
      page().getByText('You have no card here yet. Your first drink starts one.'),
    ).toBeOnTheScreen();
    expect(page().queryByRole('button', { name: 'Open my card' })).toBeNull();
    expect(page().getByText('8 punches = 1 standard drink')).toBeOnTheScreen();
  });

  it('has one burgundy button', async () => {
    await renderPage('grove-coffee');
    expect(colourUses(colors.action)).toBe(2);
  });

  it('is empty in a production build', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await renderHere('grove-coffee');
    expect(screen.getByText('This café is not on Commotion.')).toBeOnTheScreen();
    expect(screen.queryByText('Grove Coffee')).toBeNull();
  });
});

describe('a button for something not built yet', () => {
  it('opens a marked placeholder named after it', async () => {
    mockParams = { title: 'Call Grove' };
    await render(<NotBuiltScreen />);
    expect(screen.getByRole('header', { name: 'Call Grove' })).toBeOnTheScreen();
    expect(screen.getByText('This screen is not built yet.')).toBeOnTheScreen();
  });
});
