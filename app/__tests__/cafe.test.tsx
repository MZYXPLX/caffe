// The café rules (its two buttons, "New" under 5 reviews, open, closing soon and closed, the words of its
// card) and the full café page (8.6, 8.24, 8.25).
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
  cafeButtons,
  cardWords,
  CLOSING_SOON_MINUTES,
  distanceMetres,
  hoursLine,
  hoursStatus,
  isRanked,
  hoursText,
  RANKED_FROM_REVIEWS,
  rankText,
  statusChip,
  todayText,
  visitsText,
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

// A phone 390 wide at the normal text size: Jest's own window has the largest one.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));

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

describe('the two buttons (docs/LAUNCH-FLOWS.md, flow 5)', () => {
  it('measures metres on the ground', () => {
    expect(distanceMetres(POSITION, north(150))).toBeCloseTo(150, 5);
  });

  it.each([
    ['at the café, with a card', 0, 6, ['showCard', 'checkIn']],
    ['at 150 m, with a card', 150, 6, ['showCard', 'checkIn']],
    ['at 151 m, with a card', 151, 6, ['route', 'plan']],
    ['further away, with a card', 330, 6, ['route', 'plan']],
    ['at the café, without a card', 0, null, ['checkIn', 'plan']],
    ['at 150 m, without a card', 150, null, ['checkIn', 'plan']],
    ['further away, without a card', 330, null, ['route', 'plan']],
    ['with location off, with a card', null, 6, ['route', 'plan']],
    ['with location off, without a card', null, null, ['route', 'plan']],
  ])('%s', (_, metres, slots, buttons) => {
    expect(cafeButtons(metres === null ? null : north(metres), cafe({ slots }))).toEqual(buttons);
  });

  it.each([0, 400, null])('checked in, with the phone %s metres away', (metres) => {
    const at = metres === null ? null : north(metres);
    expect(cafeButtons(at, cafe({ slots: 6 }), true)).toEqual(['showCard', 'start']);
    expect(cafeButtons(at, cafe({ slots: null }), true)).toEqual(['start']);
  });
});

describe('the words of a punch card', () => {
  const words = (facts: Partial<MapCafe>) => cardWords({ ...cafe(facts), slots: 6 });

  it('says how far the reward is', () => {
    expect(words({ punches: 4 })).toMatchObject({
      held: true,
      have: 4,
      line: '2 more for your reward',
      count: '4 of 6',
      short: '2 more, 4 of 6',
      spoken: 'Your Grove punch card, 4 of 6 punches, 2 more for your reward.',
    });
    expect(words({ punches: 0 }).line).toBe('6 more for your reward');
  });

  it('says what a full card gives where they hold none, in the café’s own words', () => {
    expect(words({ punches: null, rewardText: '6 punches = 1 free drink' })).toMatchObject({
      held: false,
      have: 0,
      line: '6 punches = 1 free drink',
      count: null,
    });
    // The same as the map's box, also from a read that has no words.
    expect(words({ punches: null }).line).toBe('6 punches = 1 reward');
  });
});

describe('Route (CLAUDE.md, Check-in)', () => {
  it('links to walking directions with the café’s name together with its position', () => {
    const spot = { lat: 31.5102, lon: 74.3456 };
    const to = (place: string) =>
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}&travelmode=walking`;
    expect(walkingDirectionsUrl({ ...spot, name: 'Tea & Co' })).toBe(
      to('Tea & Co, 31.510200,74.345600'),
    );
    expect(walkingDirectionsUrl(spot)).toBe(to('31.510200,74.345600'));
    expect(() => walkingDirectionsUrl({ lat: Number.NaN, lon: 74.3 })).toThrow();
  });

  it('says where it goes, as the boards do', () => {
    expect(routeLabel(4)).toBe('Route · 4\u00A0min');
    expect(routeLabel(null)).toBe('Route');
    // An hour and more has no room in half a button. It is still spoken, as the list writes it.
    expect(routeLabel(75)).toBe('Route');
    expect(routeSpokenLabel('Larkspur', 75)).toBe('Route to Larkspur, 6 km. Opens Google Maps');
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

  it('has the rank in its neighbourhood, and how many came only where the server gives a number', () => {
    expect(rankText(cafe())).toBe('#2 in Gulberg');
    expect(rankText(cafe({ rank: null }))).toBeNull();
    expect(visitsText(cafe({ visits30Days: 42 }))).toBe('42 visits in the last 30 days');
    expect(visitsText(cafe({ visits30Days: null }))).toBeNull();
    expect(visitsText(cafe())).toBeNull();
  });
});

describe('open, closing soon and closed', () => {
  it('is open until 30 minutes before closing', () => {
    expect(CLOSING_SOON_MINUTES).toBe(30);
    expect(hoursStatus(cafe(), at(17, 29))).toBe('open');
    expect(hoursLine(cafe(), at(17))).toBe('Open until 6\u00a0pm');
  });

  it('is closing soon in its last 30 minutes', () => {
    expect(hoursStatus(cafe(), at(17, 30))).toBe('closingSoon');
    expect(hoursLine(cafe(), at(17, 35))).toBe('Closes at 6\u00a0pm, in 25 min');
    expect(hoursLine({ ...cafe(), walkMinutes: null }, at(17, 59))).toBe(
      'Closes at 6\u00a0pm, in 1 min',
    );
    // Board 8.2: the walk is longer than the time left.
    expect(hoursLine({ ...cafe(), walkMinutes: 4 }, at(17, 57))).toBe(
      'Closes at 6\u00a0pm, in 3 min, you may not make it',
    );
  });

  it('is closed from closing time, opening later today or tomorrow', () => {
    expect(hoursStatus(cafe(), at(18))).toBe('closed');
    expect(hoursLine(cafe(), at(19))).toBe('Closed now · opens 7:30\u00a0am tomorrow');
    expect(hoursLine(cafe(), at(3, 10))).toBe('Closed now · opens 7:30\u00a0am');
    expect(statusChip(cafe(), at(17))).toBe('open');
    expect(statusChip(cafe(), at(17, 40))).toBe('closingSoon');
    expect(statusChip(cafe(), at(19))).toBe('closed');
  });

  it('follows a café open past midnight', () => {
    const late = cafe({ opens: at(16), closes: at(28) });
    expect(hoursLine(late, at(23))).toBe('Open until 4\u00a0am');
    expect(hoursLine(late, at(3, 40))).toBe('Closes at 4\u00a0am, in 20 min');
    expect(hoursLine(late, at(5))).toBe('Closed now · opens 4\u00a0pm');
    expect(hoursLine(cafe({ closes: at(24) }), at(23, 45))).toBe('Closes at 12\u00a0am, in 15 min');
  });

  it('says so on hours nobody confirmed, with no chip', () => {
    const general = cafe({ opens: at(12), closes: at(24), hoursConfirmed: false });
    expect(hoursLine(general, at(18))).toBe('Open until 12\u00a0am · Not confirmed');
    expect(hoursLine(general, at(23, 45))).toBe('Open until 12\u00a0am · Not confirmed');
    expect(hoursLine(general, at(9))).toBe('Closed now · opens 12\u00a0pm · Not confirmed');
    expect(todayText(general)).toBe('Today 12\u00a0pm to 12\u00a0am · Not confirmed');
    expect(statusChip(general, at(18))).toBeNull();
  });

  it('writes a café that never closes', () => {
    const always = cafe({ opens: 0, closes: at(24) });
    expect(hoursText(0, at(24))).toBe('Open 24 hours');
    expect(hoursLine(always, at(12))).toBe('Open 24 hours');
    expect(todayText(always)).toBe('Open 24 hours today');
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

async function renderHere(id: string, params: Record<string, string> = {}) {
  mockParams = { id, ...params };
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

describe('8.6 the full café page', () => {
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

  it('shows your card and the café’s reward words, and opens the card from anywhere on it', async () => {
    await renderPage('grove-coffee');
    const card = within(page().getByTestId('cafe-page-card'));
    expect(card.getByText('Punch card')).toBeOnTheScreen();
    expect(card.getByText('4 of 6')).toHaveStyle({ color: colors.pink });
    expect(card.getByText('2 more for your reward')).toHaveStyle({ color: colors.pink });
    expect(card.getByText('6 = 1 free drink')).toBeOnTheScreen();
    await press(
      'Your Grove punch card, 4 of 6 punches, 2 more for your reward. 6 punches is 1 free drink. Opens the card',
    );
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/wallet/grove-coffee');
  });

  it('leaves out the dot where that line breaks, so that none stands loose at its end (8.2)', async () => {
    await renderPage('grove-coffee');
    const line = within(page().getByTestId('cafe-rating-line'));
    const starts = async (words: string, x: number) =>
      fireEvent(line.getByText(words).parent!, 'layout', {
        nativeEvent: { layout: { x, y: 0, width: 80, height: 26 } },
      });
    await starts('4.6', 0);
    await starts('#2 in Gulberg', 90);
    await starts('128 reviews', 220);
    expect(line.getByTestId('dot-rank')).not.toHaveStyle({ opacity: 0 });
    await starts('128 reviews', 0);
    expect(line.getByTestId('dot-rank')).toHaveStyle({ opacity: 0 });
    expect(line.getByTestId('dot-rating')).not.toHaveStyle({ opacity: 0 });
  });

  it('has the rating and who came as one line under the name, which goes to Rating and rank', async () => {
    await renderPage('grove-coffee');
    const line = page().getByTestId('cafe-rating-line');
    expect(within(line).getByText('4.6')).toHaveStyle({ color: colors.white, fontSize: 20 });
    expect(within(line).getByText('#2 in Gulberg')).toBeOnTheScreen();
    expect(within(line).getByText('128 reviews')).toBeOnTheScreen();
    expect(line.props.accessibilityLabel).toMatch(
      /^Rated 4\.6 out of 5, #2 in Gulberg, 128 reviews(, \d+ visits in the last 30 days)?\. Go to rating and rank$/,
    );
    expect(line).toHaveStyle({ minHeight: 48 });
    await press(/Go to rating and rank$/);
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
    expect(page().queryByText(/You're here/)).toBeNull();
    expect(page().getByText('Route · 4\u00A0min')).toBeOnTheScreen();
    await press('Route to Grove Coffee, 4 min walk. Opens Google Maps');
    expect(openURL).toHaveBeenCalledWith(
      expect.stringMatching(
        /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=Grove%20Coffee%2C%2031\.\d{6}%2C74\.\d{6}&travelmode=walking$/,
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

  it('shows the card from inside the café, open or closed', async () => {
    await renderPage('grove-coffee', '8.5 Café sheet, you are here');
    expect(page().getByText("18-B MM Alam Road, Gulberg III · You're here")).toBeOnTheScreen();
    expect(page().queryByRole('button', { name: /^Route/ })).toBeNull();
    expect(page().getByTestId('cafe-main-action')).toHaveTextContent('Show my card');
    expect(page().getByTestId('cafe-second-action')).toHaveTextContent('Check in');
    await press('Show my card');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith({
      pathname: '/check-in',
      params: { cafe: 'grove-coffee' },
    });
    await renderPage('grove-coffee', '8.5 You are here, after closing');
    expect(page().getByLabelText('Closed')).toBeOnTheScreen();
    expect(page().getByRole('button', { name: 'Show my card' })).toBeEnabled();
  });

  it('shows the closing soon state', async () => {
    await renderPage('grove-coffee', '8.2 Café sheet, closing soon');
    expect(page().getByLabelText('Closing soon')).toBeOnTheScreen();
  });

  it('shows New, not a rank, under 5 reviews', async () => {
    await renderPage('grove-coffee', '8.4 Café sheet, a new café');
    const line = within(page().getByTestId('cafe-rating-line'));
    expect(line.getByText('New')).toBeOnTheScreen();
    expect(line.getByText('not ranked yet')).toBeOnTheScreen();
    expect(page().queryByRole('button', { name: /Go to rating and rank/ })).toBeNull();
    const rating = within(page().getByTestId('cafe-rating-new'));
    expect(rating.getByText('New')).toHaveStyle({ color: colors.white });
    expect(
      rating.getByText('3 reviews from verified visits. Cafés are ranked from 5.'),
    ).toBeOnTheScreen();
    expect(page().queryByText(/#2 in Gulberg/)).toBeNull();
    expect(page().queryByLabelText(/^Coffee, /)).toBeNull();
  });

  it('shows the cups still to come and what a full card gives where you hold none', async () => {
    await renderPage('juniper');
    const card = page().getByTestId('cafe-page-card');
    expect(card.props.accessibilityLabel).toBe(
      'Juniper punch card, 8 punches is 1 free drink. You have none here yet',
    );
    expect(within(card).getByText('8 punches = 1 free drink')).toHaveStyle({
      color: colors.text,
    });
    expect(page().queryByRole('button', { name: /Opens the card/ })).toBeNull();
    expect(page().queryByTestId('ask-card')).toBeNull();
    expect(page().queryByTestId('is-this-your-cafe')).toBeNull();
  });

  it('puts the hours at the end, after the reviews', async () => {
    await renderPage('grove-coffee');
    const titles = page()
      .getAllByRole('header')
      .map((header) => header.props.children as string);
    expect(titles).toEqual(['Grove Coffee', 'Rating and rank', 'Reviews', 'Opening hours']);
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
