// The counter on a low phone (360 by 640, piece 6): the pad and Add stay in reach, so what stands above
// them has to fit there or be brought into view. The dots of a PIN, a wrong PIN and the line that says what
// Add will do were once hidden under them.
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { PinStep, type PinAnswer } from '../src/components/counter/PinStep';
import { RewardDigits } from '../src/components/staff/RewardDigits';
import { ScanResult } from '../src/components/staff/ScanResult';
import { digitsCopy } from '../src/lib/staffCopy';
import { turnOffCopy } from '../src/lib/counter';
import type { CounterSource } from '../src/lib/counterSource';

let mockWindow = { width: 360, height: 640, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('../src/lib/counterSource', () => ({ useCounterNow: () => 0 }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const low = { width: 360, height: 640, scale: 2, fontScale: 1 };
const drawn = { width: 390, height: 844, scale: 3, fontScale: 1 };
const nothing = () => {};
/** The person's initials in the circle: a picture, which no screen reader reads. */
const picture = () => screen.queryByText('HS', { includeHiddenElements: true });
/** What is always in reach. Everything else scrolls away under it when there is no room. */
const pinned = (testID = 'counter-actions') => within(screen.getByTestId(testID));
/** Scrolling to the end of what stands above the pinned actions, where the screen says what happened. */
const toEnd = (ScrollView as unknown as { prototype: { scrollToEnd: jest.Mock } }).prototype
  .scrollToEnd;

async function pin(
  turnsOff: boolean,
  answer: PinAnswer = { status: 'ok' },
  blockedUntil: number | null = null,
) {
  await render(
    <PinStep
      source={{ now: () => 0 } as CounterSource}
      cafeName="Larkspur Coffee"
      member={{ id: 'h', displayName: 'Hina Saleem', role: 'owner' }}
      turnsOff={turnsOff}
      check={async () => answer}
      blockedUntil={blockedUntil}
      onBlocked={nothing}
      onActivity={nothing}
      onBack={nothing}
      onRevoked={nothing}
      onRefused={nothing}
    />,
  );
}

async function scanned() {
  await render(
    <ScanResult
      cafeName="Larkspur Coffee"
      moves={false}
      onActivity={nothing}
      scan={{
        status: 'ok',
        customerName: 'Ayesha Rana',
        card: {
          brandName: 'Larkspur Coffee',
          slots: 6,
          gives: '1 free drink',
          punches: 4,
          rewards: [],
        },
        isStaffHere: false,
        alreadyRecorded: false,
        maxDrinks: 20,
        phoneMasked: null,
        memberSince: '2026-09-03T10:00:00+00:00',
      }}
      onAdd={async () => undefined}
      onRedeem={async () => undefined}
      onAddDrinks={nothing}
      onDone={nothing}
    />,
  );
}

beforeEach(() => {
  mockWindow = low;
  toEnd.mockClear();
});

describe('turning counter mode off', () => {
  it('keeps the dots and who can do it above the pad: no picture, and the other way after them', async () => {
    await pin(true);
    expect(picture()).toBeNull();
    expect(screen.getByText('PIN for Hina Saleem')).toBeOnTheScreen();
    expect(pinned().queryByText(turnOffCopy.otherWay)).toBeNull();
    expect(screen.getByText(turnOffCopy.otherWay)).toBeOnTheScreen();
  });

  it('is as drawn where there is room', async () => {
    mockWindow = drawn;
    await pin(true);
    expect(picture()).not.toBeNull();
    expect(pinned().getByText(turnOffCopy.otherWay)).toBeOnTheScreen();
  });

  it('brings a wrong PIN into view, with nothing after it', async () => {
    await pin(true, { status: 'wrongPin', attemptsLeft: 4 });
    expect(toEnd).not.toHaveBeenCalled();
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('pin-pad-2'));
    expect(await screen.findByTestId('counter-pin-error')).toHaveTextContent(
      /^Wrong PIN\. 4 tries/,
    );
    expect(toEnd).toHaveBeenCalled();
    expect(screen.queryByText(turnOffCopy.otherWay)).toBeNull();
  });
});

describe('the start of a shift', () => {
  it('gives the picture’s room to the dots with the largest text, and brings a wrong PIN into view', async () => {
    await pin(false);
    expect(picture()).not.toBeNull();
    await screen.unmount();
    mockWindow = { ...low, fontScale: 2 };
    await pin(false, { status: 'wrongPin', attemptsLeft: 4 });
    expect(picture()).toBeNull();
    expect(screen.getByTestId('pin-pad-dots')).toBeOnTheScreen();
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('pin-pad-2'));
    expect(await screen.findByTestId('counter-pin-error')).toBeOnTheScreen();
    expect(toEnd).toHaveBeenCalled();
  });

  it('dims the pad of somebody who is blocked, and gives the reason its room with the largest text', async () => {
    await pin(false, undefined, 4 * 60_000);
    expect(screen.getByTestId('counter-pin-blocked')).toBeOnTheScreen();
    expect(pinned().getByTestId('pin-pad')).toBeOnTheScreen();
    await screen.unmount();
    mockWindow = { ...low, fontScale: 2 };
    await pin(false, undefined, 4 * 60_000);
    expect(screen.getByTestId('counter-pin-blocked')).toBeOnTheScreen();
    expect(screen.queryByTestId('pin-pad')).toBeNull();
    expect(pinned().getByTestId('counter-back-to-names')).toBeOnTheScreen();
  });
});

describe('the digits of a reward', () => {
  /** The words and the digits above the pad, from the top. */
  const above = () =>
    screen
      .getAllByTestId(/^digits-(typed|lead)$/)
      .map((node) => (node.props as { testID: string }).testID);
  const digits = (waits?: number) =>
    render(
      <RewardDigits
        cafeName="Larkspur Coffee"
        now={() => 0}
        onActivity={nothing}
        onTyped={async () => ({ tone: 'caution', text: digitsCopy.wrong.text, waits })}
        onBack={nothing}
      />,
    );

  it('stand first where there is little room, and as they were where there is more', async () => {
    await digits();
    expect(above()).toEqual(['digits-typed', 'digits-lead']);
    await screen.unmount();
    mockWindow = drawn;
    await digits();
    expect(above()).toEqual(['digits-lead', 'digits-typed']);
  });

  it('go while they cannot be typed, and with the largest text the pad as well', async () => {
    await digits(240);
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('digits-pad-1'));
    expect(await screen.findByTestId('digits-said')).toHaveTextContent(/^Too many wrong codes\./);
    expect(screen.queryByTestId('digits-typed')).toBeNull();
    expect(screen.getByTestId('digits-pad')).toBeOnTheScreen();
    await screen.unmount();
    mockWindow = { ...low, fontScale: 2 };
    await digits(240);
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('digits-pad-1'));
    expect(await screen.findByTestId('digits-said')).toHaveTextContent(/^Too many wrong codes\./);
    expect(screen.queryByTestId('digits-pad')).toBeNull();
    expect(pinned().getByTestId('digits-to-scanner')).toBeOnTheScreen();
  });

  it('brings what was said about them into view', async () => {
    await render(
      <RewardDigits
        cafeName="Larkspur Coffee"
        now={() => 0}
        onActivity={nothing}
        onTyped={async () => ({ tone: 'caution', text: 'No reward here has that code now.' })}
        onBack={nothing}
      />,
    );
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('digits-pad-1'));
    expect(await screen.findByTestId('digits-said')).toBeOnTheScreen();
    expect(toEnd).toHaveBeenCalled();
  });
});

describe('the drinks of an order', () => {
  it('leaves the room under them to what Add will do: the cross cancels', async () => {
    await scanned();
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 1 punch. Card goes to 5 of 6.',
    );
    expect(pinned('staff-actions').getByTestId('scan-add')).toBeOnTheScreen();
    expect(screen.queryByTestId('scan-cancel')).toBeNull();
    expect(screen.getByLabelText('Cancel and scan again')).toBeOnTheScreen();
  });

  it('has Cancel where there is room', async () => {
    mockWindow = drawn;
    await scanned();
    expect(pinned('staff-actions').getByTestId('scan-cancel')).toBeOnTheScreen();
  });
});
