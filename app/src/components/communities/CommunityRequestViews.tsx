// After asking for a community: sent (12.18), your request while the team looks at it (12.20), with
// Withdraw asked once, and not approved with the team's reason (12.21).
import { Clock, Send } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CommunityRequest } from '../../data';
import { dayMonth } from '../../lib/dates';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Body, Button, Heading, Icon, Text, useLargeText } from '../ui';
import { AskSheet, ScreenTop } from './parts';

/** The top row, the content, and what sits at the foot of the screen when there is room. */
function RequestScreen({
  top,
  children,
  foot,
  centred = false,
  testID,
}: {
  top: ReactNode;
  children: ReactNode;
  foot: ReactNode;
  centred?: boolean;
  testID: string;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <ScreenScroll
      testID={testID}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top, paddingBottom: insets.bottom + space[6] },
      ]}
    >
      <BlockTop />
      {top}
      <View style={[styles.body, pad, centred ? styles.centred : null]}>{children}</View>
      <View style={[styles.foot, pad]}>{foot}</View>
    </ScreenScroll>
  );
}

export function CommunitySentView({
  pushes,
  onDone,
}: {
  /** Whether the answer comes as a push. */
  pushes: boolean;
  onDone: () => void;
}) {
  const steps = [
    'We look at your community and its link.',
    pushes ? 'You get a notification with our answer.' : 'Our answer shows in your notifications.',
    'If it is a yes, you are its first organiser and can propose your first event.',
  ];
  return (
    <RequestScreen
      testID="community-sent"
      centred
      top={<ScreenTop onBack={onDone} close />}
      foot={<Button label="Back to Communities" onPress={onDone} testID="sent-done" />}
    >
      <View style={styles.sent}>
        <View style={styles.badge}>
          <Icon icon={Send} />
        </View>
        <Heading level="cafeName" accessibilityRole="header" style={styles.centre}>
          Sent to the Commotion team
        </Heading>
        <Body color="textMuted" style={styles.centre}>
          We read every request ourselves and answer within 7 days.
        </Body>
      </View>
      <View style={[styles.card, styles.next]}>
        <Text variant="label" color="textMuted">
          What happens next
        </Text>
        {steps.map((step, i) => (
          <View key={step} style={styles.step} accessible accessibilityLabel={`${i + 1}. ${step}`}>
            <View style={styles.number}>
              <Text variant="small" weight="semibold" tabular>
                {String(i + 1)}
              </Text>
            </View>
            <Body style={styles.flex}>{step}</Body>
          </View>
        ))}
      </View>
    </RequestScreen>
  );
}

const day = (at: string) => dayMonth(new Date(at));

export function RequestWaitingView({
  request,
  busy,
  error,
  onBack,
  onWithdraw,
}: {
  request: CommunityRequest;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onWithdraw: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const large = useLargeText();
  const rows = [
    ['Name', request.name],
    ['Kind', request.kind],
    ['About', request.about],
    ['Link', request.link],
    ['People', request.people],
    ['Meets', request.often],
  ] as const;
  return (
    <RequestScreen
      testID="community-request"
      top={<ScreenTop onBack={onBack} title="Communities" />}
      foot={
        <>
          <Text variant="small" color="textMuted">
            To change something, withdraw the request and send it again.
          </Text>
          {error ? <ErrorLine text={error} testID="withdraw-error" /> : null}
          <Button
            label="Withdraw request"
            variant="destructive"
            size="compact"
            disabled={busy}
            onPress={() => setAsking(true)}
            testID="withdraw"
          />
        </>
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Your request</Heading>
        <Text variant="small" color="textMuted" tabular>
          {`Sent ${day(request.sentAt)}`}
        </Text>
      </View>
      <View style={styles.status} accessible>
        <Icon icon={Clock} size="inline" color="caution" />
        <View style={styles.flex}>
          <Text variant="small" weight="semibold">
            We are looking at it
          </Text>
          <Text variant="small" color="textMuted" tabular>
            {`You will have an answer by ${day(request.answerBy)}.`}
          </Text>
        </View>
      </View>
      <View style={[styles.card, styles.details]}>
        {rows.map(([label, value], i) => (
          <View
            key={label}
            accessible
            style={[large ? styles.detailStack : styles.detail, i > 0 ? styles.divider : null]}
          >
            <Text variant="small" color="textMuted" style={large ? null : styles.detailLabel}>
              {label}
            </Text>
            <Text variant="small" style={large ? null : styles.flex}>
              {value}
            </Text>
          </View>
        ))}
      </View>
      <AskSheet
        visible={asking}
        title="Withdraw your request?"
        onClose={() => setAsking(false)}
        testID="withdraw-sheet"
      >
        <Body color="textMuted">The team stops looking at it. You can send it again at once.</Body>
        <Button
          label="Withdraw request"
          variant="destructive"
          onPress={() => {
            setAsking(false);
            onWithdraw();
          }}
          testID="withdraw-confirm"
        />
        <Button label="Keep it" variant="secondary" onPress={() => setAsking(false)} />
      </AskSheet>
    </RequestScreen>
  );
}

export function RequestDeclinedView({
  request,
  onBack,
  onSendAgain,
}: {
  request: CommunityRequest;
  onBack: () => void;
  onSendAgain: () => void;
}) {
  const again = request.canSendAgain;
  return (
    <RequestScreen
      testID="community-declined"
      top={<ScreenTop onBack={onBack} title="Communities" />}
      foot={
        <>
          {again ? <Button label="Send again" onPress={onSendAgain} testID="send-again" /> : null}
          <Button
            label="Back to Communities"
            variant="secondary"
            size="compact"
            onPress={onBack}
            testID="declined-back"
          />
        </>
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Not approved this time</Heading>
        <Text variant="small" color="textMuted" tabular>
          {[request.name, request.answeredAt ? `answered ${day(request.answeredAt)}` : '']
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <View style={[styles.card, styles.reason]} accessible testID="declined-reason">
        <Text variant="label" color="textMuted">
          From the Commotion team
        </Text>
        <Body>{request.reason ?? ''}</Body>
      </View>
      <Text variant="small" color="textMuted">
        Nothing was listed, and nobody else saw your request.
      </Text>
      {again ? null : (
        <Text variant="small" testID="declined-final">
          It was turned down for breaking the rules, so you cannot send another request.
        </Text>
      )}
    </RequestScreen>
  );
}

const BADGE = 72;
const NUMBER = 28;

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1 },
  body: { flexGrow: 1, paddingTop: space[5], gap: space[5] },
  centred: { justifyContent: 'center' },
  foot: { paddingTop: space[5], gap: space[3] },
  flex: { flex: 1, minWidth: 0 },
  centre: { textAlign: 'center' },
  sent: { alignItems: 'center', gap: space[3] },
  badge: {
    width: BADGE,
    height: BADGE,
    marginBottom: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  card: { borderRadius: radii.card, backgroundColor: colors.surface },
  next: { padding: space[4], gap: 14 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  // Grows with large text.
  number: {
    minWidth: NUMBER,
    minHeight: NUMBER,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.iconTile,
    backgroundColor: colors.surfaceInner,
  },
  head: { gap: 6 },
  status: {
    paddingHorizontal: 14,
    paddingVertical: space[3],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  details: { paddingHorizontal: space[4], paddingVertical: space[1] },
  detail: { paddingVertical: 10, flexDirection: 'row', gap: space[3] },
  detailStack: { paddingVertical: 10, gap: 2 },
  detailLabel: { width: 96 },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  reason: { padding: space[4], gap: space[2] },
});
