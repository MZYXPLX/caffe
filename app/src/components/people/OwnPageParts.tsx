// What only you see on your own page (7.22, 7.27): your friends, what is left to add, and the reward
// that is nearest. Other people's pages have none of it.
import { useRouter, type Href } from 'expo-router';
import {
  ChevronRight,
  Lock,
  MessageSquare,
  User,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useFriends, useUnreadChats, useWallet, type OpenPage, type WalletCard } from '../../data';
import { unreadText } from '../../lib/chats';
import { FRIENDS_PATH, MY_FRIEND_CODE_PATH } from '../../lib/friends';
import { cardHref } from '../../lib/wallet';
import { borderWidth, circle, colors, radii, space, tapTarget } from '../../theme';
import { PersonCircle } from '../friends/parts';
import { CafeIcon, Heading, Icon, PressableScale, Text } from '../ui';
import { Cup } from '../ui/Cup';
import { punchCounts, spokenCount } from '../ui/MiniPunchRow';
import { RowsCard, useWideText } from './parts';

/** A small lock and two words: nobody else sees this part. */
export const OnlyYou = () => (
  <View style={styles.onlyYou}>
    <Icon icon={Lock} size="small" color="textMuted" />
    <Text variant="label" color="textMuted">
      Only you
    </Text>
  </View>
);

const FACE = 36;
/** This many friends' faces stand before the word. */
const FACES = 3;

/** Your friends and your messages. Before the first friend it adds one. */
export function FriendsRow() {
  // Beside large words it would leave no room for them: it goes under.
  const under = useWideText();
  const router = useRouter();
  const loaded = useFriends();
  const unread = useUnreadChats();
  const friends = loaded.status === 'ready' ? (loaded.data ?? []) : null;
  if (friends?.length === 0 && unread === 0) {
    const note = 'Show or scan a code';
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Add a friend. ${note}. Only you see this`}
        onPress={() => router.push(MY_FRIEND_CODE_PATH as Href)}
        style={styles.friends}
        testID="to-add-friend"
      >
        <View style={[styles.face, styles.addFace]}>
          <Icon icon={UserPlus} size="alert" />
        </View>
        <View style={styles.flex}>
          <Text weight="semibold">Add a friend</Text>
          <Text variant="small">{note}</Text>
          {under ? <OnlyYou /> : null}
        </View>
        {under ? null : <OnlyYou />}
        <Icon icon={ChevronRight} size="inline" color="textMuted" />
      </PressableScale>
    );
  }
  const news =
    unread > 0 ? `${unreadText(unread)} new ${unread === 1 ? 'message' : 'messages'}` : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={['Friends', news, 'Only you see this'].filter(Boolean).join('. ')}
      onPress={() => router.push(FRIENDS_PATH as Href)}
      style={styles.friends}
      testID="profile-friends"
    >
      {friends?.length ? (
        <View style={styles.faces}>
          {friends.slice(0, FACES).map((friend, i) => (
            <View key={friend.id} style={[styles.face, i > 0 ? styles.overlap : null]}>
              <PersonCircle person={friend} size={FACE} piled />
            </View>
          ))}
        </View>
      ) : (
        // Not known yet, or not to be had: the row works all the same.
        <View style={[styles.face, styles.addFace]}>
          <Icon icon={Users} size="alert" />
        </View>
      )}
      <View style={styles.flex}>
        <Text weight="semibold">Friends</Text>
        {news ? (
          <Text variant="small" testID="friends-news">
            {news}
          </Text>
        ) : null}
        {under ? <OnlyYou /> : null}
      </View>
      {under ? null : <OnlyYou />}
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

/** The rows of 7.27: each goes once it is done. */
export function ToAdd({
  page,
  onPicture,
  onPrompt,
  onCommunity,
}: {
  page: OpenPage;
  onPicture: () => void;
  onPrompt: () => void;
  onCommunity: () => void;
}) {
  const rows: { icon: LucideIcon; label: string; note: string; go: () => void; id: string }[] = [
    {
      icon: User,
      label: 'Add your profile picture',
      note: 'A short video checks that it is you',
      go: onPicture,
      id: 'to-add-picture',
      done: page.picture !== null,
    },
    {
      icon: MessageSquare,
      label: 'Answer a prompt',
      note: 'A line in your own words',
      go: onPrompt,
      id: 'to-add-prompt',
      done: page.prompts.length > 0,
    },
    {
      icon: Users,
      label: 'Show a community',
      note: 'Turn your name on in a community you joined',
      go: onCommunity,
      id: 'to-add-community',
      done: page.communities.length > 0,
    },
  ].filter((row) => !row.done);
  if (rows.length === 0) return null;
  return (
    <RowsCard accessibilityLabel="Add to your page">
      {rows.map(({ icon, label, note, go, id }, i) => (
        <PressableScale
          key={id}
          accessibilityRole="button"
          accessibilityLabel={`${label}. ${note}`}
          onPress={go}
          style={[styles.row, i > 0 ? styles.divider : null]}
          testID={id}
        >
          <View style={styles.tile}>
            <Icon icon={icon} size="alert" />
          </View>
          <View style={styles.flex}>
            <Text weight="semibold">{label}</Text>
            <Text variant="label" color="textMuted">
              {note}
            </Text>
          </View>
          <Icon icon={ChevronRight} size="inline" color="textMuted" />
        </PressableScale>
      ))}
    </RowsCard>
  );
}

/**
 * The card with the fewest punches left. A reward that is ready is not it: that one shows on Home and in
 * the wallet. Null without a card.
 */
export function nearestReward(cards: readonly WalletCard[]): WalletCard | null {
  const left = (card: WalletCard) => card.slots - card.punches;
  return cards
    .filter((card) => left(card) > 0 && card.brand.cafes.length > 0)
    .reduce<WalletCard | null>(
      (best, card) => (best && left(best) <= left(card) ? best : card),
      null,
    );
}

const CUP = 22;

export function NearestReward({ card }: { card: WalletCard }) {
  const router = useRouter();
  const { have, total } = punchCounts(card.punches, card.slots);
  const { name, cafes } = card.brand;
  const [cafe] = cafes;
  if (!cafe) return null;
  return (
    <View style={styles.nearest}>
      <View style={styles.nearestHead}>
        <Heading level="section" style={styles.shrink}>
          Nearest reward
        </Heading>
        <OnlyYou />
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${spokenCount(card.punches, card.slots)}`}
        onPress={() => router.push(cardHref(cafe.id) as Href)}
        style={styles.card}
        testID="nearest-reward"
      >
        <CafeIcon cafe={cafe} tone="pink" width={56} />
        <View style={[styles.flex, styles.cardWords]}>
          <Text weight="semibold">{name}</Text>
          <View style={styles.cups}>
            {Array.from({ length: total }, (_, i) => (
              <Cup
                key={i}
                size={CUP}
                color={i < have ? colors.pink : i === have ? colors.text : colors.textMuted}
                full={i >= have}
              />
            ))}
          </View>
          <Text variant="small" weight="semibold" color="pink" tabular>
            {`${total - have} more for your reward`}
          </Text>
        </View>
      </PressableScale>
    </View>
  );
}

/** The nearest reward from the person's cards, or nothing. */
export function useNearestReward() {
  const wallet = useWallet();
  return wallet.status === 'ready' && wallet.data ? nearestReward(wallet.data.cards) : null;
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  onlyYou: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  friends: {
    minHeight: 56,
    marginVertical: -space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  faces: { flexDirection: 'row' },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: circle(FACE),
    boxShadow: `0px 0px 0px 2px ${colors.bg}`,
  },
  overlap: { marginLeft: -10 },
  addFace: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  row: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  tile: {
    width: 36,
    height: 36,
    borderRadius: radii.iconTile,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  nearest: { gap: 14 },
  nearestHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  card: { minHeight: tapTarget.regular, flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardWords: { gap: 6 },
  cups: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1], maxWidth: 6 * CUP + 5 * space[1] },
});
