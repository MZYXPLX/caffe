// The small shift screens: checking a code, a scan that added nothing, and staff settings.
import { CircleAlert, LogOut, X } from 'lucide-react-native';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Problem } from '../../lib/staffCopy';
import { colors, screenGutter, space } from '../../theme';
import { Body, Button, Card, Heading, Icon, Label } from '../ui';
import { BandButton, StaffFrame } from './StaffFrame';

type Frame = { cafeName: string; onActivity: () => void };

function useContentPadding() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[8] };
}

export function Checking({ cafeName, onActivity, onClose }: Frame & { onClose: () => void }) {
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

/** A scan or record that added nothing, in plain words. */
export function ScanProblem({
  cafeName,
  onActivity,
  problem,
  onRetry,
  onScanAgain,
}: Frame & { problem: Problem; onRetry?: () => void; onScanAgain: () => void }) {
  const padding = useContentPadding();
  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      trailing={<BandButton icon={X} label="Close" onPress={onScanAgain} />}
    >
      <ScrollView testID="scan-problem" contentContainerStyle={[styles.content, padding]}>
        <Card bordered>
          <View style={styles.title} accessibilityLiveRegion="assertive">
            <Icon icon={CircleAlert} color="danger" />
            <Heading level="section" style={styles.titleText}>
              {problem.title}
            </Heading>
          </View>
          <Body color="textMuted">{problem.message}</Body>
        </Card>
        <View style={styles.spacer} />
        {onRetry ? <Button size="staff" label="Try again" onPress={onRetry} /> : null}
        <Button
          testID="problem-scan-again"
          variant={onRetry ? 'secondary' : 'primary'}
          size="staff"
          label="Scan again"
          onPress={onScanAgain}
        />
      </ScrollView>
    </StaffFrame>
  );
}

/** Behind the settings button: who is on shift, and End shift. */
export function ShiftSettings({
  cafeName,
  onActivity,
  displayName,
  onEndShift,
  onClose,
}: Frame & { displayName: string; onEndShift: () => void; onClose: () => void }) {
  const padding = useContentPadding();
  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      trailing={<BandButton icon={X} label="Close" onPress={onClose} testID="settings-close" />}
    >
      <ScrollView testID="counter-shift" contentContainerStyle={[styles.content, padding]}>
        <View style={styles.heading}>
          <Label color="textMuted">On shift</Label>
          <Heading level="section">{displayName}</Heading>
          <Body small color="textMuted">
            The phone locks after 10 minutes without use.
          </Body>
        </View>
        <View style={styles.spacer} />
        <Button
          testID="counter-end-shift"
          variant="secondary"
          size="staff"
          icon={LogOut}
          label="End shift"
          onPress={onEndShift}
        />
      </ScrollView>
    </StaffFrame>
  );
}

const styles = StyleSheet.create({
  checking: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
  },
  content: {
    flexGrow: 1,
    paddingTop: space[5],
    gap: space[5],
  },
  heading: {
    gap: space[1],
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  titleText: {
    flex: 1,
  },
  spacer: {
    flexGrow: 1,
  },
});
