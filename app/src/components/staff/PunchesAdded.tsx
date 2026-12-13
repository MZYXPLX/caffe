// "Punches added" and the last punch (canvas StaffUndo), with the undo confirmation over it
// (canvas StaffUndoConfirm). Also where the scanner's "Undo last punch" leads.
import { Check, CircleAlert, Undo2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addedLine,
  formatTime,
  punchCount,
  punchWord,
  repeatNotice,
  UNDO_WINDOW_MINUTES,
  undoBody,
  undoTitle,
  type LastVisit,
} from '../../lib/staffCopy';
import { borderWidth, colors, radii, screenGutter, space, timerBar } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, Heading, Icon, Text } from '../ui';
import { BandButton, StaffFrame } from './StaffFrame';
import { useUndoMinutes } from './useUndoMinutes';

/** Why an undo did not happen; `final` when trying again cannot help. */
export type UndoOutcome = { message: string; final: boolean };

export type PunchesAddedProps = {
  cafeName: string;
  onActivity: () => void;
  visit: LastVisit;
  /** The scan was of a code already recorded: this is that first result. */
  repeat?: boolean;
  /** Takes the visit back. Returns something only when it did not. */
  onUndo: () => Promise<UndoOutcome | undefined>;
  onDone: () => void;
};

export function PunchesAdded({
  cafeName,
  onActivity,
  visit,
  repeat = false,
  onUndo,
  onDone,
}: PunchesAddedProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const minutesLeft = useUndoMinutes(visit.recordedAt);
  const [confirming, setConfirming] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [outcome, setOutcome] = useState<UndoOutcome | null>(null);
  const canUndo = minutesLeft > 0 && !outcome?.final;

  // Back closes the confirmation, but not while the undo is on its way.
  useEffect(() => {
    if (!confirming) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!undoing) setConfirming(false);
      return true;
    });
    return () => subscription.remove();
  }, [confirming, undoing]);

  async function undo() {
    setUndoing(true);
    setOutcome(null);
    const result = await onUndo();
    setUndoing(false);
    setConfirming(false);
    if (result) setOutcome(result);
  }

  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      trailing={<BandButton icon={X} label="Close" onPress={onDone} testID="added-close" />}
      overlay={
        confirming ? (
          <ConfirmUndo
            visit={visit}
            undoing={undoing}
            onConfirm={undo}
            onKeep={() => setConfirming(false)}
          />
        ) : null
      }
    >
      <ScrollView
        testID="punches-added"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: screenGutter(width),
            paddingBottom: insets.bottom + space[8],
          },
        ]}
      >
        <View style={styles.banner} accessibilityLiveRegion="polite">
          <Icon icon={Check} color="pink" />
          <Text weight="semibold" style={styles.bannerText}>
            {`${punchCount(visit.punchesAdded)} added for ${visit.customerName}`}
          </Text>
        </View>
        {repeat ? (
          <Body small color="textMuted" testID="added-repeat">
            {repeatNotice}
          </Body>
        ) : null}

        <Card bordered padding="compact" style={styles.card}>
          <Heading level="section">Last punch</Heading>
          <View style={styles.rows}>
            <Row label="Customer" value={visit.customerName} />
            <Row label="Added" value={addedLine(visit)} pink />
            <Row label="When" value={`${formatTime(visit.recordedAt)} by ${visit.by}`} />
          </View>
          <View style={styles.timer}>
            <View
              style={styles.track}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Time left to undo"
              accessibilityValue={{ min: 0, max: UNDO_WINDOW_MINUTES, now: minutesLeft }}
            >
              <View
                style={[styles.fill, { width: `${(minutesLeft / UNDO_WINDOW_MINUTES) * 100}%` }]}
              />
            </View>
            <Body small color="textMuted" tabular>
              {minutesLeft > 0
                ? `Undo is available for ${minutesLeft} more ${minutesLeft === 1 ? 'minute' : 'minutes'}`
                : 'Undo is no longer available'}
            </Body>
          </View>
        </Card>

        {outcome ? <ErrorLine text={outcome.message} testID="undo-error" /> : null}

        <View style={styles.spacer} />

        {canUndo ? (
          <Button
            testID="added-undo"
            variant="destructive"
            size="staff"
            icon={Undo2}
            label="Undo last punch"
            onPress={() => {
              setOutcome(null);
              setConfirming(true);
            }}
          />
        ) : null}
        <Button testID="added-next" size="staff" label="Scan next customer" onPress={onDone} />
      </ScrollView>
    </StaffFrame>
  );
}

function Row({ label, value, pink = false }: { label: string; value: string; pink?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text color="textMuted" style={styles.rowLabel}>
        {label}
      </Text>
      <Text color={pink ? 'pink' : 'text'} tabular style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

function ConfirmUndo({
  visit,
  undoing,
  onConfirm,
  onKeep,
}: {
  visit: LastVisit;
  undoing: boolean;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.scrim,
        { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + space[4] },
      ]}
    >
      <View style={styles.dialog} accessibilityViewIsModal testID="undo-confirm">
        <ScrollView contentContainerStyle={styles.dialogContent}>
          <View style={styles.dialogTitle}>
            <Icon icon={CircleAlert} color="danger" />
            <Heading level="section" style={styles.bannerText}>
              {undoTitle(visit)}
            </Heading>
          </View>
          <Body color="textMuted">{undoBody(visit)}</Body>
          <Button
            testID="undo-yes"
            variant="destructive"
            size="staff"
            icon={Undo2}
            label={undoing ? 'Undoing' : `Undo ${punchCount(visit.punchesAdded)}`}
            disabled={undoing}
            onPress={onConfirm}
          />
          <Button
            testID="undo-keep"
            variant="secondary"
            size="regular"
            label={`Keep the ${punchWord(visit.punchesAdded)}`}
            disabled={undoing}
            onPress={onKeep}
          />
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: space[5],
    gap: space[5],
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
    backgroundColor: colors.surface,
  },
  bannerText: {
    flex: 1,
  },
  card: {
    gap: 14,
  },
  rows: {
    gap: space[2],
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space[4],
  },
  rowLabel: {
    minWidth: 76,
  },
  rowValue: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 160,
  },
  timer: {
    gap: 6,
  },
  track: {
    height: timerBar.height,
    borderRadius: timerBar.radius,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: timerBar.radius,
    backgroundColor: colors.textMuted,
  },
  spacer: {
    flexGrow: 1,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    paddingHorizontal: space[4],
    backgroundColor: colors.scrim,
  },
  dialog: {
    flexShrink: 1,
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  dialogContent: {
    gap: space[4],
    padding: space[5],
  },
  dialogTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
