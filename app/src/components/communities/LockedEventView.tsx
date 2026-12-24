// An event for a person who may know of it and not where it is: they are not verified, or not signed
// in. The title, the community, the day and the area, as the server gives them, and the way on:
// "Verify to see where". Someone the team is still checking reads that instead. A person who holds a
// place keeps it, and reads what it needs. Not on the design sheet: 12.6 without its café.
import { Calendar, Check, Clock, MapPin } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LockedEvent, MyVerification } from '../../data';
import { colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { ScreenScroll } from '../ScreenScroll';
import { Button, CommunityMark, Heading, Icon, PressableScale, Text } from '../ui';
import { whenLine } from './format';
import { InfoRow, ScreenTop } from './parts';

export type LockedEventActions = {
  onClose: () => void;
  onShare: () => void;
  onCommunity: () => void;
  onSignIn: () => void;
  onVerify: () => void;
  /** Gives up the place, the spot on the waitlist or the request. */
  onCancel: () => void;
};

const PLACE = {
  going: { said: 'You have a place', give: 'Give up my place' },
  held: { said: 'Your place is held', give: 'Give up my place' },
  waitlist: { said: 'You are on the waitlist', give: 'Leave waitlist' },
  pending: { said: 'Request sent', give: 'Take back my request' },
} as const;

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
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { card, signedIn } = event;
  const open = card.phase === 'upcoming';
  const { status } = card.mine;
  const place =
    status === 'going' || status === 'held' || status === 'waitlist' || status === 'pending'
      ? PLACE[status]
      : null;

  return (
    <ScreenScroll
      testID="event-page"
      contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
    >
      <ScreenTop close onBack={act.onClose} onShare={act.onShare} />
      <View style={[styles.body, { paddingHorizontal: screenGutter(width) }]} testID="event-locked">
        <View style={styles.head}>
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={`${card.community.name}, ${card.community.kind}`}
            onPress={act.onCommunity}
            style={styles.community}
            testID="event-community"
          >
            <CommunityMark id={card.community.id} name={card.community.name} size="map" />
            <Text variant="small" style={styles.flex} numberOfLines={2}>
              <Text variant="small" weight="semibold">
                {card.community.name}
              </Text>
              <Text variant="small" color="textMuted">{` · ${card.community.kind}`}</Text>
            </Text>
          </PressableScale>
          <Heading level="headline" accessibilityRole="header">
            {card.title}
          </Heading>
        </View>

        <View style={styles.card}>
          <InfoRow icon={Calendar} text={whenLine(card, true)} />
          <InfoRow icon={MapPin} text={card.cafe.area} divider />
        </View>

        {place && open ? (
          <View style={styles.box} accessible accessibilityRole="text" testID="locked-place">
            <Icon icon={status === 'going' ? Check : Clock} size="inline" />
            <View style={styles.words}>
              <Text weight="semibold">{place.said}</Text>
              <Text variant="small" color="textMuted">
                {status === 'going'
                  ? 'It stays yours. Verify to see where it is, and to be counted when you are there.'
                  : 'You keep it. Verify to see where it is, and to be counted when you are there.'}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.action}>
          {!open ? (
            <Text weight="semibold" testID="locked-closed">
              {card.phase === 'cancelled' ? 'Event cancelled' : 'This event is over'}
            </Text>
          ) : !signedIn ? (
            <>
              <Text variant="small" color="textMuted">
                Only people our team has checked see the time and the café. Sign in first.
              </Text>
              <Button label="Sign in" onPress={act.onSignIn} testID="locked-sign-in" />
            </>
          ) : state === 'waiting' ? (
            <View style={styles.box} accessible accessibilityRole="text" testID="locked-waiting">
              <Icon icon={Clock} size="inline" color="caution" />
              <View style={styles.words}>
                <Text weight="semibold">Our team is checking your video</Text>
                <Text variant="small" color="textMuted">
                  The time and the café show here once you are verified.
                </Text>
              </View>
            </View>
          ) : (
            <>
              <Text variant="small" color="textMuted">
                Only people our team has checked see the time and the café.
              </Text>
              <Button
                label="Verify to see where"
                disabled={busy}
                onPress={act.onVerify}
                testID="locked-verify"
              />
            </>
          )}
          {error ? <ErrorLine text={error} testID="event-error" /> : null}
          {place && open ? (
            <Button
              variant="secondary"
              size="compact"
              label={place.give}
              disabled={busy}
              onPress={act.onCancel}
              testID="locked-cancel"
            />
          ) : null}
        </View>
      </View>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: space[8],
  },
  body: {
    gap: space[6],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  head: {
    gap: space[3],
  },
  community: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  card: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  box: {
    padding: space[4],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: space[1],
  },
  action: {
    gap: space[3],
  },
});
