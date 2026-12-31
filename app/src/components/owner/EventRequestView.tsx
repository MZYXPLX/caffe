// Event request (14.3): a community asks to hold an event at the café. Who asks and how many
// events they have held, what, when and how many, their note, the perk the café gives people who
// come, then Accept event or Decline. Decline asks for a reason first. The same request is on the
// counter phone (17.1), worded by the same helpers (lib/staffEvents): the first answer counts, and
// one already given there says who gave it and when.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { EventPerk, EventRequest } from '../../data';
import {
  answeredLine,
  answerByLine,
  DECLINE_REASONS,
  perkHelp,
  requestCommunityLine,
  requestSizeLine,
  requestWhen,
} from '../../lib/staffEvents';
import { borderWidth, colors, radii, space } from '../../theme';
import {
  Body,
  Button,
  Card,
  CommunityMark,
  FilterChip,
  Heading,
  InnerBox,
  PressableScale,
  Text,
  useLargeText,
} from '../ui';
import { OwnerBar, OwnerPage, ownerStyles, PickOne } from './parts';

const PERKS: { key: EventPerk; label: string }[] = [
  { key: 'none', label: 'None' },
  { key: 'double_punch', label: 'Double punch' },
];

type Reason = (typeof DECLINE_REASONS)[number];

export type EventRequestViewProps = {
  request: EventRequest;
  cafeName: string;
  /** Every request waiting at the café, this one too, when there is more than one. */
  waiting?: Pick<EventRequest, 'eventId' | 'title'>[];
  onOpen?: (eventId: string) => void;
  /** The card's name for the perk line: "Grove". */
  cardName: string;
  /**
   * Already answered (here or on the counter phone), or lapsed: what to say, and no buttons.
   * `onRetry` sends the perk of an accepted event again.
   */
  closed: { lead: string; text: string; onRetry?: () => void } | null;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onAccept: (perk: EventPerk) => void;
  onDecline: (reason: string) => void;
  /** Boards only: open on the decline step with this reason chosen (its place in the list). */
  declineAt?: number;
};

export function EventRequestView({
  request,
  cafeName,
  waiting = [],
  onOpen,
  cardName,
  closed,
  busy,
  error,
  onBack,
  onAccept,
  onDecline,
  declineAt,
}: EventRequestViewProps) {
  const [perk, setPerk] = useState<EventPerk>('double_punch');
  // Large text: None and Double punch go one above the other.
  const large = useLargeText();
  const [declining, setDeclining] = useState(declineAt !== undefined);
  const [reason, setReason] = useState<Reason>(
    DECLINE_REASONS[declineAt ?? 0] ?? DECLINE_REASONS[0],
  );

  const errorLine = error ? (
    <Text variant="small" color="danger">
      {error}
    </Text>
  ) : null;
  const action = closed ? (
    <>
      {closed.onRetry ? (
        <Button
          label={busy ? 'Saving' : 'Save the perk again'}
          disabled={busy}
          onPress={closed.onRetry}
          testID="request-perk-again"
        />
      ) : null}
      <Button
        label="Back to Manage café"
        variant="secondary"
        disabled={busy}
        onPress={onBack}
        testID="request-back"
      />
    </>
  ) : declining ? (
    <>
      {errorLine}
      <Button
        label={busy ? 'Declining' : 'Decline event'}
        variant="destructive"
        disabled={busy}
        onPress={() => onDecline(reason)}
        testID="request-send-decline"
      />
      <Button
        label="Back"
        variant="secondary"
        disabled={busy}
        onPress={() => setDeclining(false)}
        testID="request-keep"
      />
    </>
  ) : (
    <>
      {errorLine}
      <Button
        label={busy ? 'Accepting' : 'Accept event'}
        disabled={busy}
        onPress={() => onAccept(perk)}
        testID="request-accept"
      />
      <Button
        label="Decline"
        variant="secondary"
        disabled={busy}
        onPress={() => setDeclining(true)}
        testID="request-decline"
      />
    </>
  );

  return (
    <OwnerPage
      street={false}
      top={<OwnerBar label="Manage café" onBack={onBack} />}
      action={action}
      testID="owner-request"
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Event request</Heading>
        {closed ? null : (
          <Text variant="small" color="textMuted" tabular>
            {`For ${cafeName}. ${answerByLine(request.answerBy)}`}
          </Text>
        )}
        {waiting.length > 0 ? (
          <View
            style={styles.waiting}
            accessibilityLabel="Requests waiting"
            testID="request-waiting"
          >
            {waiting.map((r) => (
              <FilterChip
                key={r.eventId}
                label={r.title}
                selected={r.eventId === request.eventId}
                disabled={busy}
                onPress={() => (r.eventId === request.eventId ? undefined : onOpen?.(r.eventId))}
                compact
              />
            ))}
          </View>
        ) : null}
      </View>

      <Card style={styles.card}>
        <View style={styles.who}>
          <CommunityMark id={request.community.id} name={request.community.name} size="list" />
          <View style={ownerStyles.flex}>
            <Text weight="semibold">{request.community.name}</Text>
            <Text variant="small" color="textMuted" tabular>
              {requestCommunityLine(request)}
            </Text>
          </View>
        </View>
        <View style={styles.what}>
          <Heading level="section">{request.title}</Heading>
          <Text tabular>{requestWhen(request.startsAt, request.endsAt)}</Text>
          <Text tabular>{requestSizeLine(request)}</Text>
        </View>
        {request.note ? (
          <InnerBox style={styles.note}>
            <Text variant="label" color="textMuted">
              {`Note from ${request.organiser}, organiser`}
            </Text>
            <Text variant="small">{request.note}</Text>
          </InnerBox>
        ) : null}
      </Card>

      {closed ? (
        <View accessible accessibilityRole="alert" style={styles.group} testID="request-answered">
          <Text weight="semibold" color="caution">
            {closed.lead}
          </Text>
          <Body>{closed.text}</Body>
        </View>
      ) : declining ? (
        <View style={styles.group} testID="request-reasons">
          <Text variant="small" weight="semibold">
            Why decline? The organiser sees this.
          </Text>
          <PickOne
            options={DECLINE_REASONS}
            picked={reason}
            onPick={setReason}
            label="Why decline"
          />
        </View>
      ) : (
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Event perk for attendees (optional)
          </Text>
          <View
            style={[styles.perks, large ? styles.stacked : null]}
            accessibilityRole="radiogroup"
          >
            {PERKS.map(({ key, label }) => {
              const on = key === perk;
              const tone = key === 'double_punch' ? 'pink' : 'text';
              return (
                <PressableScale
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={label}
                  onPress={() => setPerk(key)}
                  style={[
                    styles.perk,
                    on ? { borderColor: colors[tone], borderWidth: borderWidth.strong } : null,
                  ]}
                  testID={`perk-${key}`}
                >
                  <Text weight="semibold" color={on ? tone : 'text'}>
                    {label}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
          <Body small color="textMuted">
            {perkHelp(perk, cardName)}
          </Body>
        </View>
      )}
    </OwnerPage>
  );
}

/** What the screen says when the request is already answered. */
export const answeredText = (answered: NonNullable<EventRequest['answered']>) => ({
  lead: 'Already answered',
  text: answeredLine(answered),
});

export const styles = StyleSheet.create({
  head: {
    gap: space[2],
  },
  waiting: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  card: {
    gap: space[4],
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  what: {
    gap: space[1],
  },
  note: {
    padding: space[4],
    gap: space[1],
  },
  group: {
    gap: space[3],
  },
  perks: {
    flexDirection: 'row',
    gap: space[3],
  },
  stacked: {
    flexDirection: 'column',
  },
  perk: {
    flex: 1,
    paddingHorizontal: space[3],
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
