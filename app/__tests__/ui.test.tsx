import { fireEvent, render, screen } from '@testing-library/react-native';
import { Coffee, Trash2 } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import {
  Body,
  Button,
  Card,
  FilterChip,
  formatPkMobile,
  Heading,
  Icon,
  InnerBox,
  Label,
  PhoneField,
  pkMobileError,
  StatusChip,
  Text,
  TextField,
  type ButtonVariant,
} from '../src/components/ui';
import { buttonHeight, colors, iconSize, radii, tapTarget, typeScale } from '../src/theme';

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'quiet', 'destructive'];

function flat(element: { props: { style?: unknown } }) {
  return StyleSheet.flatten(element.props.style as never) ?? {};
}

describe('Text', () => {
  it('renders headings in Lora with the header role', async () => {
    await render(<Heading>Your cards</Heading>);
    const heading = screen.getByRole('header', { name: 'Your cards' });
    expect(heading).toHaveStyle({ ...typeScale.headline, color: colors.text });
  });

  it('renders the extra sizes of board 2.2: top bar at 400, codes in Lora', async () => {
    await render(
      <>
        <Text variant="topBar">Leaderboard</Text>
        <Text variant="stepper">3</Text>
        <Text variant="code">4821</Text>
      </>,
    );
    expect(screen.getByText('Leaderboard')).toHaveStyle({
      fontSize: 18,
      lineHeight: 24,
      fontFamily: 'AtkinsonHyperlegibleNext_400Regular',
    });
    expect(screen.getByText('3')).toHaveStyle({
      fontSize: 22,
      lineHeight: 28,
      fontFamily: 'AtkinsonHyperlegibleNext_400Regular',
    });
    expect(screen.getByText('4821')).toHaveStyle({
      fontSize: 24,
      lineHeight: 30,
      fontFamily: 'Lora_500Medium',
    });
  });

  it('renders each heading level at its size', async () => {
    await render(
      <>
        <Heading level="cafeName">Grove Coffee</Heading>
        <Heading level="section">Nearby</Heading>
      </>,
    );
    expect(screen.getByText('Grove Coffee')).toHaveStyle({ fontSize: 30, lineHeight: 36 });
    expect(screen.getByText('Nearby')).toHaveStyle({ fontSize: 20, lineHeight: 26 });
  });

  it('renders body, small and label sizes with token colours', async () => {
    await render(
      <>
        <Body>Body copy</Body>
        <Body small color="textMuted">
          Small copy
        </Body>
        <Label color="white">Label copy</Label>
      </>,
    );
    expect(screen.getByText('Body copy')).toHaveStyle({ fontSize: 16, lineHeight: 24 });
    expect(screen.getByText('Small copy')).toHaveStyle({
      fontSize: 14,
      lineHeight: 20,
      color: colors.textMuted,
    });
    expect(screen.getByText('Label copy')).toHaveStyle({
      fontSize: 13,
      lineHeight: 18,
      color: colors.white,
    });
  });

  it('offers semibold and tabular figures', async () => {
    await render(
      <Text weight="semibold" tabular>
        2,480 XP
      </Text>,
    );
    expect(screen.getByText('2,480 XP')).toHaveStyle({
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
      fontVariant: ['tabular-nums'],
    });
  });
});

describe('Icon', () => {
  it('draws a 1.5px outline in a token colour and is hidden when decorative', async () => {
    await render(<Icon icon={Coffee} color="white" testID="icon" />);
    const icon = screen.getByTestId('icon', { includeHiddenElements: true });
    expect(icon.props.stroke).toBe(colors.white);
    // Lucide draws on a 24 grid: an absolute 1.5px stroke at 22px is 1.5 × 24 / 22 in its units.
    expect((icon.props.strokeWidth * iconSize.regular) / 24).toBeCloseTo(1.5);
    expect(screen.queryByTestId('icon')).toBeNull();
  });

  it('is an image with a name when labelled', async () => {
    await render(<Icon icon={Coffee} accessibilityLabel="Café" />);
    expect(screen.getByRole('image', { name: 'Café' })).toBeOnTheScreen();
  });
});

describe('Button', () => {
  it.each(VARIANTS)('%s renders as a button with its label', async (variant) => {
    await render(<Button variant={variant} label="Check in at Grove" />);
    expect(screen.getByRole('button', { name: 'Check in at Grove' })).toBeOnTheScreen();
  });

  it.each(VARIANTS)('%s is at least 48 tall and has radius 16', async (variant) => {
    await render(<Button variant={variant} label="Go" />);
    const style = flat(screen.getByRole('button'));
    expect(style.minHeight).toBeGreaterThanOrEqual(tapTarget.regular);
    expect(style.borderRadius).toBe(radii.button);
    expect(style.height).toBeUndefined();
  });

  it('uses the canvas heights: 56 regular, 48 compact, 64 staff', async () => {
    await render(
      <>
        <Button label="Regular" />
        <Button label="Compact" size="compact" />
        <Button label="Staff" size="staff" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Regular' })).toHaveStyle({
      minHeight: buttonHeight.regular,
    });
    expect(screen.getByRole('button', { name: 'Compact' })).toHaveStyle({ minHeight: 48 });
    const staff = flat(screen.getByRole('button', { name: 'Staff' }));
    expect(staff.minHeight).toBeGreaterThanOrEqual(tapTarget.staff);
  });

  it('calls onPress when enabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Go" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(VARIANTS)('%s is not pressable when disabled', async (variant) => {
    const onPress = jest.fn();
    await render(<Button variant={variant} label="Go" onPress={onPress} disabled />);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByText('Go')).toHaveStyle({ color: colors.textMuted });
  });

  it('takes its colours from the tokens', async () => {
    await render(
      <>
        <Button label="Primary" />
        <Button label="Secondary" variant="secondary" />
        <Button label="Delete my data" variant="destructive" icon={Trash2} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Primary' })).toHaveStyle({
      backgroundColor: colors.action,
    });
    expect(screen.getByText('Primary')).toHaveStyle({ color: colors.onAction });
    expect(screen.getByRole('button', { name: 'Secondary' })).toHaveStyle({
      borderColor: colors.line,
      borderWidth: 1,
    });
    expect(screen.getByRole('button', { name: 'Delete my data' })).toHaveStyle({
      borderColor: colors.danger,
    });
    expect(screen.getByText('Delete my data')).toHaveStyle({ color: colors.danger });
  });

  it('shows the pressed look: overlay, 88% opacity', async () => {
    await render(<Button label="Go" previewState="pressed" />);
    expect(screen.getByRole('button')).toHaveStyle({ opacity: 0.88 });
  });

  it('draws the focus ring over the 1px border on bordered buttons, with no gap', async () => {
    await render(
      <>
        <Button label="Primary" previewState="focus" />
        <Button label="Secondary" variant="secondary" previewState="focus" />
      </>,
    );
    for (const name of ['Primary', 'Secondary']) {
      expect(screen.getByRole('button', { name })).toHaveStyle({
        outlineWidth: 2,
        outlineColor: colors.text,
        outlineOffset: -1,
      });
    }
  });

  it('starts the focus ring at the edge of a quiet button', async () => {
    await render(<Button label="Go" variant="quiet" previewState="focus" />);
    expect(screen.getByRole('button')).toHaveStyle({ outlineWidth: 2, outlineOffset: 0 });
  });

  it('draws the destructive focus ring in danger', async () => {
    await render(<Button label="Delete my data" variant="destructive" previewState="focus" />);
    expect(screen.getByRole('button')).toHaveStyle({
      outlineColor: colors.danger,
      outlineOffset: -1,
    });
  });

  it('borders the primary button 1px in its own colour, not when disabled', async () => {
    await render(
      <>
        <Button label="Primary" />
        <Button label="Off" disabled />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Primary' })).toHaveStyle({
      borderWidth: 1,
      borderColor: colors.action,
    });
    expect(flat(screen.getByRole('button', { name: 'Off' })).borderWidth).toBeUndefined();
  });

  it('shows the focus ring on keyboard focus', async () => {
    await render(<Button label="Go" />);
    const button = screen.getByRole('button');
    await fireEvent(button, 'focus');
    expect(screen.getByRole('button')).toHaveStyle({ outlineWidth: 2 });
  });
});

describe('FilterChip', () => {
  it('renders as a button with a selected state and a 48 tap area', async () => {
    await render(<FilterChip label="Open now" selected />);
    const chip = screen.getByRole('button', { name: 'Open now' });
    expect(chip).toBeSelected();
    expect(flat(chip).minHeight).toBeGreaterThanOrEqual(tapTarget.regular);
  });

  it('uses token colours on and off, radius 10', async () => {
    await render(
      <>
        <FilterChip label="On" selected testID="on" />
        <FilterChip label="Off" selected={false} testID="off" />
        <FilterChip label="Tag" selected tone="white" testID="tag" />
      </>,
    );
    expect(screen.getByText('On')).toHaveStyle({ color: colors.onNeon });
    expect(screen.getByTestId('on-visual')).toHaveStyle({
      backgroundColor: colors.text,
      borderRadius: radii.chip,
    });
    expect(screen.getByTestId('off-visual')).toHaveStyle({
      backgroundColor: colors.surfaceInner,
    });
    expect(screen.getByTestId('tag-visual')).toHaveStyle({ backgroundColor: colors.white });
  });

  it('toggles through onPress and is not pressable when disabled', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <FilterChip label="Events" selected={false} onPress={onPress} />
        <FilterChip label="My cards" selected={false} onPress={onPress} disabled />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Events' }));
    await fireEvent.press(screen.getByRole('button', { name: 'My cards' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'My cards' })).toBeDisabled();
  });

  it('shows a focus ring on the edge, with no gap', async () => {
    await render(<FilterChip label="Events" selected={false} previewState="focus" testID="chip" />);
    expect(screen.getByTestId('chip-visual')).toHaveStyle({
      outlineWidth: 2,
      outlineColor: colors.text,
      outlineOffset: 0,
    });
  });
});

describe('StatusChip', () => {
  it.each([
    ['open', 'Open', colors.text, colors.surfaceInner],
    ['closingSoon', 'Closing soon', colors.caution, colors.surfaceInner],
    ['closed', 'Closed', colors.textMuted, colors.surfaceInner],
  ] as const)('%s reads "%s" in token colours', async (status, label, text, fill) => {
    await render(<StatusChip status={status} testID="chip" />);
    expect(screen.getByLabelText(label)).toHaveProp('accessibilityRole', 'text');
    expect(screen.getByText(label)).toHaveStyle({ color: text });
    expect(screen.getByTestId('chip')).toHaveStyle({
      backgroundColor: fill,
      borderRadius: radii.chip,
    });
  });

  it('shows New in white with a white edge', async () => {
    await render(<StatusChip status="new" testID="chip" />);
    expect(screen.getByText('New')).toHaveStyle({ color: colors.white });
    expect(screen.getByTestId('chip')).toHaveStyle({ borderColor: colors.white });
  });
});

describe('Card and InnerBox', () => {
  it('card is surface, radius 24, no border', async () => {
    await render(
      <Card testID="card">
        <Body>Inside</Body>
      </Card>,
    );
    const style = flat(screen.getByTestId('card'));
    expect(style.backgroundColor).toBe(colors.surface);
    expect(style.borderRadius).toBe(24);
    expect(style.borderWidth).toBeUndefined();
    expect(screen.getByText('Inside')).toBeOnTheScreen();
  });

  it('bordered card adds a 1px line', async () => {
    await render(<Card testID="card" bordered />);
    expect(screen.getByTestId('card')).toHaveStyle({ borderWidth: 1, borderColor: colors.line });
  });

  it('a card can take its accent as its border', async () => {
    await render(<Card testID="card" bordered="pink" />);
    expect(screen.getByTestId('card')).toHaveStyle({ borderWidth: 1, borderColor: colors.pink });
  });

  it('inner box is surface-inner, radius 16, no border', async () => {
    await render(<InnerBox testID="box" />);
    const style = flat(screen.getByTestId('box'));
    expect(style.backgroundColor).toBe(colors.surfaceInner);
    expect(style.borderRadius).toBe(16);
    expect(style.borderWidth).toBeUndefined();
  });
});

describe('TextField and PhoneField', () => {
  it('is labelled, at least 56 tall, with a 1px line edge', async () => {
    await render(<TextField label="Your name" value="" testID="name" />);
    expect(screen.getByLabelText('Your name')).toBeOnTheScreen();
    const frame = flat(screen.getByTestId('name-frame'));
    expect(frame.minHeight).toBeGreaterThanOrEqual(56);
    expect(frame.height).toBeUndefined();
    expect(frame.borderWidth).toBe(1);
    expect(frame.borderColor).toBe(colors.line);
    expect(frame.backgroundColor).toBe(colors.surfaceInner);
  });

  it('turns the edge to a 2px text ring on focus', async () => {
    await render(<TextField label="Your name" value="" testID="name" />);
    await fireEvent(screen.getByTestId('name'), 'focus');
    expect(screen.getByTestId('name-frame')).toHaveStyle({
      borderWidth: 2,
      borderColor: colors.text,
    });
  });

  it('shows an error as an alert with a danger edge', async () => {
    await render(<TextField label="Your name" value="" error="Add your name." testID="name" />);
    expect(screen.getByRole('alert', { name: 'Add your name.' })).toBeOnTheScreen();
    expect(screen.getByText('Add your name.')).toHaveStyle({ color: colors.danger });
    expect(screen.getByTestId('name-frame')).toHaveStyle({
      borderWidth: 2,
      borderColor: colors.danger,
    });
  });

  it('phone field shows +92 and formats what is typed', async () => {
    const onChangeText = jest.fn();
    await render(<PhoneField value="" onChangeText={onChangeText} testID="phone" />);
    // The prefix is hidden from screen readers; the input's label says it instead.
    expect(screen.getByText('+92', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByLabelText('Mobile number, +92')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('phone'), '3001234567');
    expect(onChangeText).toHaveBeenCalledWith('300 1234567');
  });

  it('is not editable when disabled', async () => {
    await render(<PhoneField value="" editable={false} testID="phone" />);
    expect(screen.getByTestId('phone')).toBeDisabled();
  });

  it('formats and checks +92 mobile numbers', () => {
    expect(formatPkMobile('3001234567')).toBe('300 1234567');
    expect(formatPkMobile('0300-1234567')).toBe('0300 1234567');
    expect(pkMobileError('300 1234567')).toBeUndefined();
    expect(pkMobileError('0300 12345')).toBe(
      'Leave out the first 0. Type 10 digits starting with 3.',
    );
    expect(pkMobileError('400 1234567')).toBe('Type 10 digits starting with 3.');
    expect(pkMobileError('300 12345')).toBe('Type 10 digits starting with 3.');
  });
});
