// What the Leaderboard tab's screens share (page 11): the page with the street behind its top,
// the top bar with the bell, the initials in a circle, progress bars and the cyan XP chip. Cyan is
// XP, the leaderboard and challenges, and nothing else.
import { Bell, Check, ChevronLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, circle, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { Button, Icon, PressableScale, Text } from '../ui';
import { communityInitials } from '../ui/CommunityMark';
import { WalletTicket } from '../WalletTicket';

/** Initials keep inside their circle at any text size. */
const INITIALS_MAX_SCALE = 1.2;

/** "2,480 XP". */
export const xpText = (xp: number) => `${xp.toLocaleString('en-GB')} XP`;

/** A page of the Leaderboard tab: the street behind its top, the gutter, and room at the end. */
export function SeasonPage({
  children,
  testID,
  street = true,
  footer,
  bottomInset = false,
}: {
  children: ReactNode;
  testID?: string;
  /** A page without the tab bar keeps its footer above the phone's own bar. */
  bottomInset?: boolean;
  /** The faded street behind the top (board 3.10). */
  street?: boolean;
  /** Pinned under the page, above the tab bar: the one main button. */
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  return (
    <View style={styles.screen} testID={testID}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter },
        ]}
      >
        {street ? <BlockTop /> : null}
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingHorizontal: gutter },
            bottomInset ? { paddingBottom: insets.bottom + space[3] } : null,
          ]}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/**
 * "Leaderboard" and the bell, which opens notifications (7.8). The first version has the wallet's
 * ticket there instead.
 */
export function SeasonTopBar({ onNotifications }: { onNotifications?: () => void }) {
  return (
    <View style={styles.topBar}>
      <Text variant="topBar" accessibilityRole="header">
        Leaderboard
      </Text>
      <WalletTicket />
      {onNotifications ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={onNotifications}
          style={styles.iconButton}
          testID="season-bell"
        >
          <Icon icon={Bell} />
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Back with the page's name (11.4), or Close (11.6). */
export function BackBar({
  label,
  onPress,
  close = false,
}: {
  label: string;
  onPress: () => void;
  close?: boolean;
}) {
  return (
    <View style={styles.backBar}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={close ? 'Close' : `Back to ${label.toLowerCase()}`}
        onPress={onPress}
        style={styles.iconButton}
        testID="season-back"
      >
        <Icon icon={close ? X : ChevronLeft} />
      </PressableScale>
      {close ? null : (
        <Text weight="semibold" accessibilityElementsHidden importantForAccessibility="no">
          {label}
        </Text>
      )}
    </View>
  );
}

/** A screen's headline and the line under it. */
export function PageTitle({
  title,
  line,
  level = 'headline',
  aside,
}: {
  title: string;
  line?: string;
  level?: 'headline' | 'cafeName' | 'section';
  /** Beside the line, at its end: a link such as "Past seasons". Wraps under it at large text. */
  aside?: ReactNode;
}) {
  const under = line ? (
    <Text variant="small" color="textMuted" style={aside ? styles.titleLine : null}>
      {line}
    </Text>
  ) : null;
  return (
    <View style={styles.title}>
      <Text variant={level} accessibilityRole="header">
        {title}
      </Text>
      {aside ? (
        <View style={styles.titleRow}>
          {under}
          {aside}
        </View>
      ) : (
        under
      )}
    </View>
  );
}

/** Someone's initials in a circle; a hidden person has a dashed empty circle. */
export function Initials({
  name,
  size,
  lit = false,
  hidden = false,
  ring = false,
}: {
  name: string;
  size: number;
  /** Filled cyan: your own row, and the top place. */
  lit?: boolean;
  hidden?: boolean;
  /** A 1px cyan edge: places 2 and 3. */
  ring?: boolean;
}) {
  const round = { width: size, height: size, borderRadius: circle(size) };
  if (hidden) return <View style={[round, styles.hidden]} />;
  return (
    <View
      style={[
        round,
        styles.initials,
        { backgroundColor: colors[lit ? 'cyan' : 'surfaceInner'] },
        ring ? styles.ring : null,
      ]}
    >
      <Text
        variant={size >= 44 ? 'small' : 'label'}
        weight="semibold"
        color={lit ? 'onNeon' : 'text'}
        maxFontSizeMultiplier={INITIALS_MAX_SCALE}
        style={size >= 52 ? styles.bigInitials : null}
      >
        {communityInitials(name)}
      </Text>
    </View>
  );
}

/** A cyan progress bar, 8 high. */
export function ProgressBar({ share, style }: { share: number; style?: StyleProp<ViewStyle> }) {
  const width = `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` as const;
  return (
    <View style={[styles.track, style]}>
      <View style={[styles.fill, { width }]} />
    </View>
  );
}

/** A cyan chip: "+150 XP · ends 31 Dec". Filled once the XP was added. */
export function XpChip({ text, filled = false }: { text: string; filled?: boolean }) {
  return (
    <View style={[styles.chip, filled ? styles.chipFilled : null]}>
      <Text variant="label" weight="semibold" color={filled ? 'onNeon' : 'cyan'} tabular>
        {text}
      </Text>
    </View>
  );
}

/** A step done: a cyan tick; still to do: an empty circle. */
export function StepMark({ done }: { done: boolean }) {
  return done ? (
    <Icon icon={Check} size="detail" color="cyan" />
  ) : (
    <View style={styles.stepCircle} />
  );
}

/** Loading, or a line when the read failed, with a button when it can be read again from here. */
export function Waiting({
  failed,
  what,
  onRetry,
}: {
  failed: boolean;
  what: string;
  onRetry?: () => void;
}) {
  return failed ? (
    <>
      <ErrorLine text={`Could not load ${what}. Check your connection and try again.`} />
      {onRetry ? <Button variant="secondary" label="Try again" onPress={onRetry} /> : null}
    </>
  ) : (
    <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    gap: space[4],
    paddingBottom: space[8],
  },
  footer: {
    paddingVertical: space[3],
    backgroundColor: colors.bg,
  },
  topBar: {
    minHeight: tapTarget.regular,
    marginRight: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBar: {
    minHeight: tapTarget.regular,
    marginHorizontal: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  iconButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    gap: space[1],
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  titleLine: {
    flexShrink: 1,
  },
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigInitials: {
    fontSize: 16,
  },
  ring: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.cyan,
  },
  hidden: {
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  track: {
    height: space[2],
    borderRadius: radii.bar,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.bar,
    backgroundColor: colors.cyan,
  },
  chip: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: space[2],
    borderWidth: borderWidth.hairline,
    borderColor: colors.cyan,
    borderRadius: radii.chip,
  },
  chipFilled: {
    backgroundColor: colors.cyan,
  },
  stepCircle: {
    width: 18,
    height: 18,
    borderRadius: circle(18),
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
});
