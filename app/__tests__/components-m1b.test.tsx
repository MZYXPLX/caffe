import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text as RNText } from 'react-native';

import { Hut } from '../src/components/map/Hut';
import { hutLabel, hutLook, hutSize } from '../src/components/map/hutLook';
import {
  CheckInCode,
  CodeTimer,
  communityInitials,
  CommunityMark,
  DEFAULT_MAX_DRINKS,
  formatSeconds,
  Heading,
  MiniPunchRow,
  punchCounts,
  QrCode,
  qrModules,
  Sheet,
  sheetOffsets,
  snapAfterDrag,
  StaffBand,
  Stepper,
  TabBar,
  TABS,
  Text,
  TextScalePreviewContext,
} from '../src/components/ui';
import {
  borderWidth,
  colors,
  communityMarkSize,
  HEADING_MAX_FONT_SCALE,
  opacity,
  radii,
  tapTarget,
  typeScale,
} from '../src/theme';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

function flat(element: { props: { style?: unknown } }) {
  return StyleSheet.flatten(element.props.style as never) ?? {};
}

describe('Text scaling', () => {
  it('caps Lora headings at 150% so long words do not break mid-word', async () => {
    await render(
      <>
        <Heading>Component gallery</Heading>
        <Text>Body text</Text>
      </>,
    );
    expect(HEADING_MAX_FONT_SCALE).toBe(1.5);
    expect(screen.getByText('Component gallery').props.maxFontSizeMultiplier).toBe(1.5);
    expect(screen.getByText('Body text').props.maxFontSizeMultiplier).toBeUndefined();
  });

  it('previews 200% text on the web, capped like the phone caps it', async () => {
    await render(
      <TextScalePreviewContext.Provider value={2}>
        <Heading>Your cards</Heading>
        <Text>Body text</Text>
      </TextScalePreviewContext.Provider>,
    );
    expect(screen.getByText('Your cards')).toHaveStyle({
      fontSize: typeScale.headline.fontSize * 1.5,
      lineHeight: typeScale.headline.lineHeight * 1.5,
    });
    expect(screen.getByText('Body text')).toHaveStyle({ fontSize: 32, lineHeight: 48 });
  });
});

describe('TabBar', () => {
  it('has the five tabs in order', async () => {
    await render(<TabBar active="explore" />);
    expect(TABS.map((t) => t.label)).toEqual([
      'Home',
      'Explore',
      'Communities',
      'Wallet',
      'Leaderboard',
    ]);
    expect(screen.getAllByRole('tab')).toHaveLength(5);
  });

  it('marks the active tab selected, with a white 600 label, not filled', async () => {
    await render(<TabBar active="wallet" />);
    const wallet = screen.getByRole('tab', { name: 'Wallet' });
    expect(wallet).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Home' })).not.toBeSelected();
    expect(flat(wallet).backgroundColor).toBeUndefined();
    expect(screen.getByText('Wallet')).toHaveStyle({
      fontSize: 12,
      color: colors.text,
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
    });
    expect(screen.getByText('Home')).toHaveStyle({
      color: colors.textMuted,
      fontFamily: 'AtkinsonHyperlegibleNext_400Regular',
    });
  });

  it('gives every tab at least a 48 tap target', async () => {
    await render(<TabBar active="home" />);
    for (const tab of screen.getAllByRole('tab')) {
      expect(flat(tab).minHeight).toBeGreaterThanOrEqual(tapTarget.regular);
    }
  });

  it('calls onSelect with the tab key', async () => {
    const onSelect = jest.fn();
    await render(<TabBar active="home" onSelect={onSelect} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Leaderboard' }));
    expect(onSelect).toHaveBeenCalledWith('leaderboard');
  });
});

describe('StaffBand', () => {
  it('shows "Staff mode" and the café name on the action colour', async () => {
    await render(<StaffBand cafeName="Grove Coffee" testID="band" />);
    expect(screen.getByTestId('band')).toHaveStyle({ backgroundColor: colors.action });
    expect(screen.getByRole('header', { name: 'Staff mode · Grove Coffee' })).toBeOnTheScreen();
    expect(screen.getByText('Staff mode · Grove Coffee')).toHaveStyle({ color: colors.onAction });
  });
});

describe('MiniPunchRow', () => {
  it('draws one dot per slot, pink for punches', async () => {
    await render(<MiniPunchRow punches={4} slots={6} testID="row" />);
    expect(screen.getAllByTestId('row-dot-on')).toHaveLength(4);
    expect(screen.getAllByTestId('row-dot-off')).toHaveLength(2);
    expect(screen.getAllByTestId('row-dot-on')[0]).toHaveStyle({ backgroundColor: colors.pink });
    expect(screen.getAllByTestId('row-dot-off')[0]).toHaveStyle({ borderColor: colors.line });
    expect(screen.getByRole('image', { name: '4 of 6 punches' })).toBeOnTheScreen();
    expect(screen.getByText('4 of 6')).toHaveStyle({ color: colors.pink });
  });

  it('says Reward ready when full', async () => {
    await render(<MiniPunchRow punches={12} slots={12} />);
    expect(screen.getByText('Reward ready')).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: 'Card full, reward ready' })).toBeOnTheScreen();
  });

  it('keeps slots between 6 and 12 and punches within the card', () => {
    expect(punchCounts(3, 4)).toEqual({ have: 3, total: 6, full: false });
    expect(punchCounts(20, 14)).toEqual({ have: 12, total: 12, full: true });
    expect(punchCounts(-1, 8)).toEqual({ have: 0, total: 8, full: false });
  });
});

describe('Hut', () => {
  it('uses the tone colour for each state and no other', () => {
    expect(hutLook({ tone: 'pink' }).glass).toBe(colors.pink);
    expect(hutLook({ tone: 'lime' }).glass).toBe(colors.lime);
    expect(hutLook({ tone: 'cyan' }).glass).toBe(colors.cyan);
  });

  it('puts the halo out and dims the glass when closed', () => {
    expect(hutLook({ tone: 'cyan' }).haloOpacity).toBeGreaterThan(0);
    const closed = hutLook({ tone: 'cyan', closed: true });
    expect(closed.haloOpacity).toBe(0);
    expect(closed.strips).toBe(0);
    expect(closed.top).toBeLessThan(1);
  });

  it('shows the ring, sparkle and stack only when asked', () => {
    const plain = hutLook({ tone: 'pink' });
    expect([plain.ring, plain.sparkleOpacity, plain.stack]).toEqual([0, 0, 0]);
    const all = hutLook({ tone: 'pink', selected: true, rewardReady: true, cluster: true });
    expect(all.ring).toBe(1);
    expect(all.sparkleOpacity).toBe(1);
    expect(all.stack).toBeGreaterThan(0);
  });

  it('keeps the canvas ratio', () => {
    expect(hutSize()).toEqual({ width: 96, height: 101 });
    expect(hutSize(112)).toEqual({ width: 112, height: 118 });
  });

  it('says what the colour means to screen readers', async () => {
    expect(hutLabel('Oakline', { tone: 'lime', closed: true })).toBe(
      'Oakline, counts toward a challenge, closed',
    );
    await render(<Hut name="Grove Coffee" tone="pink" rewardReady />);
    expect(
      screen.getByRole('image', { name: 'Grove Coffee, you hold a card here, reward ready' }),
    ).toBeOnTheScreen();
  });
});

describe('CommunityMark', () => {
  it('shows Lora initials in a 2px text ring on bg until there is a mark', async () => {
    await render(<CommunityMark name="Margin Notes" testID="mark" />);
    const mark = screen.getByTestId('mark');
    expect(mark).toHaveStyle({
      width: communityMarkSize.list,
      height: communityMarkSize.list,
      borderRadius: communityMarkSize.list / 2,
      borderWidth: borderWidth.strong,
      borderColor: colors.text,
      backgroundColor: colors.bg,
      opacity: 1,
    });
    expect(screen.getByText('MN')).toHaveStyle({ fontFamily: 'Lora_500Medium' });
    expect(screen.getByRole('image', { name: 'Margin Notes' })).toBeOnTheScreen();
  });

  it('floats at full brightness today and 50% later this week', async () => {
    await render(
      <>
        <CommunityMark name="Margin Notes" size="map" event="today" testID="today" />
        <CommunityMark name="Tuesday Boards" size="map" event="thisWeek" testID="later" />
      </>,
    );
    expect(screen.getByTestId('today')).toHaveStyle({ opacity: 1, width: 32 });
    expect(screen.getByTestId('later')).toHaveStyle({ opacity: opacity.later });
    expect(screen.getByRole('image', { name: 'Tuesday Boards, event this week' })).toBeTruthy();
  });

  it('takes initials from the main words', () => {
    expect(communityInitials('Margin Notes')).toBe('MN');
    expect(communityInitials('Night Shift Runners')).toBe('NS');
    expect(communityInitials('The Second Draft')).toBe('SD');
    expect(communityInitials('Verse')).toBe('V');
  });

  it('has a 48 tap area when pressable', async () => {
    const onPress = jest.fn();
    await render(<CommunityMark name="Open Verse" size="map" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Open Verse' });
    expect(flat(button).minHeight).toBe(tapTarget.regular);
    expect(flat(button).minWidth).toBe(tapTarget.regular);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('QrCode and CodeTimer', () => {
  it('encodes a string into a square of modules with finder patterns', () => {
    const rows = qrModules('caffe-gallery-sample-0001');
    expect(rows.length).toBeGreaterThanOrEqual(21);
    rows.forEach((row) => expect(row).toHaveLength(rows.length));
    // Top-left finder: a dark 7 by 7 ring.
    expect(rows[0].slice(0, 7)).toEqual([true, true, true, true, true, true, true]);
    expect(rows[1][1]).toBe(false);
    expect(qrModules('a')).not.toEqual(qrModules('b'));
  });

  it('draws on a white tile, radius 16, and dims when expired', async () => {
    await render(
      <>
        <QrCode value="one" testID="live" />
        <QrCode value="one" expired testID="old" />
      </>,
    );
    expect(screen.getByTestId('live')).toHaveStyle({
      backgroundColor: colors.qrLight,
      borderRadius: radii.inner,
      width: 240,
      opacity: 1,
    });
    expect(screen.getByTestId('old')).toHaveStyle({ opacity: opacity.expired });
    expect(screen.getByRole('image', { name: 'Expired check-in code' })).toBeOnTheScreen();
  });

  it('fills the pink timer bar from the seconds left', async () => {
    await render(<CodeTimer secondsLeft={18} testID="timer" />);
    expect(screen.getByTestId('timer-fill')).toHaveStyle({
      width: '60%',
      backgroundColor: colors.pink,
    });
    expect(screen.getByText('0:18')).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: 'Time until a new code' })).toHaveProp(
      'accessibilityValue',
      { min: 0, max: 30, now: 18 },
    );
  });

  it('formats seconds and clamps the timer', async () => {
    expect(formatSeconds(18)).toBe('0:18');
    expect(formatSeconds(75)).toBe('1:15');
    expect(formatSeconds(-3)).toBe('0:00');
    await render(<CheckInCode value="x" secondsLeft={45} testID="pass" />);
    expect(screen.getByTestId('pass-timer-fill')).toHaveStyle({ width: '100%' });
  });
});

describe('Stepper', () => {
  it('defaults to 1 to 20 drinks (D23) with 56 buttons', async () => {
    expect(DEFAULT_MAX_DRINKS).toBe(20);
    await render(<Stepper value={2} onChange={() => undefined} />);
    for (const name of ['One fewer drink', 'One more drink']) {
      const button = screen.getByRole('button', { name });
      expect(flat(button)).toMatchObject({ width: tapTarget.staff, height: tapTarget.staff });
    }
    expect(screen.getByRole('adjustable', { name: 'Drinks in this order' })).toHaveProp(
      'accessibilityValue',
      { min: 1, max: 20, now: 2, text: '2' },
    );
  });

  it('shows the number at 22/28 with tabular figures', async () => {
    await render(<Stepper value={3} onChange={() => undefined} />);
    expect(screen.getByText('3')).toHaveStyle({
      fontSize: 22,
      lineHeight: 28,
      fontVariant: ['tabular-nums'],
    });
  });

  it('steps within min and max', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<Stepper value={1} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'One fewer drink' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'One more drink' }));
    expect(onChange).toHaveBeenLastCalledWith(2);
    await rerender(<Stepper value={20} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'One more drink' })).toBeDisabled();
    await rerender(<Stepper value={5} max={5} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'One more drink' })).toBeDisabled();
  });

  it('allows 0 for event scans and answers screen reader actions', async () => {
    const onChange = jest.fn();
    await render(<Stepper value={1} min={0} onChange={onChange} />);
    const group = screen.getByRole('adjustable');
    await fireEvent(group, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenLastCalledWith(0);
    await fireEvent(group, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(2);
  });
});

describe('Sheet', () => {
  it('peeks at 40% of its parent and opens to the top', () => {
    expect(sheetOffsets(1000)).toEqual({ peek: 600, full: 8 });
    expect(sheetOffsets(500, 0.5)).toEqual({ peek: 250, full: 8 });
  });

  it('snaps to the nearer position, or the way it was flicked', () => {
    const offsets = { peek: 600, full: 8 };
    expect(snapAfterDrag(500, 0, offsets)).toBe('peek');
    expect(snapAfterDrag(200, 0, offsets)).toBe('full');
    expect(snapAfterDrag(550, -1, offsets)).toBe('full');
    expect(snapAfterDrag(50, 1, offsets)).toBe('peek');
  });

  it('is a surface sheet, radius 24, with a handle that opens and closes it', async () => {
    const onSnapChange = jest.fn();
    await render(
      <Sheet testID="sheet" onSnapChange={onSnapChange}>
        <RNText>Grove Coffee</RNText>
      </Sheet>,
    );
    // The sheet draws once it knows its parent's height.
    await fireEvent(screen.getByTestId('sheet-area'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 800 } },
    });
    expect(screen.getByTestId('sheet')).toHaveStyle({
      backgroundColor: colors.surface,
      borderTopLeftRadius: radii.card,
      borderTopRightRadius: radii.card,
    });
    const handle = screen.getByRole('button', { name: 'Show more' });
    expect(handle).toHaveProp('accessibilityState', { expanded: false });
    await fireEvent.press(handle);
    expect(onSnapChange).toHaveBeenLastCalledWith('full');
    expect(screen.getByRole('button', { name: 'Show less' })).toBeOnTheScreen();
    expect(screen.getByText('Grove Coffee')).toBeOnTheScreen();
  });
});
