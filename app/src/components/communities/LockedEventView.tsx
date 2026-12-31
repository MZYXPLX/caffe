// An event for somebody who may know of it and not where or when it is: not verified, or not signed in
// (12.26). The title, the community, the day and the area, as the server gives them, over a street with no
// café on it, and the way on. It is the same page all day long: nothing here may move with the clock. A
// person who holds a place keeps it, and reads what it needs.
import { Check, Clock, Send, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { LockedEvent, MyVerification } from '../../data';
import { space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Button, Icon, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { EventFacts, EventFrame, EventHead } from './EventFrame';
import { whenLine } from './format';

export type LockedEventActions = {
  onClose: () => void;
  onShare: () => void;
  onCommunity: () => void;
  onSignIn: () => void;
  onVerify: () => void;
  /** Gives up the place, the spot on the waitlist or the request. */
  onCancel: () => void;
  onReport: () => void;
};

const PLACE: Record<
  'going' | 'held' | 'waitlist' | 'pending',
  { icon: LucideIcon; said: string; give: string }
> = {
  going: { icon: Check, said: 'You have a place', give: 'Cancel my place' },
  held: { icon: Clock, said: 'Your place is held', give: 'Cancel my place' },
  waitlist: { icon: Clock, said: "You're on the waitlist", give: 'Leave the waitlist' },
  pending: { icon: Send, said: 'Request sent', give: 'Take it back' },
};

export function LockedEventView({
  event,
  state,
  busy = false,
  error = null,
  ...act
}: {
  event: LockedEvent;
  /** How the person's own check stands; null while it is read. */
  state: MyVerification['state'] | null;
  busy?: boolean;
  error?: string | null;
} & LockedEventActions) {
  const large = useLargeText();
  const { card, signedIn } = event;
  const open = card.phase === 'upcoming';
  const { status } = card.mine;
  const place = open && status in PLACE ? PLACE[status as keyof typeof PLACE] : null;
  const waiting = state === 'waiting';

  const way = (
    <Text variant="small" style={large ? null : styles.centred}>
      {signedIn
        ? 'Once, with a picture and a short video.\nThen you see where and when, and can join.'
        : 'Only people our team has checked see where and when.'}
    </Text>
  );

  return (
    <EventFrame
      onClose={act.onClose}
      onShare={act.onShare}
      onReport={act.onReport}
      end={
        <>
          {place ? (
            <View style={large ? styles.placeStack : styles.placeRow} testID="locked-place">
              <View style={[styles.said, large ? null : styles.flex]}>
                <Icon
                  icon={place.icon}
                  size="small"
                  color={status === 'held' || status === 'waitlist' ? 'caution' : 'text'}
                />
                <Text weight="semibold" style={styles.shrink}>
                  {place.said}
                </Text>
              </View>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={place.give}
                accessibilityState={{ disabled: busy }}
                onPress={busy ? undefined : act.onCancel}
                style={styles.give}
                testID="locked-cancel"
              >
                <Text variant="small" weight="semibold" color="danger">
                  {place.give}
                </Text>
              </PressableScale>
            </View>
          ) : null}
          {/* With large text the words scroll, so the bar leaves room for the page. */}
          {large && open && !waiting ? way : null}
        </>
      }
      bar={
        <>
          {!open ? (
            <Text
              weight="semibold"
              color={card.phase === 'cancelled' ? 'danger' : 'text'}
              testID="locked-closed"
            >
              {card.phase === 'cancelled' ? 'This event is cancelled' : 'This event is over'}
            </Text>
          ) : signedIn && waiting ? (
            <View accessible accessibilityRole="text" testID="locked-waiting">
              <View style={styles.said}>
                <Icon icon={Clock} size="small" color="caution" />
                <Text weight="semibold" style={styles.shrink}>
                  Our team is checking your video
                </Text>
              </View>
              <Text variant="small">Then you see where and when, and can join.</Text>
            </View>
          ) : (
            <>
              {large ? null : way}
              {signedIn ? (
                <Button
                  label="Verify to see where"
                  disabled={busy}
                  onPress={act.onVerify}
                  testID="locked-verify"
                />
              ) : (
                <Button
                  label="Sign in to see where"
                  onPress={act.onSignIn}
                  testID="locked-sign-in"
                />
              )}
            </>
          )}
          {error ? <ErrorLine text={error} testID="event-error" /> : null}
        </>
      }
    >
      <View testID="event-locked" style={styles.page}>
        <EventHead event={card} onCommunity={act.onCommunity} />
        <EventFacts
          community={card.community}
          cafe={null}
          when={whenLine(card, true)}
          where={`A café in ${card.cafe.area}`}
        />
      </View>
    </EventFrame>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: space[5],
  },
  centred: {
    textAlign: 'center',
  },
  flex: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  placeStack: {
    alignItems: 'flex-start',
  },
  said: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  give: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
});
