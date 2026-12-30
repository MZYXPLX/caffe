// Share punches (10.8), and the same out of a full card (10.9): the order, the friends with a count each, and
// the person's own card after, which moves at once. The button is always in reach; that a reward goes away
// stands right over it, and on it. Rows, not boxes.
import { CircleAlert, Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import type { FriendTag, ShareAfter, ShareOptions, ShareWish } from '../../data';
import {
  cardNow,
  goesAwayText,
  orderLines,
  SHARE_OFFLINE,
  shareLabel,
  wishesOf,
} from '../../lib/friends';
import { haptics } from '../../lib/haptics';
import { STAYS_WITH_YOU } from '../../lib/xpWords';
import {
  borderWidth,
  colors,
  opacity,
  PRESSED_SCALE,
  radii,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { CardCount, rewardLine } from '../checkIn/CardCount';
import { ErrorLine } from '../ErrorLine';
import { AtFirstLine, PeopleScreen, useWideText } from '../people/parts';
import { Button, Heading, Icon, PunchCups, Text } from '../ui';
import { BackTo, Foot, PersonCircle, ROW_CIRCLE, ScreenTitle } from './parts';
import type { Picked } from './useShare';

/** A card's cups here, smaller than on the card's own page. */
export const SHARE_CUPS = 44;

export function ShareView({
  order,
  held,
  now,
  backTo,
  onBack,
  picked,
  onPick,
  onShare,
  online,
  busy,
  sending,
  error,
}: {
  order: ShareOptions;
  /** Their card as it is; null while it is not known, and then it is worked out from the order. */
  held: ShareAfter['card'] | null;
  now: Date;
  /** Beside the arrow: where Back leads. */
  backTo: string | undefined;
  onBack: () => void;
  picked: Picked;
  onPick: (id: string, punches: number) => void;
  /** With the rewards the person read go away. */
  onShare: (wishes: ShareWish[], loses: ShareAfter['loses']) => void;
  online: boolean;
  /** Being sent, or being read again after a refusal. */
  busy: boolean;
  sending: boolean;
  error: string | null;
}) {
  const wide = useWideText();
  // Somebody who works at the café is not in the list, and nothing says why.
  const friends = order.friends.filter((friend) => friend.canReceive);
  const wishes = wishesOf(picked, order);
  const chosen = wishes.reduce((sum, wish) => sum + wish.punches, 0);
  const left = order.canShare - chosen;
  const after = chosen > 0 ? order.after[chosen - 1] : undefined;
  const card = after?.card ?? held ?? cardNow(order.after);
  const loses = after?.loses ?? [];
  const goes = loses.length > 0 ? <GoesAway text={goesAwayText(loses, order.cafe.name)} /> : null;
  const wrong = online ? error : SHARE_OFFLINE;

  return (
    <PeopleScreen
      testID="share-punches"
      streets={false}
      gap={space[6]}
      top={<BackTo page={backTo} onBack={onBack} />}
      bottom={
        <ShareFoot
          label={sending ? 'Sharing' : shareLabel(chosen, loses.length, order.canShare)}
          disabled={!after || busy || !online}
          onPress={() => onShare(wishes, loses)}
        >
          {wide ? null : goes}
          {wrong ? <ErrorLine text={wrong} testID="share-error" /> : null}
        </ShareFoot>
      }
    >
      <View testID="share-order">
        <ScreenTitle title="Share punches" line={orderLines(order, now)} />
      </View>

      <View>
        <View style={styles.head}>
          <Heading level="section">Who gets them</Heading>
          <Text variant="small" color="textMuted" tabular testID="share-left">
            {left === 0 ? 'None left' : `${left} left`}
          </Text>
        </View>
        {friends.map((friend, i) => (
          <FriendRow
            key={friend.id}
            friend={friend}
            first={i === 0}
            punches={wishes.find((wish) => wish.personId === friend.id)?.punches ?? 0}
            canGive={left > 0 && !sending}
            canTake={!sending}
            wide={wide}
            onPick={(punches) => onPick(friend.id, punches)}
          />
        ))}
      </View>

      <View style={styles.group}>
        {card ? <CardAfter card={card} chosen={chosen > 0} /> : null}
        {wide ? goes : null}
        <Text variant="small" color="textMuted" testID="share-stays">
          {`Only the punches move. ${STAYS_WITH_YOU}`}
        </Text>
        {wide ? <Once /> : null}
      </View>
    </PeopleScreen>
  );
}

const Once = () => (
  <Text variant="small" color="textMuted" style={styles.centred}>
    {"Once shared, you can't take it back."}
  </Text>
);

/** The one button, always in reach. With large text it needs the room of the line under it. */
export function ShareFoot({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled: boolean;
  onPress?: () => void;
  /** Right over the button. */
  children?: ReactNode;
}) {
  const wide = useWideText();
  return (
    <Foot>
      <View style={styles.foot}>
        {children}
        <Button label={label} disabled={disabled} onPress={onPress} testID="share-confirm" />
        {wide ? null : <Once />}
      </View>
    </Foot>
  );
}

/** One friend: Give one, and then one less, how many, one more. */
function FriendRow({
  friend,
  first,
  punches,
  canGive,
  canTake,
  wide,
  onPick,
}: {
  friend: FriendTag;
  first: boolean;
  punches: number;
  canGive: boolean;
  canTake: boolean;
  /** With large text the count goes under the name. */
  wide: boolean;
  onPick: (punches: number) => void;
}) {
  const on = punches > 0;
  const change = (by: 1 | -1) => {
    haptics.light();
    onPick(punches + by);
  };
  return (
    <View
      style={[styles.friend, first ? null : styles.divider, wide && on ? styles.underName : null]}
      testID={`share-friend-${friend.id}`}
    >
      <View style={[styles.person, wide && on ? null : styles.flex]}>
        <PersonCircle person={friend} size={ROW_CIRCLE} />
        <Text weight="semibold" style={styles.flex}>
          {friend.name}
        </Text>
      </View>
      <View style={styles.giving}>
        {on ? (
          <>
            <CountButton
              icon={Minus}
              label={`One less for ${friend.name}`}
              filled
              disabled={!canTake}
              onPress={() => change(-1)}
              testID={`share-less-${friend.id}`}
            />
            <Text
              variant="stepper"
              weight="semibold"
              tabular
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`Punches for ${friend.name}`}
              accessibilityValue={{ text: String(punches) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={({ nativeEvent: { actionName } }) => {
                if (actionName === 'increment' && canGive) change(1);
                if (actionName === 'decrement' && canTake) change(-1);
              }}
              style={styles.count}
              testID={`share-count-${friend.id}`}
            >
              {String(punches)}
            </Text>
          </>
        ) : null}
        <CountButton
          icon={Plus}
          label={on ? `One more for ${friend.name}` : `Give one to ${friend.name}`}
          filled={on}
          disabled={!canGive}
          onPress={() => change(1)}
          testID={`share-give-${friend.id}`}
        />
      </View>
    </View>
  );
}

function CountButton({
  icon,
  label,
  filled,
  disabled,
  onPress,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  filled: boolean;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled ? styles.filled : null,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
      testID={testID}
    >
      <Icon icon={icon} />
    </Pressable>
  );
}

/** The person's own card, as it is and as it will be. */
function CardAfter({ card, chosen }: { card: ShareAfter['card']; chosen: boolean }) {
  const { punches, slots } = card;
  const title = chosen ? 'Your card after' : 'Your card now';
  return (
    <>
      <Heading level="section">{title}</Heading>
      <View
        style={styles.group}
        accessible
        accessibilityLabel={`${title}: ${punches} of ${slots}, ${rewardLine(punches, slots)}`}
        accessibilityLiveRegion="polite"
        testID="share-card"
      >
        <PunchCups have={punches} total={slots} tile={SHARE_CUPS} />
        <CardCount punches={punches} slots={slots} testID="share-card-count" />
      </View>
    </>
  );
}

/** A full card opens again, and its reward is gone (10.9). Said and felt as soon as it is so. */
function GoesAway({ text }: { text: string }) {
  useEffect(() => {
    haptics.warning();
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <View
      style={styles.goes}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={text}
      testID="share-loses"
    >
      <AtFirstLine line={typeScale.body.lineHeight}>
        <Icon icon={CircleAlert} size="inline" color="caution" />
      </AtFirstLine>
      <Text weight="semibold" color="caution" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  centred: { textAlign: 'center' },
  group: { gap: space[3] },
  foot: { gap: 10 },
  head: {
    marginBottom: space[1],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  friend: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14 },
  underName: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: space[2],
    paddingVertical: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  person: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  giving: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[1] },
  count: { minWidth: 40, textAlign: 'center' },
  button: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  filled: { backgroundColor: colors.surfaceInner },
  pressed: { transform: [{ scale: PRESSED_SCALE }] },
  disabled: { opacity: opacity.disabled },
  goes: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
});
