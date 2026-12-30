// The small shift screens: checking a code, and a scan that added nothing (canvas 21).
import {
  CircleAlert,
  CircleHelp,
  Clock,
  CheckCheck,
  LogOut,
  QrCode,
  Undo2,
  UserX,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { Problem, ProblemKind } from '../../lib/staffCopy';
import { colors, space } from '../../theme';
import { IconTile } from '../counter/CounterPage';
import { Body, Button, Heading } from '../ui';
import { BandButton, StaffFrame, StaffPage, type StaffScreen } from './StaffFrame';

export function Checking({
  cafeName,
  onActivity,
  onClose,
}: Omit<StaffScreen, 'moves'> & { onClose: () => void }) {
  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      trailing={<BandButton icon={X} label="Cancel and scan again" onPress={onClose} />}
    >
      <View style={styles.checking} testID="scan-checking" accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.text} />
        <Body color="textMuted">Checking the code</Body>
      </View>
    </StaffFrame>
  );
}

const ICONS: Record<ProblemKind, LucideIcon> = {
  notCommotion: QrCode,
  stale: Clock,
  signedOut: LogOut,
  used: CheckCheck,
  undone: Undo2,
  staff: UserX,
  offline: WifiOff,
  unsure: CircleHelp,
  other: CircleAlert,
};

/** A scan or record that added nothing, in plain words, and the one thing to do next. */
export function ScanProblem({
  problem,
  onRetry,
  onScanAgain,
  onTypeAgain,
  ...screen
}: StaffScreen & {
  problem: Problem;
  onRetry?: () => void;
  onScanAgain: () => void;
  /** The code was typed and not scanned: the way on is to type the new one. */
  onTypeAgain?: () => void;
}) {
  const failed = problem.kind === 'offline' || problem.kind === 'other';
  return (
    <StaffPage
      {...screen}
      arrive="rise"
      top={56}
      gap={space[4]}
      pinned
      testID="scan-problem"
      close={{ onPress: onScanAgain }}
      footer={
        onRetry ? (
          <Button testID="problem-retry" size="staff" label="Try again" onPress={onRetry} />
        ) : onTypeAgain ? (
          <Button
            testID="problem-type-again"
            size="staff"
            label="Type the new code"
            onPress={onTypeAgain}
          />
        ) : (
          <Button
            testID="problem-scan-again"
            size="staff"
            label="Scan again"
            onPress={onScanAgain}
          />
        )
      }
    >
      <IconTile icon={ICONS[problem.kind]} tone={failed ? 'danger' : 'caution'} />
      <View style={styles.words} accessibilityLiveRegion="assertive">
        <Heading>{problem.title}</Heading>
        <Body color="textMuted">{problem.message}</Body>
      </View>
    </StaffPage>
  );
}

const styles = StyleSheet.create({
  checking: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    backgroundColor: colors.mapTile,
  },
  words: {
    gap: space[4],
  },
});
