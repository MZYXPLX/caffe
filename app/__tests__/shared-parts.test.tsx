import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Coffee, WalletCards } from 'lucide-react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { BlockTop } from '../src/components/map/BlockTop';

import {
  ChallengeCard,
  EmptyState,
  EventButton,
  LeaderboardRow,
  LeaderboardSwitch,
  NotificationRow,
  ordinal,
  StatusChip,
  Toast,
  TOAST_MS,
  TopBar,
  type EventButtonState,
} from '../src/components/ui';
import { TextScalePreviewContext } from '../src/components/ui/textScale';
import { colors } from '../src/theme';

const flat = (style: unknown) => StyleSheet.flatten(style as never) ?? {};

describe('Status chip (board 3.1)', () => {
  it('draws Open plain: surface-inner with white text', async () => {
    await render(<StatusChip status="open" testID="chip" />);
    expect(flat(screen.getByTestId('chip').props.style).backgroundColor).toBe(colors.surfaceInner);
  });
});

describe('Top bar', () => {
  it('shows the title as a header and a back button only when pushed', async () => {
    const onBack = jest.fn();
    await render(<TopBar kind="pushed" title="Grove Coffee" onBack={onBack} />);
    expect(screen.getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  it('reads an error out as an alert and leaves after 4 seconds', async () => {
    jest.useFakeTimers();
    const onDone = jest.fn();
    await render(
      <Toast tone="danger" icon={Coffee} message="That code has expired." onDone={onDone} />,
    );
    expect(screen.getByRole('alert', { name: 'That code has expired.' })).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(TOAST_MS);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

describe('Leaderboard', () => {
  it('hides a hidden member’s name but keeps their XP', async () => {
    await render(<LeaderboardRow place={49} name="Real Name" xp={860} kind="hidden" />);
    expect(screen.queryByText('Real Name')).toBeNull();
    expect(screen.getByText('A Commotion member')).toBeOnTheScreen();
    expect(screen.getByText('860 XP')).toBeOnTheScreen();
  });

  it('marks your own row with a 2px cyan border and how far behind you are', async () => {
    await render(
      <LeaderboardRow
        place={47}
        name="Ayesha Rana"
        xp={2480}
        kind="you"
        behind="30 XP behind #46"
        testID="row"
      />,
    );
    const style = flat(screen.getByTestId('row').props.style);
    expect(style.borderColor).toBe(colors.cyan);
    expect(style.borderWidth).toBe(2);
    expect(screen.getByText('Ayesha Rana (you)')).toBeOnTheScreen();
    expect(screen.getByText('2,480 XP')).toBeOnTheScreen();
  });

  it('switches between People and Challenges', async () => {
    const onChange = jest.fn();
    await render(<LeaderboardSwitch value="people" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: 'People' })).toBeSelected();
    fireEvent.press(screen.getByRole('tab', { name: 'Challenges' }));
    expect(onChange).toHaveBeenCalledWith('challenges');
  });

  it.each(['people', 'challenges'] as const)(
    'gives each word its own width with large text, so none is cut (%s chosen)',
    async (value) => {
      await render(
        <TextScalePreviewContext.Provider value={2}>
          <LeaderboardSwitch value={value} onChange={() => {}} testID="switch" />
        </TextScalePreviewContext.Provider>,
      );
      for (const key of ['people', 'challenges']) {
        expect(flat(screen.getByTestId(`switch-${key}`).props.style)).toMatchObject({
          flexGrow: 1,
          flexBasis: 'auto',
        });
      }
      expect(screen.getByText('Challenges')).toBeOnTheScreen();
    },
  );

  it('keeps equal segments at the usual text size (board 3.3)', async () => {
    // The phone Jest stands in for has its text at 200%.
    const window = Dimensions.get('window');
    Dimensions.set({ window: { ...window, fontScale: 1 } });
    try {
      await render(<LeaderboardSwitch value="challenges" onChange={() => {}} testID="switch" />);
      for (const key of ['people', 'challenges']) {
        expect(flat(screen.getByTestId(`switch-${key}`).props.style).flexBasis).toBe(0);
      }
    } finally {
      Dimensions.set({ window });
    }
  });
});

describe('Challenge card', () => {
  it('shows progress and turns cyan when complete', async () => {
    await render(
      <ChallengeCard
        title="Check in before 9 am 4 times"
        xp={80}
        done={4}
        total={4}
        progress="Complete · 4 of 4"
        when="Done 24 Oct"
        complete
        testID="challenge"
      />,
    );
    expect(flat(screen.getByTestId('challenge').props.style).borderColor).toBe(colors.cyan);
    expect(screen.getByText('+80 XP added')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        'Check in before 9 am 4 times, +80 XP added, Complete · 4 of 4, Done 24 Oct',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Notification row and empty state', () => {
  it('says a notification is unread', async () => {
    await render(<NotificationRow icon={Coffee} title="2 punches added" time="8:14 pm" unread />);
    expect(
      screen.getByRole('button', { name: 'Unread, 2 punches added, 8:14 pm' }),
    ).toBeOnTheScreen();
  });

  it('offers one action on an empty list', async () => {
    const onPress = jest.fn();
    await render(
      <EmptyState
        icon={WalletCards}
        title="No punch cards yet"
        body="Check in at a partner café and its card appears here."
        action={{ label: 'Find a café', onPress }}
      />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Find a café' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Event button (board 3.7)', () => {
  const cases: [EventButtonState, string][] = [
    [{ kind: 'open' }, 'Going'],
    [{ kind: 'open', price: 'Rs 500' }, 'Going, Rs 500'],
    [{ kind: 'going' }, "You're going"],
    [{ kind: 'here', until: '11 pm' }, 'On now, until 11 pm'],
    [{ kind: 'walkIn', placesLeft: 6, until: '11 pm' }, 'Walk-ins welcome. 6 places left.'],
    [{ kind: 'walkIn', placesLeft: 1, until: '11 pm' }, 'Walk-ins welcome. 1 place left.'],
    [{ kind: 'full', capacity: 20 }, 'Join the waitlist'],
    [{ kind: 'full', capacity: 20, waitlist: false }, 'All 20 places are taken'],
    [{ kind: 'waitlisted', position: 3 }, "You're 3rd on the waitlist"],
    [{ kind: 'approval' }, 'Request to join'],
    [{ kind: 'requested' }, 'Request sent'],
    [{ kind: 'declined' }, 'The organisers could not give you a place'],
    [{ kind: 'pay', deadline: null }, 'Pay for your place'],
    [{ kind: 'paymentSent' }, 'See your payment'],
    [{ kind: 'cancelled', by: 'Zara Iqbal', date: '27 Oct' }, 'This event is cancelled'],
    [{ kind: 'cancelled', by: 'Commotion', date: '27 Oct' }, 'Cancelled by Commotion'],
    [{ kind: 'over', community: 'Margin Notes', next: true }, 'See the next Margin Notes event'],
    [{ kind: 'over', community: 'Margin Notes' }, 'See Margin Notes'],
  ];

  it.each(cases)('says each state: %j', async (state, words) => {
    await render(<EventButton state={state} />);
    expect(screen.getByText(words)).toBeOnTheScreen();
  });

  it('has an action where the state has one', async () => {
    const onPress = jest.fn();
    await render(<EventButton state={{ kind: 'going' }} onGive={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Cancel my place' }));
    expect(onPress).toHaveBeenCalled();
  });

  it.each<EventButtonState>([
    { kind: 'declined' },
    { kind: 'full', capacity: 20, waitlist: false },
    { kind: 'cancelled', by: 'Commotion' },
  ])('has no button where there is nothing to do: %j', async (state) => {
    await render(<EventButton state={state} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('writes places in the waitlist as ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '103rd',
    ]);
  });
});

describe('The street behind a page (board 3.10)', () => {
  it('keeps the block top out of the way of touches and screen readers', async () => {
    await render(<BlockTop width={390} testID="top" />);
    const top = screen.getByTestId('top', { includeHiddenElements: true });
    expect(top).toHaveProp('pointerEvents', 'none');
    expect(top).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    expect(flat(top.props.style).height).toBe(220);
  });
});
