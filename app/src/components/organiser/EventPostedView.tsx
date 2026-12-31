// Right after posting. At a café without a punch card it is on (13.16): the café on its street with the
// community's mark over it, and the way to share it. At one with a card it was sent (13.17): the same
// picture with a faint mark, and until when the café can answer.
import { StyleSheet } from 'react-native';

import type { MapCafe } from '../../data';
import { eventScene } from '../communities/EventStreet';
import { onStreet, SceneFrame } from '../hangouts/SceneFrame';
import { PeopleTop } from '../people/parts';
import { Button, Heading, Text } from '../ui';
import { untilText, whenText } from './copy';

export type PostedEvent = {
  /** The first of a run. */
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  cafe: Pick<MapCafe, 'id' | 'name' | 'look'>;
  /** Nobody was asked: people can see it now. */
  live: boolean;
  answerBy: string | null;
  repeat: 'none' | 'weekly' | 'monthly';
  /** How many were posted. */
  count: number;
};

/** "4 events, one each week"; null for a single one. */
export const runText = ({ repeat, count }: Pick<PostedEvent, 'repeat' | 'count'>): string | null =>
  count > 1 && repeat !== 'none'
    ? `${count} events, one each ${repeat === 'weekly' ? 'week' : 'month'}`
    : null;

export function EventPostedView({
  event,
  community,
  now,
  pushes = true,
  onClose,
  onShare,
  onPage,
  onEvents,
}: {
  event: PostedEvent;
  community: { id: string; name: string };
  now: number;
  /** Whether the café's answer comes as a push. */
  pushes?: boolean;
  onClose: () => void;
  onShare: () => void;
  onPage: () => void;
  onEvents: () => void;
}) {
  const { live, cafe } = event;
  const run = runText(event);
  return (
    <SceneFrame
      testID={live ? 'event-posted' : 'event-sent'}
      scene={eventScene({ cafe, community, dim: !live })}
      top={<PeopleTop close onBack={onClose} />}
      foot={
        live ? (
          <>
            <Button label="Share it" onPress={onShare} testID="posted-share" />
            <Button
              label="See the event page"
              variant="quiet"
              size="compact"
              onPress={onPage}
              testID="posted-page"
            />
          </>
        ) : (
          <Button
            label="See your events"
            variant="secondary"
            onPress={onEvents}
            style={onStreet}
            testID="posted-events"
          />
        )
      }
    >
      <Heading
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={styles.middle}
        testID="posted-title"
      >
        {live ? "It's on" : `Sent to ${cafe.name}`}
      </Heading>
      <Text weight="semibold" style={styles.middle}>
        {event.title}
      </Text>
      <Text variant="small" tabular style={styles.middle} testID="posted-when">
        {live
          ? `${whenText(event, now)}, at ${cafe.name}`
          : event.answerBy
            ? `${cafe.name} has until ${untilText(event.answerBy)} to answer.`
            : `${cafe.name} answers within 48 hours.`}
      </Text>
      {run ? (
        <Text variant="small" style={styles.middle}>
          {run}
        </Text>
      ) : null}
      {live || pushes ? null : (
        <Text variant="small" style={styles.middle}>
          The answer shows in Your events.
        </Text>
      )}
    </SceneFrame>
  );
}

const styles = StyleSheet.create({ middle: { textAlign: 'center' } });
