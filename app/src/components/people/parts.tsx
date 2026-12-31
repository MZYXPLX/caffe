// Pieces the person page screens share (7.12 to 7.32): the frame with the streets on top, a photo
// or its marked placeholder, a prompt, the facts and the grey shapes.
import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft, X } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { drawnSize } from '../../lib/androidTextSize';
import { borderWidth, colors, radii, screenGutter, space, tapTarget, typeScale } from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Heading, Icon, Text } from '../ui';
import { useLargeText, useTextScale } from '../ui/textScale';
import { useFittedTitle } from './fitWords';

export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** Back or Close, a title, and one thing on the right. */
export function PeopleTop({
  onBack,
  close = false,
  title,
  right,
}: {
  onBack: () => void;
  close?: boolean;
  title?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.top}>
      <TopIcon icon={close ? X : ChevronLeft} label={close ? 'Close' : 'Back'} onPress={onBack} />
      {title ? (
        <Text weight="semibold" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      {right}
    </View>
  );
}

export function TopIcon({
  icon,
  label,
  onPress,
  testID = 'top-back',
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.topIcon}
      testID={testID}
    >
      <Icon icon={icon} />
    </Pressable>
  );
}

/** Under this height a phone is low: what is drawn on these screens is smaller there. */
const LOW_SCREEN = 720;
export const useLowScreen = () => useWindowDimensions().height < LOW_SCREEN;
/** Low, and with large text: only what says something keeps its place. */
export function useTightScreen(): boolean {
  const low = useLowScreen();
  const large = useLargeText();
  return low && large;
}

/**
 * Whether a page goes on under what stays at its bottom, with what its scroll container needs to know
 * it. Asked only on a low phone or with large text: elsewhere the boards have no line there.
 */
export function useMoreUnder() {
  const low = useLowScreen();
  const large = useLargeText();
  const asked = low || large;
  const sizes = useRef({ room: 0, needs: 0 });
  const [more, setMore] = useState(false);
  const look = (next: Partial<typeof sizes.current>) => {
    Object.assign(sizes.current, next);
    setMore(sizes.current.needs > sizes.current.room + 1);
  };
  return {
    more: asked && more,
    measure: asked
      ? {
          onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
            look({ room: nativeEvent.layout.height }),
          onContentSizeChange: (_: number, needs: number) => look({ needs }),
        }
      : null,
  };
}

/** The line that says so, along the top of what stays. From edge to edge. */
export const MoreUnder = () => (
  <View pointerEvents="none" style={styles.moreUnder} testID="more-under" />
);

/** A whole screen: the streets, the top row, the content, and what stays at the bottom. */
export function PeopleScreen({
  top,
  children,
  bottom,
  gap = space[4],
  streets = true,
  testID,
  onTouch,
}: {
  top: ReactNode;
  children: ReactNode;
  /** Stays in place while the page scrolls. */
  bottom?: ReactNode;
  gap?: number;
  /** The faded streets behind the top. */
  streets?: boolean;
  testID?: string;
  /** Any touch on the screen, before what it lands on hears of it. */
  onTouch?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const { more, measure } = useMoreUnder();
  return (
    <AboveKeyboard
      style={styles.screen}
      testID={testID}
      onStartShouldSetResponderCapture={() => {
        onTouch?.();
        return false;
      }}
    >
      <ScreenScroll
        {...(bottom ? measure : null)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: bottom ? space[4] : insets.bottom + space[8] },
        ]}
      >
        {streets ? <BlockTop /> : null}
        {top}
        {/* As far under the top row as its parts are apart. */}
        <View style={[styles.body, pad, { gap, paddingTop: gap }]}>{children}</View>
      </ScreenScroll>
      {bottom ? (
        <View style={[styles.foot, pad, { paddingBottom: insets.bottom + space[4] }]}>
          {/* Under it, so that a bottom with a line of its own keeps that one. */}
          {more ? <MoreUnder /> : null}
          {bottom}
        </View>
      ) : null}
    </AboveKeyboard>
  );
}

/** An icon in a tile and a line or two, in the middle of the screen (7.19, 7.21). */
export function Middle({
  icon,
  title,
  wordsFirst = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  /** Over tall buttons that stay: on a low phone with large text the words take the icon's room. */
  wordsFirst?: boolean;
  children?: string;
}) {
  const bare = useTightScreen() && wordsFirst;
  const { words, look } = useFittedTitle(title, 'cafeName');
  return (
    <View style={[styles.middle, bare ? styles.bare : null]}>
      {bare ? null : (
        <View style={styles.tile}>
          <Icon icon={icon} size="tile" />
        </View>
      )}
      <Heading level="cafeName" {...look} style={[styles.centred, look.style]}>
        {words}
      </Heading>
      {children ? (
        <Text color="textMuted" style={styles.centred}>
          {children}
        </Text>
      ) : null}
    </View>
  );
}

/** A bar over the page, from edge to edge, in the `bottom` of a `PeopleScreen` (7.15). */
export function BottomBar({ children, testID }: { children: ReactNode; testID?: string }) {
  const insets = useSafeAreaInsets();
  const edge = screenGutter(useWindowDimensions().width);
  return (
    <View
      style={[
        styles.bottomBar,
        {
          marginTop: -space[3],
          marginHorizontal: -edge,
          marginBottom: -(insets.bottom + space[4]),
          paddingHorizontal: edge,
          paddingBottom: insets.bottom + space[6],
        },
      ]}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      {children}
    </View>
  );
}

/** From this text size on, words at the end of a row leave no room for the ones before them. */
const WIDE_TEXT = 1.3;
export const useWideText = () => useTextScale() >= WIDE_TEXT;

/** An icon before words that may wrap: level with their first line, at every text size. */
export function AtFirstLine({ line, children }: { line: number; children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const height = drawnSize(line, fontScale);
  return <View style={{ height, justifyContent: 'center' }}>{children}</View>;
}

/** What stands, and what it means under it: a page that is private (7.18), a place hidden (21.5). */
export function StandsBox({
  icon,
  title,
  text,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  testID?: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={styles.stands}
      testID={testID}
    >
      <AtFirstLine line={typeScale.small.lineHeight}>
        <Icon icon={icon} size="inline" />
      </AtFirstLine>
      <View style={styles.standsWords}>
        <Text variant="small" weight="semibold">
          {title}
        </Text>
        <Text variant="small" color="textMuted">
          {text}
        </Text>
      </View>
    </View>
  );
}

/** A screen with one message (7.19, 7.21), its buttons at the bottom. */
export function MessageScreen({
  top,
  bottom,
  testID,
  children,
}: {
  top: ReactNode;
  bottom?: ReactNode;
  testID?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View style={styles.screen} testID={testID}>
      <ScreenScroll contentContainerStyle={[styles.message, { paddingTop: insets.top }]}>
        <BlockTop />
        {top}
        <View
          style={[
            styles.flexGrow,
            { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[4] },
          ]}
        >
          <View style={styles.fill}>{children}</View>
          {bottom}
        </View>
      </ScreenScroll>
    </View>
  );
}

/** A card of rows with an edge, as Edit your page and the prompt list have. */
export function RowsCard({
  children,
  style,
  ...rest
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityRole?: 'radiogroup';
  accessibilityLabel?: string;
}) {
  return (
    <View {...rest} style={[styles.rows, styles.edged, style]}>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flexGrow: { flexGrow: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1 },
  body: { flexGrow: 1 },
  foot: { paddingTop: space[3] },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
  },
  topIcon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centred: { textAlign: 'center' },
  rows: {
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  edged: { borderWidth: borderWidth.hairline, borderColor: colors.line },
  bottomBar: {
    paddingTop: 14,
    gap: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  stands: {
    paddingVertical: space[3],
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  standsWords: { flex: 1, minWidth: 0, gap: 2 },
  message: { flexGrow: 1 },
  fill: { flexGrow: 1, justifyContent: 'center' },
  middle: { alignItems: 'center', gap: space[3], paddingVertical: space[6] },
  bare: { paddingVertical: space[2] },
  moreUnder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: borderWidth.hairline,
    backgroundColor: colors.line,
  },
  tile: {
    width: 72,
    height: 72,
    marginBottom: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
