// Small pieces the chat screens share.
import {
  Frown,
  HandHeart,
  Heart,
  Laugh,
  Sparkles,
  ThumbsUp,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ChatReaction, FriendTag } from '../../data';
import { usePersonPicture } from '../../data';
import { borderWidth, circle, colors, radii, space } from '../../theme';
import { PersonCircle, ROW_CIRCLE } from '../friends/parts';
import { Icon, PressableScale, Text } from '../ui';

/** Icons, not emoji: the app has none (CLAUDE.md, Never). */
export const REACTION_ICONS: Record<ChatReaction, LucideIcon> = {
  heart: Heart,
  like: ThumbsUp,
  laugh: Laugh,
  wow: Sparkles,
  sad: Frown,
  thanks: HandHeart,
};

/** Somebody's photo or initials. A chat names the photo by its path, not by a link. */
export function ChatCircle({ person, size }: { person: FriendTag | null; size?: number }) {
  const photo = usePersonPicture(person?.photo ?? null);
  return <PersonCircle person={{ initials: person?.initials ?? '', photo }} size={size} />;
}

const PAIR = 30;
/** The chat of a hangout: two of the others in it, or a sign for people while they are not known. */
export function GroupCircle({ people }: { people: readonly FaceOf[] }) {
  const [first, second] = people;
  return (
    <View
      style={styles.group}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {first && second ? (
        <>
          <PersonCircle person={first} size={PAIR} piled />
          <View style={styles.second}>
            <PersonCircle person={second} size={PAIR} piled />
          </View>
        </>
      ) : first ? (
        <PersonCircle person={first} size={ROW_CIRCLE} />
      ) : (
        <View style={styles.nobody}>
          <Icon icon={Users} size="inline" />
        </View>
      )}
    </View>
  );
}
type FaceOf = Pick<FriendTag, 'initials' | 'photo'>;

/** A count in a small box, white: pink, cyan and burgundy have other meanings. */
export function Unread({ text }: { text: string }) {
  return (
    <View style={styles.unread}>
      <Text variant="label" weight="semibold" color="bg" tabular>
        {text}
      </Text>
    </View>
  );
}

/** A row of a menu. */
export function Choice({
  icon,
  label,
  note,
  onPress,
  disabled = false,
  divider = false,
  danger = false,
  testID,
}: {
  /** Left out: the words alone, as in the menu of a hangout's chat (21.43). */
  icon?: LucideIcon;
  label: string;
  note?: string;
  onPress: () => void;
  disabled?: boolean;
  divider?: boolean;
  /** It gives something up. */
  danger?: boolean;
  testID: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={note ? `${label}. ${note}` : label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, divider ? styles.divider : null]}
      testID={testID}
    >
      {icon ? <Icon icon={icon} size="inline" /> : null}
      <View style={styles.flex}>
        <Text weight={icon ? 'semibold' : 'regular'} color={danger ? 'danger' : 'text'}>
          {label}
        </Text>
        {note ? (
          <Text variant="label" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  group: { width: 48, height: ROW_CIRCLE },
  second: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderRadius: circle(PAIR),
    boxShadow: `0px 0px 0px 2px ${colors.bg}`,
  },
  nobody: {
    width: ROW_CIRCLE,
    height: ROW_CIRCLE,
    marginLeft: 2,
    borderRadius: circle(ROW_CIRCLE),
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unread: {
    minWidth: 24,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.chip,
    backgroundColor: colors.text,
    alignItems: 'center',
  },
  choice: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
