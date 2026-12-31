// The Communities tab (12.1, 12.2, 12.15, 12.16, 12.19, 12.22, 12.23, 12.28) from what it is given: the event on
// top, the rows under it in their order, and what somebody not verified or without internet may see of them.
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import {
  CommunitiesTabView,
  type CommunitiesTabViewProps,
} from '../src/components/communities/CommunitiesTabView';
import { TextScalePreviewContext } from '../src/components/ui/textScale';
import type {
  CommunitiesTab,
  CommunityRequest,
  CommunityRow,
  EventCard,
  MostVisited,
} from '../src/data';
import { dayOnlyCafe, dayOf, endOfDay } from '../src/data/eventDay';
import { colors } from '../src/theme';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/communities',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

/** Thursday 29 Oct 2026, 5 pm in Lahore. The tests run on Lahore's clock. */
const NOW = new Date('2026-10-29T17:00:00+05:00');
const at = (day: string, time: string) => new Date(`${day}T${time}:00+05:00`).toISOString();

const community = (id: string, name: string, kind: string) => ({ id, name, kind, initials: '' });
const MARGIN = community('mn', 'Margin Notes', 'Book circle');
const RUNNERS = community('ns', 'Night Shift Runners', 'Run crew');
const BOARDS = community('tb', 'Tuesday Boards', 'Board games');
const cafe = (id: string, name: string) => ({
  id,
  name,
  shortName: name,
  area: 'Gulberg III',
  city: 'Lahore',
});

const card = (over: Partial<EventCard>): EventCard => ({
  id: 'read',
  title: 'October read, open discussion',
  community: MARGIN,
  cafe: cafe('juniper', 'Juniper'),
  startsAt: at('2026-10-29', '21:00'),
  endsAt: at('2026-10-29', '23:00'),
  going: 14,
  capacity: 20,
  placesLeft: 6,
  audience: 'open',
  approval: false,
  walkIns: false,
  walkInOpen: false,
  perk: 'none',
  phase: 'upcoming',
  mine: { status: 'none' },
  ticket: false,
  ...over,
});
const READ = card({});
const LOOP = card({
  id: 'loop',
  title: 'Canal loop, then breakfast',
  community: RUNNERS,
  cafe: cafe('oakline', 'Oakline'),
  startsAt: at('2026-10-31', '06:00'),
  endsAt: at('2026-10-31', '08:00'),
  going: 31,
  capacity: 40,
});
const GAMES = card({
  id: 'games',
  title: 'Boards and biscuits',
  community: BOARDS,
  cafe: cafe('nightjar', 'Nightjar'),
  startsAt: at('2026-11-03', '19:00'),
  endsAt: at('2026-11-03', '22:00'),
  mine: { status: 'waitlist', position: 2 },
});

/** As the server and the phone's copies give it where only the day may be known. */
const dayOnly = (event: EventCard, area: string, needed: boolean): EventCard => ({
  ...event,
  cafe: dayOnlyCafe(area),
  startsAt: dayOf(event.startsAt),
  endsAt: endOfDay(event.startsAt),
  going: null,
  capacity: 0,
  placesLeft: null,
  dayOnly: true,
  mine: { status: 'none' },
  ...(needed ? { verification: 'needed' as const } : {}),
});

const row = (
  c: typeof MARGIN,
  next: EventCard | null,
  me: CommunityRow['me'] = 'none',
  tag = 'Books',
): CommunityRow => ({
  community: c,
  tag,
  often: '',
  meetsAt: cafe('lantern', 'Lantern'),
  next,
  me,
});
const TAB: CommunitiesTab = {
  top: READ,
  week: [LOOP, GAMES],
  mine: [row(MARGIN, READ, 'member'), row(RUNNERS, LOOP, 'follower')],
  discover: [
    row(BOARDS, GAMES, 'none', 'Games'),
    row(community('sd', 'Second Draft', 'Writing'), null, 'none', 'Writing'),
  ],
  managed: [],
  request: null,
  signedIn: true,
};
const REQUEST: CommunityRequest = {
  id: 'r1',
  status: 'waiting',
  name: 'Gulberg Chess Nights',
  kind: 'Games',
  about: '',
  link: '',
  people: '10 to 30',
  often: 'Every week',
  sentAt: NOW.toISOString(),
  answerBy: NOW.toISOString(),
  answeredAt: null,
  reason: null,
  canSendAgain: true,
  communityId: null,
};

const visited = (of: typeof MARGIN, guests: number, events: number, yours = false) => ({
  ...of,
  guests,
  events,
  yours,
});
const VISITED: MostVisited = {
  month: '2026-10',
  communities: [
    visited(RUNNERS, 64, 5, true),
    visited(MARGIN, 41, 3, true),
    visited(BOARDS, 1, 1),
    visited(community('sd', 'Second Draft', 'Writing'), 1, 1),
  ],
};

const act = {
  onEvent: jest.fn(),
  onCommunity: jest.fn(),
  onSubmit: jest.fn(),
  onRequest: jest.fn(),
  onVerify: jest.fn(),
  onNotifications: jest.fn(),
  onMostVisited: jest.fn(),
};
beforeEach(() => jest.clearAllMocks());

async function show(
  tab: Partial<CommunitiesTab>,
  props: Partial<CommunitiesTabViewProps> = {},
  text = 1,
) {
  await render(
    <TextScalePreviewContext value={text}>
      <CommunitiesTabView
        loaded={{ status: 'ready', data: { ...TAB, ...tab } }}
        now={NOW}
        needs={{}}
        {...act}
        {...props}
      />
    </TextScalePreviewContext>,
  );
}
const headings = () =>
  screen.getAllByRole('header').map((h) => String((h.props as { children?: unknown }).children));
const drawn = { includeHiddenElements: true } as const;

describe('the event on top', () => {
  it('has its café in pink where you hold a card, and says nothing of it where the café is locked', async () => {
    // As the drawing has it: a number, with the opacity in front.
    const pink = String(parseInt(`ff${colors.pink.slice(1)}`, 16));
    const isPink = async (top: EventCard, holds: string) => {
      await show({ top }, { holdsCard: (id) => id === holds });
      const street = JSON.stringify(screen.getByTestId('event-street', drawn).toJSON());
      await screen.unmount();
      return street.includes(pink);
    };
    expect(await isPink(READ, 'juniper')).toBe(true);
    expect(await isPink(READ, 'oakline')).toBe(false);
    const locked = dayOnly(READ, 'Gulberg III', true);
    expect(await isPink(locked, locked.cafe.id)).toBe(false);
  });

  it('is tonight’s, at its café, and opens', async () => {
    await show({});
    expect(screen.getByText('Tonight at Juniper')).toBeOnTheScreen();
    expect(screen.getByText('October read, open discussion')).toBeOnTheScreen();
    expect(screen.getByTestId('top-line')).toHaveTextContent(
      /^Margin Notes · 9 to 11.pm · 14 of 20 going$/,
    );
    expect(screen.getByTestId('ground-light', drawn)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', {
        name: /^Tonight at Juniper: October read, open discussion, by Margin Notes, 9 to 11.pm, 14 of 20 going$/,
      }),
    );
    expect(act.onEvent).toHaveBeenCalledWith('read');
    expect(screen.queryByTestId('top-verify')).toBeNull();
  });

  it('says Today before 5 pm, Tomorrow, and else the day', async () => {
    await show({ top: card({ startsAt: at('2026-10-29', '16:59') }) });
    expect(screen.getByText('Today at Juniper')).toBeOnTheScreen();
    await show({
      top: card({ startsAt: at('2026-10-30', '19:00'), endsAt: at('2026-10-30', '21:00') }),
    });
    expect(screen.getByText('Tomorrow at Juniper')).toBeOnTheScreen();
    await show({ top: LOOP, week: [] });
    expect(screen.getByText('Sat 31 Oct at Oakline')).toBeOnTheScreen();
    expect(screen.getByTestId('top-line')).toHaveTextContent(/6 to 8.am · 31 of 40 going$/);
  });

  it('says how the person stands with it where something waits', async () => {
    await show({ top: card({ mine: { status: 'waitlist', position: 1 } }) });
    expect(screen.getByTestId('top-line')).toHaveTextContent(/· Waitlist$/);
    expect(screen.queryByText(/14 of 20/)).toBeNull();
  });

  it('is left out with its street when nothing is planned, and when it is over', async () => {
    await show({ top: null, week: [] });
    expect(screen.queryByTestId('event-street', drawn)).toBeNull();
    expect(screen.queryByText('Later this week')).toBeNull();
    expect(headings()[1]).toBe('Your communities');
    await show({ top: card({ endsAt: at('2026-10-29', '16:30') }) });
    expect(screen.queryByTestId('event-street', drawn)).toBeNull();
  });
});

describe('the rows', () => {
  it('come in the order of 12.1, with the day, the time and the café', async () => {
    await show({});
    expect(headings()).toEqual([
      'Communities',
      'Later this week',
      'Your communities',
      'Others to discover',
    ]);
    const week = within(screen.getByTestId('later-this-week'));
    expect(week.getByText(/^Sat 31 Oct, 6.am · Oakline$/)).toBeOnTheScreen();
    expect(week.getByText('31 going')).toBeOnTheScreen();
    expect(week.getByText('Waitlist')).toBeOnTheScreen();
    const mine = within(screen.getByTestId('your-communities'));
    expect(mine.getByText(/^Next: tonight, 9.pm$/)).toBeOnTheScreen();
    expect(mine.getByText(/^Next: Sat 31 Oct, 6.am$/)).toBeOnTheScreen();
    expect(screen.getByText('Board games · meets at Lantern')).toBeOnTheScreen();
    // Nothing at all while fewer than three communities have had guests.
    expect(screen.queryByText(/Most visited/)).toBeNull();
    await fireEvent.press(screen.getByTestId('week-loop'));
    expect(act.onEvent).toHaveBeenCalledWith('loop');
    await fireEvent.press(screen.getByTestId('mine-ns'));
    expect(act.onCommunity).toHaveBeenCalledWith('ns');
  });

  it('has the three most visited after your communities, and the way to all of them', async () => {
    await show({}, { visited: VISITED });
    expect(headings()).toEqual([
      'Communities',
      'Later this week',
      'Your communities',
      'Most visited this month',
      'Others to discover',
    ]);
    const most = within(screen.getByTestId('most-visited'));
    expect(most.getAllByText(/^#\d$/).map((t) => t.props.children)).toEqual(['#1', '#2', '#3']);
    expect(most.getByText('64 guests')).toBeOnTheScreen();
    expect(most.queryByText('Second Draft')).toBeNull();
    expect(most.queryByText(/event|Yours|point|season/i)).toBeNull();
    await fireEvent.press(most.getByRole('button', { name: 'Number 2, Margin Notes, 41 guests' }));
    expect(act.onCommunity).toHaveBeenCalledWith('mn');
    await fireEvent.press(most.getByRole('button', { name: /^See all/ }));
    expect(act.onMostVisited).toHaveBeenCalled();
  });

  it('has no most visited where the server sends none', async () => {
    await show({}, { visited: { month: '2026-10', communities: [] } });
    expect(screen.queryByTestId('most-visited')).toBeNull();
    expect(headings()).not.toContain('Most visited this month');
  });

  it('discover by a kind', async () => {
    await show({});
    await fireEvent.press(screen.getByTestId('chip-Writing'));
    expect(screen.getByTestId('discover-sd')).toBeOnTheScreen();
    expect(screen.queryByTestId('discover-tb')).toBeNull();
    await fireEvent.press(screen.getByTestId('chip-Poetry'));
    expect(screen.getByText('No other communities of this kind yet.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('chip-All'));
    expect(screen.getByTestId('discover-tb')).toBeOnTheScreen();
  });

  it('with nothing joined: what is on this week, then what joining does, then all of them', async () => {
    await show({ mine: [] });
    expect(headings()).toEqual(['Communities', 'Later this week', 'Communities to join']);
    expect(screen.getByText("You haven't joined a community yet")).toBeOnTheScreen();
    expect(screen.getByText('Join one and its events show here and on the map.')).toBeOnTheScreen();
  });

  it('with the largest text what stands at the right goes under the words', async () => {
    await show({}, {}, 2);
    const row = screen.getByTestId('week-loop');
    const words = row.children[1] as typeof row;
    expect(within(words).getByText('31 going')).toBeOnTheScreen();
    expect(row.children).toHaveLength(2);
  });
});

describe('what needs you stands right under the event', () => {
  it('the communities you run: the one thing that waits, those first, and no +', async () => {
    await show(
      {
        mine: [],
        managed: [
          row(RUNNERS, LOOP, 'member'),
          row(MARGIN, READ, 'member'),
          row(BOARDS, null, 'member'),
        ],
      },
      { needs: { mn: { kind: 'people', count: 2 } } },
    );
    expect(headings()[1]).toBe('Managed by you');
    const managed = within(screen.getByTestId('managed'));
    expect(managed.getAllByRole('button').map((b) => String(b.props.accessibilityLabel))).toEqual([
      'Margin Notes, 2 people waiting for your answer',
      expect.stringMatching(/^Night Shift Runners, Next: Sat 31 Oct, 6.am$/),
      'Tuesday Boards, No event planned',
    ]);
    expect(screen.queryByTestId('submit-community')).toBeNull();
    // They are in one: nothing about joining.
    expect(screen.queryByTestId('communities-none')).toBeNull();
  });

  it('a café that has not answered', async () => {
    await show(
      { managed: [row(MARGIN, READ)] },
      { needs: { mn: { kind: 'cafe', cafe: 'Juniper' } } },
    );
    expect(screen.getByText('Juniper has not answered yet')).toBeOnTheScreen();
  });

  it('a request that waits, in place of the +', async () => {
    await show({ request: REQUEST, mine: [] });
    expect(headings()[1]).toBe('Your request');
    expect(screen.getByText("We're looking at it")).toBeOnTheScreen();
    expect(screen.queryByTestId('submit-community')).toBeNull();
    await fireEvent.press(screen.getByTestId('community-waiting'));
    expect(act.onRequest).toHaveBeenCalled();
  });

  it('the + is there for somebody who runs nothing and waits for nothing', async () => {
    await show({});
    await fireEvent.press(screen.getByRole('button', { name: 'Submit your community' }));
    expect(act.onSubmit).toHaveBeenCalled();
  });
});

describe('somebody who may not know where', () => {
  const locked = {
    top: dayOnly(READ, 'Gulberg III', true),
    week: [dayOnly(LOOP, 'DHA Phase 5', true)],
    mine: [row(MARGIN, dayOnly(READ, 'Gulberg III', true), 'member')],
  };

  it('sees the street without a café, the day, the area and the way to verify', async () => {
    await show(locked);
    // Never "Tonight": the word would say something about the time.
    expect(screen.getByText('Today in Gulberg III')).toBeOnTheScreen();
    expect(screen.getByTestId('top-line')).toHaveTextContent('Margin Notes');
    expect(screen.queryByTestId('ground-light', drawn)).toBeNull();
    expect(screen.getByText('Sat 31 Oct · DHA Phase 5')).toBeOnTheScreen();
    expect(screen.getByText('Next: today')).toBeOnTheScreen();
    expect(screen.queryByText(/ going$|\d.(am|pm)|Juniper|Oakline/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Verify to see where' }));
    expect(act.onVerify).toHaveBeenCalled();
    expect(act.onEvent).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('top-event'));
    expect(act.onEvent).toHaveBeenCalledWith('read');
  });

  it('is told that the team looks, or to sign in first', async () => {
    await show(locked, { checking: true });
    expect(screen.getByText('Our team is checking your video')).toBeOnTheScreen();
    expect(screen.queryByTestId('top-verify')).toBeNull();
    const onSignIn = jest.fn();
    await show({ ...locked, mine: [], signedIn: false }, { onSignIn });
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in to see where' }));
    expect(onSignIn).toHaveBeenCalled();
    expect(screen.queryByTestId('communities-none')).toBeNull();
    expect(screen.queryByTestId('submit-community')).toBeNull();
  });

  it('does not hear of the map with nothing joined', async () => {
    await show({ ...locked, mine: [] });
    expect(screen.getByText('Join one and its events show here.')).toBeOnTheScreen();
  });
});

describe('without an answer', () => {
  it('shows a saved copy with no time, no café and no number', async () => {
    const copy = {
      ...TAB,
      top: dayOnly(READ, 'Lahore', false),
      week: [dayOnly(LOOP, 'Lahore', false)],
      mine: [row(MARGIN, dayOnly(READ, 'Lahore', false), 'member')],
    };
    await show({}, { loaded: { status: 'ready', data: copy, asOf: NOW.getTime() - 60_000 } });
    expect(screen.getByTestId('saved-line')).toBeOnTheScreen();
    expect(screen.getByText('Today in Lahore')).toBeOnTheScreen();
    expect(screen.queryByTestId('ground-light', drawn)).toBeNull();
    expect(screen.queryByTestId('top-verify')).toBeNull();
    // The line over it says since when it is old: only the event and the rows are asked.
    for (const part of ['top-event', 'later-this-week', 'your-communities']) {
      expect(
        within(screen.getByTestId(part)).queryByText(/going|\d.(am|pm)|Juniper|Oakline/),
      ).toBeNull();
    }
  });

  it('says so with no copy, and asks to sign in with nobody signed in', async () => {
    await show({}, { loaded: { status: 'error' } });
    expect(screen.queryByText('Later this week')).toBeNull();
    expect(screen.queryByTestId('event-street', drawn)).toBeNull();
    await show({}, { loaded: { status: 'ready', data: null }, onSignIn: jest.fn() });
    expect(screen.getByTestId('communities-sign-in')).toBeOnTheScreen();
  });
});
