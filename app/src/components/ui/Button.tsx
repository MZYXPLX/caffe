import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, buttonHeight, colors, radii, space, type ColorToken } from '../../theme';
import { focusRingStyle, useFocusRing, type PreviewState } from './focus';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'destructive';
export type ButtonSize = keyof typeof buttonHeight;

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  /** primary: the one main action on a screen. Use at most one per screen. */
  variant?: ButtonVariant;
  /** regular 56, compact 48 (list actions, quiet buttons), staff 64. */
  size?: ButtonSize;
  disabled?: boolean;
  /** An icon before the label. Destructive buttons should carry one (icon plus words). */
  icon?: LucideIcon;
  /** What a screen reader says, where it says more than the words on the button. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Gallery only: show the pressed or focus look without touching the button. */
  previewState?: PreviewState;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

type Look = {
  background?: ColorToken;
  border?: ColorToken;
  dashed?: boolean;
  content: ColorToken;
};

function lookFor(variant: ButtonVariant, disabled: boolean, pressed: boolean): Look {
  if (disabled) {
    switch (variant) {
      case 'primary':
        return { background: 'surfaceInner', content: 'textMuted' };
      case 'quiet':
        return { content: 'textMuted' };
      default:
        return { border: 'line', dashed: true, content: 'textMuted' };
    }
  }
  switch (variant) {
    case 'primary':
      // Bordered in its own colour so it matches the bordered secondary buttons (canvas).
      return { background: 'action', border: 'action', content: 'onAction' };
    case 'secondary':
      return { background: pressed ? 'surfaceInner' : undefined, border: 'line', content: 'text' };
    case 'quiet':
      return { background: pressed ? 'surfaceInner' : undefined, content: 'text' };
    case 'destructive':
      return {
        background: pressed ? 'surfaceInner' : undefined,
        border: 'danger',
        content: 'danger',
      };
  }
}

/**
 * Commotion button. Radius 16, never pill-shaped. Minimum height 48, 56 or 64 by size. Pressed, it
 * takes the shared press (97%, 88% opacity) with the fill from the canvas Components board.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = variant === 'quiet' ? 'compact' : 'regular',
  disabled = false,
  icon,
  accessibilityLabel,
  accessibilityHint,
  previewState,
  style,
  testID,
}: ButtonProps) {
  const { focused, focusHandlers } = useFocusRing();
  const minHeight = buttonHeight[size];

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      showPressed={previewState === 'pressed'}
      {...focusHandlers}
      style={({ pressed }) => {
        const look = lookFor(variant, disabled, pressed);
        const showFocus = !disabled && (focused || previewState === 'focus');
        return [
          styles.base,
          { minHeight },
          look.background ? { backgroundColor: colors[look.background] } : null,
          look.border
            ? {
                borderWidth: borderWidth.hairline,
                borderColor: colors[look.border],
                borderStyle: look.dashed ? 'dashed' : 'solid',
              }
            : null,
          showFocus
            ? focusRingStyle({
                onBorder: Boolean(look.border),
                color: variant === 'destructive' ? 'danger' : 'text',
              })
            : null,
          style,
        ];
      }}
    >
      {({ pressed }) => {
        const look = lookFor(variant, disabled, pressed);
        return (
          <>
            {pressed && variant === 'primary' ? (
              <View pointerEvents="none" style={styles.pressedOverlay} />
            ) : null}
            {icon ? <Icon icon={icon} size="inline" color={look.content} /> : null}
            {/* Staff buttons carry larger words, 18/24 (canvas counter and staff boards). */}
            <Text
              variant={size === 'staff' ? 'topBar' : 'body'}
              weight="semibold"
              color={look.content}
              style={styles.label}
            >
              {label}
            </Text>
          </>
        );
      }}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[5],
    paddingVertical: space[3],
    borderRadius: radii.button,
  },
  pressedOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.button,
    backgroundColor: colors.pressedOverlay,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
