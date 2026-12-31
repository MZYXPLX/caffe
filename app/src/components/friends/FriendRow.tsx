// One friend in the list (7.42): their page, a message, and more. A friend who lets friends see where
// they are has that café in place of their picture, with their letter on it, and its name under theirs.
import { useRouter, type Href } from 'expo-router';
import { EllipsisVertical } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useExplore, type Friend } from '../../data';
import { openCafeOnMap } from '../../lib/openCafeOnMap';
import { borderWidth, circle, colors, space } from '../../theme';
import { MessageButton } from '../chats/MessageButton';
import { breakAtHyphen } from '../people/fitWords';
import { styles as people, TopIcon } from '../people/parts';
import { CafeIcon, PressableScale, Text } from '../ui';
import { PersonCircle, ROW_CIRCLE } from './parts';
import type { FriendAtCafe } from './useFriendsAtCafes';

export function FriendRow({
  friend,
  at,
  divider,
  onError,
  onMore,
}: {
  friend: Friend;
  /** Null says nothing about them, and nothing about why. */
  at: FriendAtCafe | null;
  divider: boolean;
  onError: (text: string | null) => void;
  onMore: () => void;
}) {
  const router = useRouter();
  const openPage = () => router.push(`/person/${encodeURIComponent(friend.id)}` as Href);
  const where = at ? `At ${at.cafeName}` : null;
  return (
    <View style={[styles.row, divider ? styles.divider : null]}>
      {at ? <AtCafe friend={friend} at={at} /> : null}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={[friend.name, where, 'Open their page'].filter(Boolean).join('. ')}
        onPress={openPage}
        style={styles.person}
        testID={`friend-${friend.id}`}
      >
        {at ? null : (
          <View style={styles.side}>
            <PersonCircle person={friend} size={ROW_CIRCLE} />
          </View>
        )}
        <View style={people.flex}>
          <Text weight="semibold">{breakAtHyphen(friend.name)}</Text>
          {where ? (
            <Text variant="small" testID={`friend-at-${friend.id}`}>
              {where}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      <MessageButton friend={friend} onError={onError} />
      <View style={styles.more}>
        <TopIcon
          icon={EllipsisVertical}
          label={`More about ${friend.name}: remove`}
          onPress={onMore}
          testID={`friend-more-${friend.id}`}
        />
      </View>
    </View>
  );
}

/** The café they are at. A café the map does not have is drawn as the person alone. */
function AtCafe({ friend, at }: { friend: Friend; at: FriendAtCafe }) {
  const router = useRouter();
  const loaded = useExplore();
  const cafe =
    loaded.status === 'ready' ? loaded.data?.cafes.find((one) => one.id === at.cafeId) : undefined;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Open ${at.cafeName}`}
      onPress={() => openCafeOnMap(router, at.cafeId)}
      style={[styles.side, styles.cafe]}
      testID={`friend-cafe-${friend.id}`}
    >
      {cafe ? (
        <>
          <CafeIcon cafe={cafe} width={60} tone={cafe.punches === null ? 'white' : 'pink'} />
          <Pin letter={friend.initials.slice(0, 1)} />
        </>
      ) : (
        <PersonCircle person={friend} size={ROW_CIRCLE} />
      )}
    </PressableScale>
  );
}

const PIN = 26;
/** The bubble that stands for a friend beside a café: white, with their letter and a small tip. */
function Pin({ letter }: { letter: string }) {
  return (
    <View style={styles.pin}>
      <View style={[styles.tip, styles.gap]} />
      <View style={[styles.ball, styles.gap]}>
        <Text variant="tab" weight="semibold" color="bg" maxFontSizeMultiplier={1.4}>
          {letter}
        </Text>
      </View>
      <View style={styles.tip} />
    </View>
  );
}

const SIDE = 64;
export const styles = StyleSheet.create({
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center' },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  person: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    paddingVertical: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  side: { width: SIDE, alignItems: 'center', justifyContent: 'center' },
  cafe: { height: SIDE, marginRight: 14, alignItems: 'flex-start', justifyContent: 'flex-start' },
  // The two buttons stand close, and the last one reaches into the edge of the screen.
  more: { marginLeft: -space[2], marginRight: -space[3] },
  pin: { position: 'absolute', left: 40, top: 18, width: PIN, height: 32 },
  gap: { boxShadow: `0px 0px 0px 2px ${colors.bg}` },
  ball: {
    position: 'absolute',
    width: PIN,
    height: PIN,
    borderRadius: circle(PIN),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
  tip: {
    position: 'absolute',
    left: 9,
    top: 21,
    width: 8,
    height: 8,
    borderBottomRightRadius: 3,
    transform: [{ rotate: '45deg' }],
    backgroundColor: colors.text,
  },
});
