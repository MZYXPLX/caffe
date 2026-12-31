// Report a community or event (12.11), then Report sent (8.13's look). Five reasons, safety first;
// what to do if you are in danger now. The organisers are never told who reported.
import { Check, TriangleAlert, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  COMMUNITY_REPORT_NOTE_MAX,
  COMMUNITY_REPORT_REASONS,
  type CommunityReportReason,
  type ReportTarget,
} from '../../data';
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
import { Button, CommunityMark, Heading, Icon, Text } from '../ui';

function CloseBar({ title, onClose }: { title?: string; onClose: () => void }) {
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

export function ReportCommunityView({
  target,
  onClose,
  onSend,
  sending = false,
  error = null,
}: {
  target: ReportTarget;
  onClose: () => void;
  onSend: (reason: CommunityReportReason, note: string) => void;
  sending?: boolean;
  error?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const [reason, setReason] = useState<CommunityReportReason>(COMMUNITY_REPORT_REASONS[0]);
  const [note, setNote] = useState('');

  return (
    <AboveKeyboard foot style={styles.screen} testID="report-community">
      <ScreenScroll contentContainerStyle={[styles.content, { paddingTop: insets.top }]}>
        <BlockTop />
        <CloseBar title="Report" onClose={onClose} />
        <View style={[styles.body, pad]}>
          <View style={styles.head}>
            <CommunityMark name={target.community} size="list" />
            <View style={styles.flex}>
              <Heading accessibilityRole="header">What is wrong?</Heading>
              <Text variant="small" color="textMuted">
                {target.name}
              </Text>
            </View>
          </View>

          <View style={styles.reasons} accessibilityRole="radiogroup">
            {COMMUNITY_REPORT_REASONS.map((r, i) => {
              const picked = r === reason;
              return (
                <Pressable
                  key={r}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: picked }}
                  accessibilityLabel={r}
                  onPress={() => setReason(r)}
                  style={[
                    styles.reason,
                    i < COMMUNITY_REPORT_REASONS.length - 1 ? styles.divider : null,
                  ]}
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
              What happened (optional)
            </Text>
            <TextInput
              {...cursor}
              value={note}
              onChangeText={setNote}
              maxLength={COMMUNITY_REPORT_NOTE_MAX}
              multiline
              accessibilityLabel="What happened, optional"
              placeholder="For the Commotion team only"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              testID="report-note"
            />
          </View>

          <View style={styles.danger} accessible accessibilityRole="text">
            <Icon icon={TriangleAlert} size="small" color="caution" />
            <Text variant="small" style={styles.flex}>
              <Text variant="small" weight="semibold">
                In danger now?
              </Text>
              {' Call the police on 15 first.'}
            </Text>
          </View>
          <Text variant="label" color="textMuted">
            The organisers are not told who reported it.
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
          onPress={() => onSend(reason, note.trim())}
          testID="report-send"
        />
      </View>
    </AboveKeyboard>
  );
}

/** After sending: the same look as 8.13. */
export function CommunityReportSentView({
  target,
  onBack,
}: {
  target: ReportTarget;
  onBack: () => void;
}) {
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
        <Heading level="cafeName" style={styles.centre}>
          Thank you for telling us
        </Heading>
        <Text color="textMuted" style={styles.centre}>
          The Commotion team will look at it within 3 days, and reports about safety first. The
          organisers are not told who reported it.
        </Text>
      </View>
      <View style={[pad, { paddingBottom: insets.bottom + space[4] }]}>
        <Button
          label={target.kind === 'event' ? 'Back to the event' : `Back to ${target.name}`}
          onPress={onBack}
          testID="report-back"
        />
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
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
    minWidth: 0,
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
  danger: {
    padding: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  action: {
    paddingTop: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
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
