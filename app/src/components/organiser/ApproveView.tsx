// Who wants to join an approval event (13.10 to 13.12): each person's name and how many of the
// community's events they came to, never a number. Approve while there is room; once full,
// Waitlist puts them on it in the order approved. They get a push either way.
import { Users } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { JoinRequest, OrganiserEvent } from '../../data';
import { borderWidth, circle, colors, radii, space } from '../../theme';
import { Button, Heading, PartsText, Text, useLargeText } from '../ui';
import { shortDay } from './copy';
import { Notice, OrganiserScreen, PlacesTaken } from './parts';

/** "Came to 3 of your events", "First time at one of your events". */
export const cameToText = (n: number) =>
  n === 0 ? 'First time at one of your events' : `Came to ${n} of your events`;

export function ApproveView({
  event,
  requests,
  busy,
  error,
  pushes = true,
  onBack,
  onAnswer,
  onShare,
}: {
  event: OrganiserEvent;
  requests: JoinRequest[];
  busy: string | null;
  error: string | null;
  /** Whether pushes go out: to the organisers for a request, and to the person for an answer. */
  pushes?: boolean;
  onBack: () => void;
  onAnswer: (person: JoinRequest, answer: 'approve' | 'waitlist' | 'decline') => void;
  onShare: () => void;
}) {
  const full = event.placesLeft === 0;
  const none = requests.length === 0;
  const large = useLargeText();
  return (
    <OrganiserScreen
      testID="approve-people"
      top={{ onBack, title: 'Your events' }}
      bottom={
        none ? (
          <Button
            label="Share the event"
            variant="secondary"
            onPress={onShare}
            testID="approve-share"
          />
        ) : undefined
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Who wants to join</Heading>
        <PartsText variant="small" color="textMuted">
          {`${event.title} · ${shortDay(event.startsAt)} · ${event.cafe.name}`}
        </PartsText>
      </View>
      <PlacesTaken going={event.going} capacity={event.capacity} />

      {full && !none ? (
        <Notice icon={Users} testID="approve-full">
          <Text variant="small" weight="semibold">
            The event is full.
          </Text>
          {' People you approve now join the waitlist in order.'}
        </Notice>
      ) : null}

      {none ? (
        <View style={[styles.card, styles.edged]} testID="approve-none">
          <Heading level="section">Nobody is waiting</Heading>
          <Text variant="small" color="textMuted">
            {pushes
              ? 'New requests show up here, and you get a push for each one.'
              : 'New requests show up here.'}
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Heading level="section" style={styles.flex}>
              Waiting for you
            </Heading>
            <Text variant="small" color="textMuted">
              {requests.length === 1 ? '1 person' : `${requests.length} people`}
            </Text>
          </View>
          {requests.map((person, i) => {
            const yes = full ? 'waitlist' : 'approve';
            const working = busy === person.userId;
            return (
              <View
                key={person.userId}
                style={[styles.person, i > 0 ? styles.divider : null]}
                testID={`request-${person.userId}`}
              >
                <View style={styles.who}>
                  <View style={styles.initials} importantForAccessibility="no-hide-descendants">
                    <Text variant="small" weight="semibold">
                      {person.initials}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <Text weight="semibold">{person.name}</Text>
                    <Text variant="label" color="textMuted">
                      {cameToText(person.cameTo)}
                    </Text>
                  </View>
                </View>
                <View style={large ? styles.stacked : styles.buttons}>
                  <Button
                    label={full ? 'Waitlist' : 'Approve'}
                    variant="secondary"
                    size="compact"
                    disabled={working}
                    accessibilityLabel={`${full ? 'Waitlist' : 'Approve'} ${person.name}`}
                    onPress={() => onAnswer(person, yes)}
                    style={large ? null : styles.flex}
                    testID={`${yes}-${person.userId}`}
                  />
                  <Button
                    label="Decline"
                    variant="secondary"
                    size="compact"
                    disabled={working}
                    accessibilityLabel={`Decline ${person.name}`}
                    onPress={() => onAnswer(person, 'decline')}
                    style={large ? null : styles.flex}
                    testID={`decline-${person.userId}`}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
      {none ? null : (
        // After the card, in the scroll, so the whole list stays reachable at the largest text.
        <Text variant="small" color="textMuted" testID="approve-note">
          {`${pushes ? 'They get a push either way. ' : ''}You see names and past events only, never phone numbers.`}
        </Text>
      )}
      {error ? (
        <Text variant="small" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </OrganiserScreen>
  );
}

const INITIALS = 40;

export const styles = StyleSheet.create({
  head: {
    gap: space[1],
  },
  card: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  edged: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingBottom: space[3],
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  person: {
    gap: space[3],
    paddingVertical: space[1],
  },
  divider: {
    paddingTop: space[4],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  // Grows with large text and stays round.
  initials: {
    minWidth: INITIALS,
    minHeight: INITIALS,
    padding: space[1],
    aspectRatio: 1,
    borderRadius: circle(INITIALS * 2),
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Side by side, large text would break the words.
  stacked: {
    gap: space[2],
  },
  buttons: {
    flexDirection: 'row',
    gap: space[3],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
});
