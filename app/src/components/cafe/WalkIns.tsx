// "Walk in" on a café's page: from 30 minutes before an event there starts until it ends, where the
// organisers left walk-ins on and there is room. One tap takes the place and the organisers hear who is
// coming. Not on the design sheet. The page's one main button stays the café's own.
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { communitiesData, type MapEvent } from '../../data';
import { timeOfDay } from '../../lib/map/cafes';
import { needsVerification, useVerifyGate } from '../../lib/verify/gate';
import { colors, radii, space } from '../../theme';
import { refusedText } from '../communities/format';
import { ErrorLine } from '../ErrorLine';
import { Button, CommunityMark, Icon, Text } from '../ui';

/** At an event with a price: they pay before the place is theirs (D127). */
const isHeld = (event: MapEvent) => event.mine?.status === 'held' && event.mine.walkIn === true;
const isIn = (event: MapEvent) => event.mine?.status === 'going' && event.mine.walkIn === true;

/** The events a person can walk in to now, and those they did. */
export const walkInsOf = (events: readonly MapEvent[]): MapEvent[] =>
  events.filter(
    (e) =>
      isIn(e) ||
      isHeld(e) ||
      (e.walkInOpen === true &&
        (e.placesLeft ?? 0) > 0 &&
        e.mine?.status !== 'going' &&
        e.mine?.status !== 'held' &&
        e.mine?.status !== 'declined'),
  );

export function WalkIns({
  events,
  onEvent,
}: {
  events: readonly MapEvent[];
  onEvent: (eventId: string) => void;
}) {
  return walkInsOf(events).map((event) => (
    <WalkInCard key={event.id} event={event} onEvent={() => onEvent(event.id)} />
  ));
}

function WalkInCard({ event, onEvent }: { event: MapEvent; onEvent: () => void }) {
  const verify = useVerifyGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = event.placesLeft ?? 0;
  const inside = isIn(event);
  const held = isHeld(event);

  async function walkIn() {
    setBusy(true);
    setError(null);
    try {
      // A price and its refund rule are read before a place is taken: the event page has both.
      const page = await communitiesData().event(event.id);
      if (page && !page.locked && page.price) return onEvent();
      const done = await communitiesData().walkIn(event.id);
      if (done.ok) return;
      if (needsVerification(done)) verify.open(() => void walkIn());
      else setError(refusedText(done.reason));
    } catch {
      setError(refusedText('not_saved'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card} testID={`walk-in-${event.id}`}>
      <View style={styles.head}>
        <CommunityMark id={event.community.id} name={event.community.name} size="list" />
        <View style={styles.words}>
          <Text weight="semibold">{event.title ?? event.community.name}</Text>
          <Text variant="small" color="textMuted" tabular>
            {`${event.community.name} · until ${timeOfDay(event.ends)}${event.audience === 'women' ? ' · women only' : ''}`}
          </Text>
        </View>
      </View>
      {inside ? (
        <View style={styles.inside} accessible accessibilityRole="text">
          <Icon icon={Check} size="inline" />
          <Text variant="small" style={styles.words}>
            You have a place. Show your check-in code to the barista to be counted.
          </Text>
        </View>
      ) : held ? (
        <Text variant="small" color="caution">
          Your place is held while you pay the organisers.
        </Text>
      ) : (
        <Text variant="small" color="textMuted">
          {`${left} ${left === 1 ? 'place' : 'places'} left. The organisers hear that you are coming.`}
        </Text>
      )}
      <Button
        variant="secondary"
        size="compact"
        label={inside || held ? 'See the event' : 'Walk in'}
        disabled={busy || verify.checking}
        onPress={inside || held ? onEvent : () => void verify.run(() => void walkIn())}
        testID={`walk-in-button-${event.id}`}
      />
      {error || verify.error ? <ErrorLine text={(error ?? verify.error)!} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
  inside: {
    flexDirection: 'row',
    gap: space[3],
  },
});
