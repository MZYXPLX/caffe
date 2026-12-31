// Report a review (board 8.12) and Report sent (8.13). Five reasons, one picked, a line to add
// more, Send report. The writer is never told who reported; only the Commotion team removes a
// review. After sending, the reporter no longer sees it, and may hide everything from the writer,
// for themselves only.
import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { REPORT_REASONS, type ReportReason, type ReviewToReport } from '../../data';
import { dayMonth } from '../../lib/dates';
import {
  borderWidth,
  circle,
  colors,
  radii,
  screenGutter,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { cursor } from '../cursor';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Button, Heading, Icon, Text } from '../ui';

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function CloseBar({ title, onClose }: { title?: string; onClose: () => void }) {
  return (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={styles.topButton}
        testID="report-close"
      >
        <Icon icon={X} />
      </Pressable>
      {title ? (
        <Text weight="semibold" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

export type ReportViewProps = {
  review: ReviewToReport;
  onClose: () => void;
  onSend: (reason: ReportReason, note: string) => void;
  sending?: boolean;
  error?: string | null;
};

export function ReportView({ review, onClose, onSend, sending, error }: ReportViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [note, setNote] = useState('');

  return (
    <AboveKeyboard foot style={styles.screen} testID="report-review">
      <ScreenScroll contentContainerStyle={[styles.content, { paddingTop: insets.top }]}>
        <BlockTop />
        <CloseBar title="Report a review" onClose={onClose} />
        <View style={[styles.body, pad]}>
          <View style={styles.head}>
            <Heading>What is wrong?</Heading>
            <Text variant="small" color="textMuted">
              {`Review by ${review.author}, ${dayMonth(new Date(review.visitedAt))}`}
            </Text>
          </View>

          <View style={styles.reasons} accessibilityRole="radiogroup">
            {REPORT_REASONS.map((r, i) => {
              const picked = r === reason;
              return (
                <Pressable
                  key={r}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: picked }}
                  accessibilityLabel={r}
                  onPress={() => setReason(r)}
                  style={[styles.reason, i < REPORT_REASONS.length - 1 ? styles.divider : null]}
                  testID={`reason-${i}`}
                >
                  <Text style={styles.flex}>{r}</Text>
                  <View style={[styles.radio, picked ? styles.radioOn : null]}>
                    {picked ? <View style={styles.radioDot} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.group}>
            <Text variant="label" weight="semibold">
              Anything to add (optional)
            </Text>
            <TextInput
              {...cursor}
              value={note}
              onChangeText={setNote}
              maxLength={300}
              multiline
              accessibilityLabel="Anything to add, optional"
              placeholder="For the Commotion team only"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              testID="report-note"
            />
          </View>
          <Text variant="label" color="textMuted">
            {`${firstName(review.author)} is not told who reported it.`}
          </Text>
        </View>
      </ScreenScroll>
      <View style={[styles.action, pad, { paddingBottom: insets.bottom + space[4] }]}>
        {error ? (
          <Text variant="small" color="danger">
            {error}
          </Text>
        ) : null}
        <Button
          label="Send report"
          disabled={sending}
          onPress={() => onSend(reason, note)}
          testID="report-send"
        />
      </View>
    </AboveKeyboard>
  );
}

export type ReportSentViewProps = {
  author: string;
  /** Hidden already: the second button goes. */
  hidden: boolean;
  onBack: () => void;
  onHide: () => void;
};

export function ReportSentView({ author, hidden, onBack, onHide }: ReportSentViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="report-sent">
      <BlockTop />
      <CloseBar onClose={onBack} />
      <View style={[styles.thanks, pad]}>
        <View style={styles.tile}>
          <Icon icon={Check} />
        </View>
        {/* 30/36, so it keeps to one line at 390 (8.13). */}
        <Heading level="cafeName" style={styles.centre}>
          Thank you for telling us
        </Heading>
        <Text color="textMuted" style={styles.centre}>
          {hidden
            ? `The Commotion team will look at it. You no longer see reviews or the name of ${author}.`
            : 'The Commotion team will look at it. We have hidden this review from you.'}
        </Text>
      </View>
      <View style={[styles.sentButtons, pad, { paddingBottom: insets.bottom + space[4] }]}>
        <Button label="Back to reviews" onPress={onBack} testID="report-back" />
        {hidden ? null : (
          <Button
            variant="secondary"
            label={`Hide everything from ${author}`}
            onPress={onHide}
            testID="report-hide"
          />
        )}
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
  content: {
    paddingBottom: space[8],
  },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  topButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingTop: space[3],
    gap: space[5],
  },
  head: {
    gap: space[1],
  },
  reasons: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  reason: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  flex: {
    flex: 1,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: circle(22),
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: colors.text,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: circle(10),
    backgroundColor: colors.text,
  },
  group: {
    gap: space[2],
  },
  input: {
    minHeight: 72,
    padding: space[4],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
    color: colors.text,
    fontFamily: typeScale.body.fontFamily,
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    textAlignVertical: 'top',
    outlineWidth: 0,
  },
  action: {
    paddingTop: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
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
  sentButtons: {
    gap: space[3],
  },
});
