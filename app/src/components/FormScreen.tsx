import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, screenGutter, space, tapTarget } from '../theme';
import { useFootLine } from './FootLine';
import { BlockTop } from './map/BlockTop';
import { useSpaceAbove } from './SampleDataFrame';
import { ScreenScroll } from './ScreenScroll';
import { Icon, Text } from './ui';

/** Room between the safe area's top and the screen's first line. */
export const FORM_TOP = space[2];

export type FormScreenProps = {
  children: ReactNode;
  /** The screen's one primary action, kept at the bottom. */
  footer?: ReactNode;
  /** The footer stays on the screen and only the content above it scrolls (page 18). */
  pinFooter?: boolean;
  onBack?: () => void;
  /** Top bar title: the name of this screen, where it has no heading of its own. */
  title?: string;
  /** Beside the back button: the name of the screen it leads to (lib/backName). */
  backTo?: string;
  /** A quiet action at the right of the top bar, such as Mark all as read. */
  action?: ReactNode;
  /** Room under the footer, on top of the system bar. */
  bottomSpace?: number;
  /** A faded piece of the night map behind the top (board 3.10), as the sign-in boards draw. */
  street?: boolean;
  /** The content takes the height the screen has left, for a part of it that grows (6.9). */
  fill?: boolean;
  /** How far down a picture at the top reaches, on a screen that opens with one (9.3). */
  headerHeight?: number;
  testID?: string;
};

/**
 * A full screen with a back button, scrolling content and the main action at the bottom.
 * Everything scrolls, so the largest system font and a 360 wide phone never clip.
 */
export function FormScreen({
  children,
  footer,
  pinFooter = false,
  onBack,
  title,
  backTo,
  action,
  bottomSpace = space[8],
  street = false,
  fill = false,
  headerHeight,
  testID,
}: FormScreenProps) {
  const insets = useSafeAreaInsets();
  const spaceAbove = useSpaceAbove();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { measure, line } = useFootLine();

  return (
    <KeyboardAvoidingView
      testID={testID}
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={spaceAbove}
    >
      <ScreenScroll
        {...measure}
        headerHeight={headerHeight}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + FORM_TOP,
            paddingBottom: pinFooter ? space[6] : insets.bottom + bottomSpace,
            paddingHorizontal: gutter,
          },
        ]}
      >
        {street ? <BlockTop width={width} /> : null}
        {onBack ? (
          <View style={styles.topBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={backTo ? `Back to ${backTo}` : 'Back'}
              onPress={onBack}
              hitSlop={4}
              style={styles.back}
            >
              <Icon icon={ChevronLeft} />
            </Pressable>
            {title ? (
              <Text variant="topBar" weight="semibold" accessibilityRole="header">
                {title}
              </Text>
            ) : backTo ? (
              // The button says it, and the screen has one heading: its own.
              <Text
                variant="topBar"
                weight="semibold"
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {backTo}
              </Text>
            ) : null}
            {action ? <View style={styles.action}>{action}</View> : null}
          </View>
        ) : null}
        <View style={[styles.body, fill ? styles.fill : null]}>{children}</View>
        {fill ? null : <View style={styles.spacer} />}
        {footer && !pinFooter ? <View style={styles.footer}>{footer}</View> : null}
      </ScreenScroll>
      {footer && pinFooter ? (
        <View
          style={[
            styles.footer,
            {
              paddingTop: space[3],
              paddingBottom: insets.bottom + bottomSpace,
              paddingHorizontal: gutter,
            },
          ]}
        >
          {line}
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    gap: space[6],
  },
  topBar: {
    minHeight: tapTarget.regular,
    marginLeft: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  back: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    flex: 1,
    alignItems: 'flex-end',
  },
  body: {
    gap: space[6],
  },
  fill: {
    flexGrow: 1,
  },
  spacer: {
    flex: 1,
  },
  footer: {
    gap: space[3],
  },
});
