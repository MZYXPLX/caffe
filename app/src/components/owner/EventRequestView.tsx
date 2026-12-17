// Event request (14.3): a community asks to hold an event at the café. Who asks and how many
// events they have held, what, when and how many, their note, the perk the café gives people who
// come, then Accept event or Decline. Decline asks for a reason first. The same request is on the
// counter phone (17.1): the first answer counts, and a request answered there says so here.
import { StyleSheet, TextInput, View } from 'react-native';
import { useState } from 'react';

import type { EventPerk, EventRequest } from '../../data';
import { colors, radii, space, borderWidth } from '../../theme';
import { timeRange } from '../communities/format';
import { Body, Button, Card, CommunityMark, Heading, InnerBox, PressableScale, Text } from '../ui';
import { dayLine, OwnerBar, OwnerPage, ownerStyles } from './parts';
import { clock } from '../../lib/dates';

const PERKS: { key: EventPerk; label: string }[] = [
  { key: 'none', label: 'None' },
  { key: 'double_punch', label: 'Double punch' },
];

/** "Up to 12 people · open to all". */
function whoLine(request: EventRequest): string {
  const who =
    request.audience === 'women'
      ? 'women only, approval needed'
      : request.audience === 'adults'
        ? '18+, approval needed'
        : 'open to all';
  const repeat =
    request.repeat === 'weekly'
      ? ' · every week'
      : request.repeat === 'monthly'
        ? ' · every month'
        : '';
  return `Up to ${request.capacity} people · ${who}${repeat}`;
}

export type EventRequestViewProps = {
  request: EventRequest;
  cafeName: string;
  /** The card's short name: "Grove". */
  cardName: string;
  /** Answered on the counter phone first, or lapsed: no buttons. */
  closed: { text: string } | null;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onAccept: (perk: EventPerk) => void;
  onDecline: (reason: string) => void;
};

export function EventRequestView({
  request,
  cafeName,
  cardName,
  closed,
  busy,
  error,
  onBack,
  onAccept,
  onDecline,
}: EventRequestViewProps) {
  const [perk, setPerk] = useState<EventPerk>('none');
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const start = new Date(request.startsAt);
  const answerBy = new Date(request.answerBy);
  const pastEvents = request.community.pastEvents;

  const action = closed ? (
    <Button
      label="Back to Manage café"
      variant="secondary"
      onPress={onBack}
      testID="request-back"
    />
  ) : declining ? (
    <>
      {error ? (
        <Text variant="small" color="danger">
          {error}
        </Text>
      ) : null}
      <Button
        label="Send decline"
        variant="destructive"
        disabled={busy || reason.trim().length === 0}
        onPress={() => onDecline(reason.trim())}
        testID="request-send-decline"
      />
      <Button
        label="Keep the request"
        variant="secondary"
        onPress={() => setDeclining(false)}
        testID="request-keep"
      />
    </>
  ) : (
    <>
      {error ? (
        <Text variant="small" color="danger">
          {error}
        </Text>
      ) : null}
      <Button
        label="Accept event"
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
        <Heading accessibilityRole="header">
          {request.isChange ? 'New time asked' : 'Event request'}
        </Heading>
        <Text variant="small" color="textMuted">
          {closed
            ? closed.text
            : `For ${cafeName}. Answer by ${dayLine(answerBy)}, ${clock(answerBy)}, or the request lapses.`}
        </Text>
      </View>

      <Card style={styles.card}>
        <View style={styles.who}>
          <CommunityMark name={request.community.name} size="list" />
          <View style={ownerStyles.flex}>
            <Text weight="semibold">{request.community.name}</Text>
            <Text variant="small" color="textMuted">
              {`${request.community.kind} · ${pastEvents} past ${pastEvents === 1 ? 'event' : 'events'} at partner cafés`}
            </Text>
          </View>
        </View>
        <View style={styles.what}>
          <Heading level="section">{request.title}</Heading>
          <Text>{`${dayLine(start)} · ${timeRange(start, new Date(request.endsAt))}`}</Text>
          <Text>{whoLine(request)}</Text>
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

      {closed ? null : declining ? (
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Why can you not host it?
          </Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            maxLength={200}
            multiline
            autoFocus
            accessibilityLabel="Why you cannot host it"
            placeholder="For example, the upstairs room is booked that day"
            placeholderTextColor={colors.textMuted}
            style={[ownerStyles.input, styles.reason]}
            testID="request-reason"
          />
          <Text variant="label" color="textMuted">
            {`${request.organiser} sees this and can ask another café.`}
          </Text>
        </View>
      ) : (
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Event perk for attendees (optional)
          </Text>
          <View style={styles.perks} accessibilityRole="radiogroup">
            {PERKS.map(({ key, label }) => {
              const on = key === perk;
              const pink = on && key === 'double_punch';
              return (
                <PressableScale
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={label}
                  onPress={() => setPerk(key)}
                  style={[styles.perk, on ? (pink ? styles.perkPink : styles.perkOn) : null]}
                  testID={`perk-${key}`}
                >
                  <Text weight="semibold" color={pink ? 'pink' : 'text'}>
                    {label}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
          <Body small color="textMuted">
            {perk === 'double_punch'
              ? `Each drink ordered at the event adds 2 punches to the ${cardName} card.`
              : 'People who come collect punches as on any visit. Only you set a perk.'}
          </Body>
        </View>
      )}
    </OwnerPage>
  );
}

const styles = StyleSheet.create({
  head: {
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
  perk: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  perkOn: {
    borderColor: colors.text,
    borderWidth: 2,
  },
  perkPink: {
    borderColor: colors.pink,
    borderWidth: 2,
  },
  reason: {
    minHeight: 96,
  },
});
