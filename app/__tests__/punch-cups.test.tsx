// Coffee cup punch slots (D53): full until punched, empty once punched, no drink names, and a
// line saying how close the reward is.
import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

import { cupLook, cupStates, MiniPunchRow, PunchCups, RewardLine } from '../src/components/ui';
import { borderWidth, colors, punchCup, radii } from '../src/theme';

// Each cup becomes a plain view that keeps what it was asked to draw.
jest.mock('../src/components/ui/Cup', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Cup: (props: object) => createElement(View, { testID: 'cup', ...props }) };
});

const hidden = { includeHiddenElements: true };
const slots = (state: string) => screen.queryAllByTestId(`cup-${state}`, hidden);
/** What each cup was asked to draw, in order. */
const cups = () => screen.getAllByTestId('cup', hidden).map((cup) => cup.props);
const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as never) as Record<string, unknown>;

const full = (color: string) => ({ full: true, steam: true, color });
const empty = { full: false, steam: false, color: colors.pink };

describe('PunchCups', () => {
  it('shows an empty card as full grey cups with steam, the first one next', async () => {
    await render(<PunchCups have={0} total={6} />);
    expect(slots('next')).toHaveLength(1);
    expect(slots('waiting')).toHaveLength(5);
    expect(cups()[0]).toMatchObject(full(colors.text));
    for (const cup of cups().slice(1)) expect(cup).toMatchObject(full(colors.textMuted));
  });

  it('shows a full card as empty pink cups, with no next one', async () => {
    await render(<PunchCups have={6} total={6} />);
    expect(slots('punched')).toHaveLength(6);
    expect(slots('next')).toHaveLength(0);
    for (const cup of cups()) expect(cup).toMatchObject(empty);
  });

  it('rings the next cup in white at card size, unless told not to', async () => {
    const view = await render(<PunchCups have={1} total={6} />);
    expect(styleOf(slots('next')[0]!)).toMatchObject({
      borderWidth: borderWidth.strong,
      borderColor: colors.text,
    });
    expect(cups()[1]).toMatchObject(full(colors.text));
    await view.rerender(<PunchCups have={1} total={6} next={false} />);
    expect(slots('next')).toHaveLength(0);
    expect(slots('waiting')).toHaveLength(5);
  });

  it('names no drink, and hides the picture from screen readers', async () => {
    await render(<PunchCups have={4} total={6} />);
    expect(screen.queryByText(/drink|brew|coffee|milk/i, hidden)).toBeNull();
    expect(screen.queryByTestId('cup-next')).toBeNull();
  });

  it('marks the latest punches "Now" and the coming ones with a dashed ring', async () => {
    const view = await render(<PunchCups have={5} total={8} cols={4} now={2} />);
    expect(slots('now')).toHaveLength(2);
    expect(screen.getAllByText('Now', hidden)).toHaveLength(2);
    expect(styleOf(slots('now')[0]!)).toMatchObject({
      borderWidth: borderWidth.strong,
      borderColor: colors.pink,
    });
    await view.rerender(<PunchCups have={2} total={6} pending={2} next={false} tile={32} />);
    expect(slots('pending')).toHaveLength(2);
    expect(styleOf(slots('pending')[0]!)).toMatchObject({
      borderStyle: 'dashed',
      borderColor: colors.pink,
    });
    expect(cups()[2]).toMatchObject(empty);
  });

  it('draws steam at card size only, and sizes cup and corners with the tile', async () => {
    const view = await render(<PunchCups have={1} total={6} tile={64} />);
    expect(cups()[2]).toMatchObject({ size: punchCup.large, steam: true });
    // A tile grows past its height when large text needs it.
    expect(styleOf(slots('waiting')[0]!)).toMatchObject({
      minHeight: 64,
      borderRadius: radii.inner,
    });
    await view.rerender(<PunchCups have={1} total={6} tile={48} />);
    expect(cups()[2]).toMatchObject({ size: punchCup.medium, steam: true });
    await view.rerender(<PunchCups have={1} total={6} tile={32} />);
    expect(cups()[2]).toMatchObject({ size: punchCup.small, full: true, steam: false });
    expect(styleOf(slots('waiting')[0]!)).toMatchObject({ borderRadius: radii.chip });
  });

  it('lands the newest punch over the full cup it was', async () => {
    await render(<PunchCups have={1} total={6} landing={[makeMutable(0)]} />);
    const landing = screen.getByTestId('punch-fill', hidden);
    expect(within(landing).getByTestId('cup-punched', hidden)).toBeTruthy();
    expect(styleOf(landing).opacity).toBe(0);
    // Underneath, the first slot still shows a full grey cup.
    expect(cups()[0]).toMatchObject(full(colors.textMuted));
  });

  it('keeps to 6 to 12 slots and to the card', () => {
    expect(cupStates({ have: 2, total: 3 })).toEqual([
      'punched',
      'punched',
      'next',
      'waiting',
      'waiting',
      'waiting',
    ]);
    expect(cupStates({ have: 20, total: 14, pending: 3 })).toEqual(Array(12).fill('punched'));
    expect(cupStates({ have: 4, total: 6, now: 9 }).filter((s) => s === 'now')).toHaveLength(4);
  });

  it('tells full from empty by more than colour', () => {
    expect(cupLook('waiting').full).toBe(true);
    expect(cupLook('next').full).toBe(true);
    expect(cupLook('punched').full).toBe(false);
    expect(cupLook('now').full).toBe(false);
    expect(cupLook('pending').full).toBe(false);
  });
});

describe('RewardLine', () => {
  it('says what is left in pink body text, and reads the count with it', async () => {
    await render(<RewardLine punches={1} slots={6} />);
    expect(screen.getByText('5 more for your reward')).toHaveStyle({
      color: colors.pink,
      fontSize: 16,
      lineHeight: 24,
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
      fontVariant: ['tabular-nums'],
    });
    expect(screen.getByLabelText('1 of 6 punches, 5 more for your reward')).toBeOnTheScreen();
  });

  it('says Reward ready on a full card', async () => {
    await render(<RewardLine punches={6} slots={6} />);
    expect(screen.getByText('Reward ready')).toBeOnTheScreen();
    expect(screen.getByLabelText('Card full, reward ready')).toBeOnTheScreen();
  });
});

describe('MiniPunchRow cups', () => {
  it('draws 14px cups 3 apart, without steam: empty pink, then the next in white, then grey', async () => {
    await render(<MiniPunchRow punches={4} slots={6} />);
    expect(cups()).toHaveLength(6);
    for (const cup of cups()) expect(cup.size).toBe(14);
    for (const cup of cups()) expect(cup.steam).toBeFalsy();
    for (const cup of cups().slice(0, 4)) {
      expect(cup).toMatchObject({ full: false, color: colors.pink });
    }
    expect(cups()[4]).toMatchObject({ full: true, color: colors.text });
    expect(cups()[5]).toMatchObject({ full: true, color: colors.textMuted });
  });

  it('sets six cups to a line in 99px, as the canvas draws them', async () => {
    await render(<MiniPunchRow punches={4} slots={12} testID="row" />);
    expect(styleOf(screen.getByTestId('row-cups', hidden))).toMatchObject({ gap: 3, maxWidth: 99 });
  });

  it('puts every cup on one line on Home (7.40)', async () => {
    await render(<MiniPunchRow punches={3} slots={10} oneLine testID="row" />);
    expect(StyleSheet.flatten(screen.getByTestId('row-cups').props.style).maxWidth).toBe('100%');
  });

  it('sets ten cups on one line closer, so that "3 of 10" stands beside them at 360 wide', async () => {
    const { rerender } = await render(<MiniPunchRow punches={0} slots={8} oneLine testID="row" />);
    expect(styleOf(screen.getByTestId('row-cups', hidden)).gap).toBe(3);
    await rerender(<MiniPunchRow punches={3} slots={10} oneLine testID="row" />);
    expect(styleOf(screen.getByTestId('row-cups', hidden)).gap).toBe(2);
  });
});

describe('Cup', () => {
  const { Cup } = jest.requireActual<typeof import('../src/components/ui/Cup')>(
    '../src/components/ui/Cup',
  );

  it('draws coffee and two lines of steam when full, and neither when empty', async () => {
    const view = await render(<Cup size={30} color={colors.textMuted} full steam />);
    expect(screen.getAllByTestId('cup-coffee', hidden)).toHaveLength(1);
    expect(screen.getAllByTestId('cup-steam', hidden)).toHaveLength(2);
    await view.rerender(<Cup size={30} color={colors.pink} full={false} />);
    expect(screen.queryByTestId('cup-coffee', hidden)).toBeNull();
    expect(screen.queryByTestId('cup-steam', hidden)).toBeNull();
  });
});
