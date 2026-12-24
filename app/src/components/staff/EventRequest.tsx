// A community's request to hold an event here, on the counter phone (17.1): the same as the
// owner's own (14.3), in staff mode. Only an owner on shift sees it. The perk is the café's to set;
// Decline asks for a reason for the organiser. The first answer counts: one already given, here or
// on the owner's own phone, says who gave it and when.
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { EventPerk } from '../../data/types';
import {
  answeredLine,
  answerByLine,
  DECLINE_REASONS,
  perkHelp,
  requestCommunityLine,
  requestSizeLine,
  requestWhen,
  type EventRequest as Request,
} from '../../lib/staffEvents';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, CommunityMark, Heading, Label, Text, useLargeText } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { StaffPage, type StaffScreen } from './StaffFrame';

export type EventAnswer = { accept: true; perk: EventPerk } | { accept: false; reason: string };

/** What answering said, when this screen stays: already answered, or no answer reached. */
export type AnswerOutcome =
  { already: { by: string; at: string; accepted: boolean } } | { message: string };

export type EventRequestProps = StaffScreen & {
  request: Request;
  /** Opens at the reasons for declining (a preview board). */
  startDeclining?: boolean;
  /** The card the perk punches, for the line under it: "the Juniper card". */
  brandName: string;
  /** Sends the answer. Returns something only when this screen should say more. */
  onAnswer: (answer: EventAnswer) => Promise<AnswerOutcome | undefined>;
  onClose: () => void;
};

const PERKS: { value: EventPerk; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'double_punch', label: 'Double punch' },
];

export function EventRequest({
  request,
  startDeclining = false,
  brandName,
  onAnswer,
  onClose,
  ...screen
}: EventRequestProps) {
  const [perk, setPerk] = useState<EventPerk>('double_punch');
  const [declining, setDeclining] = useState(startDeclining);
  const [reason, setReason] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState(request.answered);
  const busy = useRef(false);
  // Large text: None and Double punch go one above the other.
  const large = useLargeText();

  // Back leaves the reasons for the request first; nothing while an answer is on its way.
  useCounterBack(working ? () => {} : declining ? () => setDeclining(false) : null);

  async function send(answer: EventAnswer) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setError(null);
    const outcome = await onAnswer(answer);
    busy.current = false;
    setWorking(false);
    if (!outcome) return;
    if ('already' in outcome) setAnswered(outcome.already);
    else setError(outcome.message);
  }

  const footer = answered ? (
    <Button testID="request-close" size="staff" label="Back to scanner" onPress={onClose} />
  ) : declining ? (
    <>
      {error ? <ErrorLine text={error} testID="request-error" /> : null}
      <Button
        testID="request-decline-send"
        size="staff"
        variant="destructive"
        label={working ? 'Declining' : 'Decline event'}
        disabled={working || reason === null}
        onPress={() => reason && send({ accept: false, reason })}
      />
      <Button
        testID="request-decline-back"
        variant="secondary"
        label="Back"
        disabled={working}
        onPress={() => setDeclining(false)}
      />
    </>
  ) : (
    <>
      {error ? <ErrorLine text={error} testID="request-error" /> : null}
      <Button
        testID="request-accept"
        size="staff"
        label={working ? 'Accepting' : 'Accept event'}
        disabled={working}
        onPress={() => send({ accept: true, perk })}
      />
      <Button
        testID="request-decline"
        variant="secondary"
        label="Decline"
        disabled={working}
        onPress={() => setDeclining(true)}
      />
    </>
  );

  return (
    <StaffPage
      {...screen}
      arrive="fade"
      top={space[5]}
      gap={space[4]}
      testID="event-request"
      close={{ label: 'Close', disabled: working, onPress: onClose, testID: 'request-x' }}
      footer={footer}
    >
      <View style={styles.title}>
        <Heading accessibilityRole="header">Event request</Heading>
        {answered ? null : (
          <Body small color="textMuted" tabular>
            {answerByLine(request.answerBy)}
          </Body>
        )}
      </View>

      <Card padding="compact" style={styles.request}>
        <View style={styles.row}>
          <CommunityMark id={request.community.id} name={request.community.name} size="card" />
          <View style={styles.flex}>
            <Text weight="semibold">{request.community.name}</Text>
            <Body small color="textMuted" tabular>
              {requestCommunityLine(request)}
            </Body>
          </View>
        </View>
        <View style={styles.what}>
          <Heading level="section">{request.title}</Heading>
          <Body tabular>{requestWhen(request.startsAt, request.endsAt)}</Body>
          <Body tabular>{requestSizeLine(request)}</Body>
        </View>
        {request.note ? (
          <View style={styles.note}>
            <Label color="textMuted">{`Note from ${request.organiser}, organiser`}</Label>
            <Body small>{request.note}</Body>
          </View>
        ) : null}
      </Card>

      {answered ? (
        <View
          style={styles.answered}
          accessible
          accessibilityRole="alert"
          testID="request-answered"
        >
          <Text weight="semibold" color="caution">
            Already answered
          </Text>
          <Body>{answeredLine(answered)}</Body>
        </View>
      ) : declining ? (
        <View style={styles.group} accessibilityRole="radiogroup" testID="request-reasons">
          <Text weight="semibold">Why decline? The organiser sees this.</Text>
          {DECLINE_REASONS.map((text) => (
            <Choice
              key={text}
              label={text}
              chosen={reason === text}
              onPress={() => setReason(text)}
            />
          ))}
        </View>
      ) : (
        <View style={styles.group}>
          <Text weight="semibold">Event perk for attendees (optional)</Text>
          <View
            style={[styles.perks, large ? styles.stacked : null]}
            accessibilityRole="radiogroup"
          >
            {PERKS.map(({ value, label }) => (
              <Choice
                key={value}
                label={label}
                chosen={perk === value}
                tone={value === 'double_punch' ? 'pink' : 'text'}
                onPress={() => setPerk(value)}
                testID={`request-perk-${value}`}
                half={!large}
              />
            ))}
          </View>
          <Body small color="textMuted">
            {perkHelp(perk, brandName)}
          </Body>
        </View>
      )}
    </StaffPage>
  );
}

/** One choice of a few: a 56 tall tile, its edge and words in the tone when chosen. */
function Choice({
  label,
  chosen,
  tone = 'text',
  onPress,
  testID,
  half = false,
}: {
  label: string;
  chosen: boolean;
  tone?: 'pink' | 'text';
  onPress: () => void;
  testID?: string;
  half?: boolean;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={label}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.choice,
        half ? styles.half : null,
        chosen ? { borderColor: colors[tone], borderWidth: borderWidth.strong } : null,
        pressed ? styles.pressed : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      <Text weight="semibold" color={chosen ? tone : 'text'} style={styles.centre}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  title: {
    gap: 6,
  },
  request: {
    gap: space[3],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  what: {
    gap: 2,
  },
  note: {
    gap: space[1],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  answered: {
    gap: space[1],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  group: {
    gap: 10,
  },
  perks: {
    flexDirection: 'row',
    gap: space[2],
  },
  stacked: {
    flexDirection: 'column',
  },
  choice: {
    minHeight: tapTarget.staff,
    justifyContent: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  half: {
    flex: 1,
  },
  centre: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
});
