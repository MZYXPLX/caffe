// "You are friends now" (7.45). Both phones show it: the one that scanned, and the one whose code was
// scanned, where several can come at once.
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { useOwnPage, type FriendTag } from '../../data';
import { usePageUnder } from '../../lib/backName';
import { FRIENDS_PATH, namesText } from '../../lib/friends';
import { haptics } from '../../lib/haptics';
import { space } from '../../theme';
import { breakAtHyphen, useFittedTitle } from '../people/fitWords';
import { firstNameOf, MessageScreen, PeopleTop, useTightScreen } from '../people/parts';
import { Arrive, Button, Heading, Text } from '../ui';
import { ownFace } from './parts';
import { PHOTO_PRINT, PhotoPrint } from './Print';

export function FriendsNow({
  friends,
  onClose,
}: {
  /** The newest first; more than one where several scanned the same code. */
  friends: readonly FriendTag[];
  /** Back to the code or the camera it came from: there may be somebody else to add. */
  onClose: () => void;
}) {
  const router = useRouter();
  // Added to share an order's punches with (10.8): that goes on from here.
  const sharing = usePageUnder()?.pathname.startsWith('/share-punches') ?? false;
  const page = useOwnPage();
  const me = page.status === 'ready' && page.data?.state === 'open' ? page.data : null;
  const newest = friends[0]!;
  const one = friends.length === 1;
  const names = namesText(friends.map((f) => f.name));
  const title = one ? `${names} is your friend now` : `${names} are your friends now`;
  const { words, look } = useFittedTitle(one ? `${names} is\nyour friend now` : title, 'headline');
  // The button under it shows from the start.
  const tight = useTightScreen();
  const line = one
    ? `When ${names} checks in at a café and lets friends see it, ${names} shows on your map.`
    : 'When they check in at a café and let friends see it, they show on your map.';

  // Said and felt once for each friend.
  useEffect(() => {
    haptics.success();
    AccessibilityInfo.announceForAccessibility(`${title}. ${line}`);
  }, [title, line]);

  return (
    <MessageScreen
      testID="friend-added"
      top={<PeopleTop close onBack={onClose} />}
      bottom={
        <View style={styles.actions}>
          {sharing ? (
            <Button label="Share your punches" onPress={() => router.back()} testID="add-share" />
          ) : (
            <Button
              label="See your friends"
              onPress={() => router.dismissTo(FRIENDS_PATH as Href)}
              testID="add-friends"
            />
          )}
          {one ? (
            <Button
              variant="quiet"
              label={`Open ${breakAtHyphen(newest.name)}'s page`}
              accessibilityLabel={`Open ${newest.name}'s page`}
              onPress={() => router.push(`/person/${encodeURIComponent(newest.id)}` as Href)}
              testID="add-page"
            />
          ) : null}
        </View>
      }
    >
      <View
        style={[styles.pair, tight ? styles.pairTight : null]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Arrive style={styles.mine}>
          <PhotoPrint
            turn="-6deg"
            covered={COVERED}
            person={{
              name: me ? firstNameOf(me.name) : 'You',
              ...ownFace(me),
            }}
          />
        </Arrive>
        <Arrive order={1} style={styles.theirs} key={newest.id}>
          <PhotoPrint turn="5deg" person={newest} />
        </Arrive>
      </View>
      <View style={[styles.words, tight ? styles.wordsTight : null]}>
        <Heading
          level="headline"
          {...look}
          style={[styles.centred, look.style]}
          accessibilityLabel={title}
        >
          {words}
        </Heading>
        <Text variant="small" style={styles.centred}>
          {line}
        </Text>
      </View>
    </MessageScreen>
  );
}

/** The board's own places: 38 and 182 across, 190 and 208 down. */
const ACROSS = 144;
const DOWN = 18;
/** Of the first print, beside its name: what the second covers, and a little for how both lean. */
const COVERED = PHOTO_PRINT.width - ACROSS + space[2];
const styles = StyleSheet.create({
  actions: { gap: space[1] },
  pair: {
    width: PHOTO_PRINT.width + ACROSS,
    height: PHOTO_PRINT.height + DOWN,
    marginVertical: space[6],
    alignSelf: 'center',
  },
  pairTight: { marginTop: space[2], marginBottom: space[3] },
  mine: { position: 'absolute', left: 0, top: 0 },
  theirs: { position: 'absolute', left: ACROSS, top: DOWN },
  words: { gap: 6, paddingTop: space[6], paddingBottom: space[8] },
  wordsTight: { paddingTop: space[2], paddingBottom: space[4] },
  centred: { textAlign: 'center' },
});
