// "Punches added" and the last punch (canvas 15), with the undo confirmation over it, what a code
// scanned twice shows (21c), and why an undo was refused (22). Also where the scanner's "Undo last
// punch" leads.
import { Check, CircleAlert, Info, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '../../lib/haptics';
import {
  addedLine,
  checkInOnly,
  eventLine,
  formatTime,
  punchCount,
  punchWord,
  repeatNotice,
  UNDO_WINDOW_MINUTES,
  undoBody,
  undoRefusalCopy,
  undoTitle,
  type LastVisit,
} from '../../lib/staffCopy';
import { borderWidth, colors, radii, space, timerBar } from '../../theme';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, Heading, Icon, Text } from '../ui';
import { FadeIn, NoteBox, StaffPage, type StaffScreen } from './StaffFrame';
import { useUndoMinutes } from './useUndoMinutes';

/** Why an undo did not happen; `final` when trying again cannot help. */
export type UndoOutcome = { message: string; final: boolean };

export type PunchesAddedProps = StaffScreen & {
  visit: LastVisit;
  /** The scan was of a code already recorded: this is that first result. */
  repeat?: boolean;
  /** Opens with the question already asked, or answered, for a board of the preview page. */
  startConfirm?: boolean;
  startOutcome?: UndoOutcome;
  /** Takes the visit back. Returns something only when it did not. */
  onUndo: () => Promise<UndoOutcome | undefined>;
  onDone: () => void;
};

export function PunchesAdded({
  visit,
  repeat = false,
  startConfirm = false,
  startOutcome,
  onUndo,
  onDone,
  ...screen
}: PunchesAddedProps) {
  const minutesLeft = useUndoMinutes(visit.recordedAt);
  const noDrink = checkInOnly(visit);
  const [confirming, setConfirming] = useState(startConfirm);
  const [undoing, setUndoing] = useState(false);
  const [outcome, setOutcome] = useState(startOutcome ?? null);
  // The server's reason, or this phone's own clock once the 10 minutes are over.
  const why = outcome?.final
    ? outcome.message
    : minutesLeft > 0 || undoing
      ? null
      : undoRefusalCopy.too_late;

  // Back closes the confirmation, but not while the undo is on its way.
  useCounterBack(
    confirming
      ? () => {
          if (!undoing) setConfirming(false);
        }
      : null,
  );

  async function undo() {
    if (undoing) return;
    haptics.medium();
    setUndoing(true);
    setOutcome(null);
    const result = await onUndo();
    setUndoing(false);
    setConfirming(false);
    if (result) setOutcome(result);
  }

  return (
    <StaffPage
      {...screen}
      top={space[5]}
      testID="punches-added"
      close={{ onPress: onDone, testID: 'added-close' }}
      overlay={
        confirming && !why ? (
          <ConfirmUndo
            moves={screen.moves}
            visit={visit}
            undoing={undoing}
            onConfirm={undo}
            onKeep={() => setConfirming(false)}
          />
        ) : null
      }
      footer={
        <>
          {why ? null : (
            <Button
              testID="added-undo"
              variant="destructive"
              size="staff"
              icon={Undo2}
              label={noDrink ? 'Undo check-in' : 'Undo last punch'}
              onPress={() => {
                setOutcome(null);
                setConfirming(true);
              }}
            />
          )}
          <Button testID="added-next" size="staff" label="Scan next customer" onPress={onDone} />
        </>
      }
    >
      <View accessibilityLiveRegion="polite">
        <NoteBox
          icon={Check}
          tone="pink"
          text={
            noDrink
              ? `${visit.customerName} is checked in`
              : `${punchCount(visit.punchesAdded)} added for ${visit.customerName}`
          }
        />
      </View>
      {repeat ? (
        <Body small color="textMuted" testID="added-repeat">
          {repeatNotice}
        </Body>
      ) : null}

      <Card bordered padding="compact" style={styles.card}>
        <Heading level="section">{noDrink ? 'Last check-in' : 'Last punch'}</Heading>
        <View style={styles.rows}>
          <Row label="Customer" value={visit.customerName} />
          <Row label="Added" value={addedLine(visit)} pink={!noDrink} />
          {visit.event ? <Row label="Event" value={eventLine(visit.event)} /> : null}
          <Row label="When" value={`${formatTime(visit.recordedAt)} by ${firstName(visit.by)}`} />
        </View>
        {why ? null : (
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
              {`Undo is available for ${minutesLeft} more ${minutesLeft === 1 ? 'minute' : 'minutes'}`}
            </Body>
          </View>
        )}
      </Card>

      {why ? (
        <FadeIn moves={screen.moves && !startOutcome}>
          <NoteBox icon={Info} tone="textMuted" text={why} testID="undo-refused" />
        </FadeIn>
      ) : outcome ? (
        <ErrorLine text={outcome.message} testID="undo-error" />
      ) : null}
    </StaffPage>
  );
}

const firstName = (name: string) => name.split(' ')[0];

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
  moves,
  visit,
  undoing,
  onConfirm,
  onKeep,
}: {
  moves: boolean;
  visit: LastVisit;
  undoing: boolean;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  const insets = useSafeAreaInsets();
  const what = checkInOnly(visit) ? 'check-in' : null;
  return (
    <FadeIn
      moves={moves}
      style={[
        styles.scrim,
        { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + space[4] },
      ]}
    >
      <View style={styles.dialog} accessibilityViewIsModal testID="undo-confirm">
        <ScrollView contentContainerStyle={styles.dialogContent}>
          <View style={styles.dialogTitle}>
            <Icon icon={CircleAlert} color="danger" />
            <Heading level="section" style={styles.flex}>
              {undoTitle(visit)}
            </Heading>
          </View>
          <Body color="textMuted">{undoBody(visit)}</Body>
          <Button
            testID="undo-yes"
            variant="destructive"
            size="staff"
            icon={Undo2}
            label={undoing ? 'Undoing' : `Undo ${what ?? punchCount(visit.punchesAdded)}`}
            disabled={undoing}
            onPress={onConfirm}
          />
          <Button
            testID="undo-keep"
            variant="secondary"
            size="regular"
            label={`Keep the ${what ?? punchWord(visit.punchesAdded)}`}
            disabled={undoing}
            onPress={onKeep}
          />
        </ScrollView>
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  flex: {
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
