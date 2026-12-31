// Report a review (14.6) and Report sent (14.7), as the café's owner. Not the customer's report
// (8.12): five reasons for a café, a note for the Commotion team, and the review stays up while
// they check. A low score alone is not a reason. They answer within 3 days.
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  OWNER_NOTE_MAX_CHARS,
  OWNER_REPORT_REASONS,
  REPORT_ANSWER_DAYS,
  type OwnerReportReason,
} from '../../data';
import { dayMonth } from '../../lib/dates';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { cursor } from '../cursor';
import { BlockTop } from '../map/BlockTop';
import { Button, Heading, Icon, Text } from '../ui';
import { OwnerBar, OwnerPage, ownerStyles, PickOne } from './parts';

export type OwnerReportViewProps = {
  author: string;
  visitedAt: string;
  /** Reported already: the button says so and is off. */
  reported: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSend: (reason: OwnerReportReason, note: string) => void;
};

export function OwnerReportView({
  author,
  visitedAt,
  reported,
  busy,
  error,
  onClose,
  onSend,
}: OwnerReportViewProps) {
  const [reason, setReason] = useState<OwnerReportReason>(OWNER_REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  return (
    <OwnerPage
      top={<OwnerBar label="Report a review" close onBack={onClose} />}
      testID="owner-report"
      action={
        <>
          {error ? (
            <Text variant="small" color="danger">
              {error}
            </Text>
          ) : null}
          <Button
            label={reported ? 'Reported' : 'Send report'}
            disabled={busy || reported}
            onPress={() => onSend(reason, note)}
            testID="owner-report-send"
          />
        </>
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">What is wrong with it?</Heading>
        <Text variant="small" color="textMuted">
          {`Review by ${author}, ${dayMonth(new Date(visitedAt))}`}
        </Text>
      </View>
      <PickOne
        options={OWNER_REPORT_REASONS}
        picked={reason}
        onPick={setReason}
        label="What is wrong with it"
      />
      <View style={styles.group}>
        <Text variant="small" weight="semibold">
          Anything to add (optional)
        </Text>
        <TextInput
          {...cursor}
          value={note}
          onChangeText={setNote}
          maxLength={OWNER_NOTE_MAX_CHARS}
          multiline
          accessibilityLabel="Anything to add, optional, for the Commotion team only"
          placeholder="For the Commotion team only"
          placeholderTextColor={colors.textMuted}
          style={[ownerStyles.input, styles.note]}
          testID="owner-report-note"
        />
        <Text variant="label" color="textMuted">
          The review stays up while the Commotion team checks it. A low score alone is not a reason
          to remove it.
        </Text>
      </View>
    </OwnerPage>
  );
}

export function OwnerReportSentView({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="owner-report-sent">
      <BlockTop />
      <OwnerBar close onBack={onBack} />
      <View style={[styles.thanks, pad]}>
        <View style={styles.tile}>
          <Icon icon={Check} />
        </View>
        <Heading level="cafeName" accessibilityRole="header" style={styles.centre}>
          Report sent
        </Heading>
        <Text color="textMuted" style={styles.centre}>
          {`The Commotion team checks reports within ${REPORT_ANSWER_DAYS} days and tells you what they decide. The review stays up until then.`}
        </Text>
      </View>
      <View style={[pad, { paddingBottom: insets.bottom + space[4] }]}>
        <Button label="Back to reviews" onPress={onBack} testID="owner-report-back" />
      </View>
    </View>
  );
}

const TILE = 72;

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  head: {
    gap: space[1],
  },
  group: {
    gap: space[2],
  },
  note: {
    minHeight: 72,
  },
  thanks: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
  },
  tile: {
    width: TILE,
    height: TILE,
    marginBottom: space[3],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  centre: {
    textAlign: 'center',
  },
});
