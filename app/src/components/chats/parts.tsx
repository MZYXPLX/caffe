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
import { useChatPhoto } from '../../data';
import { borderWidth, circle, colors, radii, space } from '../../theme';
import { PersonCircle } from '../friends/parts';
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
export function ChatCircle({ person }: { person: FriendTag | null }) {
  const { uri } = useChatPhoto('person', person?.photo ?? null);
  return <PersonCircle person={{ initials: person?.initials ?? '', photo: uri ?? null }} />;
}

export function GroupCircle() {
  return (
    <View
      style={styles.group}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon icon={Users} size="inline" />
    </View>
  );
}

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
  testID,
}: {
  icon: LucideIcon;
  label: string;
  note?: string;
  onPress: () => void;
  disabled?: boolean;
  divider?: boolean;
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
      <Icon icon={icon} size="inline" />
      <View style={styles.flex}>
        <Text weight="semibold">{label}</Text>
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
  group: {
    width: 40,
    height: 40,
    borderRadius: circle(40),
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
