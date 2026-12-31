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
  punchCount,
  punchWord,
  repeatNotice,
  UNDO_WINDOW_MINUTES,
  undoBody,
  undoRefusalCopy,
  undoTitle,
  whenLine,
  type LastVisit,
} from '../../lib/staffCopy';
import { borderWidth, colors, radii, space, timerBar } from '../../theme';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { useFootLine } from '../FootLine';
import { Body, Button, Card, Heading, Icon, Text } from '../ui';
import { FadeIn, NoteBox, StaffPage, type StaffScreen } from './StaffFrame';
import { useUndoMinutes } from './useUndoMinutes';

/**
 * Why an undo did not happen; `final` when trying again cannot help. `unsure`: it got no answer, so
 * it may have happened, and only trying again can say.
 */
export type UndoOutcome = { message: string; final: boolean; unsure?: boolean };

export type PunchesAddedProps = StaffScreen & {
  visit: LastVisit;
  /** The scan was of a code already recorded: this is that first result. */
  repeat?: boolean;
  /** Something about an earlier try that got no answer. */
  note?: string;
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
  note,
  startConfirm = false,
  startOutcome,
  onUndo,
  onDone,
  ...screen
}: PunchesAddedProps) {
  const minutesLeft = useUndoMinutes(visit.recordedAt);
  const [confirming, setConfirming] = useState(startConfirm);
  const [undoing, setUndoing] = useState(false);
  const [outcome, setOutcome] = useState(startOutcome ?? null);
  // An undo that got no answer may have happened: it stays on offer until the server has said.
  const [unsure, setUnsure] = useState(startOutcome?.unsure ?? false);
  // The server's reason, or this phone's own clock once the 10 minutes are over.
  const why = outcome?.final
    ? outcome.message
    : minutesLeft > 0 || undoing || unsure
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
    if (!result) return;
    setOutcome(result);
    if (result.unsure) setUnsure(true);
  }

  return (
    <StaffPage
      {...screen}
      top={space[5]}
      pinned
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
      said={
        why ? (
          <FadeIn moves={screen.moves && !startOutcome}>
            <NoteBox icon={Info} tone="textMuted" text={why} testID="undo-refused" />
          </FadeIn>
        ) : outcome ? (
          <ErrorLine text={outcome.message} testID="undo-error" />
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
              label="Undo last punch"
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
          text={`${punchCount(visit.punchesAdded)} added for ${visit.customerName}`}
        />
      </View>
      {repeat ? (
        <Body small color="textMuted" testID="added-repeat">
          {repeatNotice}
        </Body>
      ) : null}
      {note ? <NoteBox icon={Info} tone="caution" text={note} testID="added-note" /> : null}

      <Card bordered padding="compact" style={styles.card}>
        <Heading level="section">Last punch</Heading>
        <View style={styles.rows}>
          <Row label="Customer" value={visit.customerName} />
          <Row label="Added" value={addedLine(visit)} pink />
          <Row label="When" value={whenLine(visit)} />
        </View>
        {why || minutesLeft === 0 ? null : (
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
    </StaffPage>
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
  const { measure, line } = useFootLine();
  return (
    <FadeIn
      moves={moves}
      style={[
        styles.scrim,
        { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + space[4] },
      ]}
    >
      <View style={styles.dialog} accessibilityViewIsModal testID="undo-confirm">
        <ScrollView {...measure} contentContainerStyle={styles.dialogContent}>
          <View style={styles.dialogTitle}>
            <Icon icon={CircleAlert} color="danger" />
            <Heading level="section" style={styles.flex}>
              {undoTitle(visit)}
            </Heading>
          </View>
          <Body color="textMuted">{undoBody(visit)}</Body>
        </ScrollView>
        {/* Always in reach: with large text only the words above them scroll. */}
        <View style={[styles.dialogActions, line ? styles.dialogApart : null]}>
          {line}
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
        </View>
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
  dialogActions: {
    gap: space[4],
    padding: space[5],
    paddingTop: 0,
  },
  dialogApart: {
    paddingTop: space[3],
  },
  dialogTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
