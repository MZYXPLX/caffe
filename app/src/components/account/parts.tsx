// Pieces the profile and account screens share (7.3 to 7.11): a titled group of rows in a card, a
// row that opens something, a plain line under a card, a read that failed, and the message to the
// Commotion team.
import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight, MessageCircle } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAppEnv } from '../../lib/appEnv';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Button, Card, Heading, Icon, Label, PressableScale, Text, Toast } from '../ui';

export function Group({
  title,
  children,
  note,
  testID,
}: {
  title: string;
  children: ReactNode;
  /** A line under the card. */
  note?: string;
  testID?: string;
}) {
  return (
    <View style={styles.group} testID={testID}>
      <Heading level="section" accessibilityRole="header">
        {title}
      </Heading>
      <Card bordered style={styles.card}>
        {children}
      </Card>
      {note ? <Label color="textMuted">{note}</Label> : null}
    </View>
  );
}

export function LinkRow({
  icon,
  label,
  onPress,
  divider = false,
  danger = false,
  opens = true,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  divider?: boolean;
  danger?: boolean;
  /** Whether it opens a screen: only then does it end in an arrow. */
  opens?: boolean;
  testID?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, divider ? styles.divider : null]}
    >
      <Icon icon={icon} size="inline" color={danger ? 'danger' : 'text'} />
      <Text color={danger ? 'danger' : 'text'} style={styles.flex}>
        {label}
      </Text>
      {opens ? <Icon icon={ChevronRight} size="inline" color="textMuted" /> : null}
    </PressableScale>
  );
}

/** While a read runs, or when it failed: a line and Try again. */
export function ReadState({
  status,
  loading,
  failed,
  onRetry,
}: {
  status: 'loading' | 'error';
  /** What is loading, for a screen reader. */
  loading: string;
  failed: string;
  onRetry: () => void;
}) {
  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel={loading} />
      </View>
    );
  }
  return (
    <View style={styles.failed}>
      <ErrorLine text={failed} />
      <Button variant="secondary" label="Try again" onPress={onRetry} testID="try-again" />
    </View>
  );
}

/** Until there is a real number, dev and staging say what would happen (7.10, as 14.1 does). */
const SIMULATED_MESSAGE = 'Simulated: this opens WhatsApp with the Commotion team.';

/**
 * The way to message the Commotion team. `message` is null in production until there is a real
 * number, and the button is hidden there; `toast` goes at the end of the screen.
 */
export function useTeamMessage(): { message: (() => void) | null; toast: ReactNode } {
  const [shown, setShown] = useState(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return {
    message: getAppEnv() === 'prod' ? null : () => setShown(true),
    toast: shown ? (
      <View
        pointerEvents="none"
        style={[
          styles.toast,
          { bottom: insets.bottom + space[4], paddingHorizontal: screenGutter(width) },
        ]}
      >
        <Toast message={SIMULATED_MESSAGE} icon={MessageCircle} onDone={() => setShown(false)} />
      </View>
    ) : null,
  };
}

const styles = StyleSheet.create({
  group: {
    gap: space[2],
  },
  card: {
    paddingVertical: 0,
    paddingHorizontal: space[4],
  },
  row: {
    minHeight: 60,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.button,
  },
  divider: {
    borderRadius: 0,
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
  },
  failed: {
    gap: space[4],
  },
  toast: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
