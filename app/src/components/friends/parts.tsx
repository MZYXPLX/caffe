// Pieces the friends and chat screens share (7.42 to 7.47): somebody's photo or initials, the way back
// with the name of where it leads, a screen's headline, and what stays at the bottom.
import { useRouter, type Href } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { FriendTag, OpenPage } from '../../data';
import { MY_FRIEND_CODE_PATH } from '../../lib/friends';
import { borderWidth, circle, colors, screenGutter, space } from '../../theme';
import { styles as people, TopIcon } from '../people/parts';
import { Button, Heading, Picture, Text } from '../ui';

/** The person's own round: their approved picture, never a photo of their page, which may be a coffee. */
export const ownFace = (page: OpenPage | null): Pick<FriendTag, 'initials' | 'photo'> => ({
  initials: page?.initials ?? '',
  photo: page?.picture?.uri ?? null,
});

/** A person in a row of these screens. */
export const ROW_CIRCLE = 44;

/** The photo, or the first letter where there is none or it did not load: these rows say first names. */
export function PersonCircle({
  person,
  size = 40,
  piled = false,
}: {
  person: Pick<FriendTag, 'initials' | 'photo'>;
  size?: number;
  /** Another circle covers its edge: the letter keeps its size, so that it stays clear of that. */
  piled?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const { photo } = person;
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: circle(size) }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {photo && failed !== photo ? (
        <Picture uri={photo} face={size} onGone={() => setFailed(photo)} />
      ) : (
        <Text
          variant={size >= ROW_CIRCLE ? 'body' : 'label'}
          weight="semibold"
          allowFontScaling={!piled}
        >
          {person.initials.slice(0, 1)}
        </Text>
      )}
    </View>
  );
}

/** The arrow back, with the name of the page it leads to (lib/backName). */
export function BackTo({ page, onBack }: { page: string | undefined; onBack: () => void }) {
  return (
    <View style={people.top}>
      <TopIcon icon={ChevronLeft} label={page ? `Back to ${page}` : 'Back'} onPress={onBack} />
      <Text
        weight="semibold"
        style={people.flex}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {page}
      </Text>
    </View>
  );
}

/** A screen's name in large, and one line about it. */
export function ScreenTitle({ title, line }: { title: string; line: string }) {
  return (
    <View style={styles.title}>
      <Heading level="headline">{title}</Heading>
      <Text variant="small" color="textMuted">
        {line}
      </Text>
    </View>
  );
}

/** A dot and how many are new: a count is only words, never a colour of its own (7.42). */
export const NewDot = () => <View style={styles.dot} />;

/** The one way to add a friend: it starts with your own code, and scanning theirs is one tap on. */
export function AddAFriend() {
  const router = useRouter();
  return (
    <Button
      label="Add a friend"
      onPress={() => router.push(MY_FRIEND_CODE_PATH as Href)}
      testID="friends-add"
    />
  );
}

/** What stays at the bottom, under a line from edge to edge. In the `bottom` of a `PeopleScreen`. */
export function Foot({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const edge = screenGutter(useWindowDimensions().width);
  return (
    <View
      style={[
        styles.foot,
        {
          marginHorizontal: -edge,
          marginBottom: -(insets.bottom + space[4]),
          paddingHorizontal: edge,
          paddingBottom: insets.bottom + space[4],
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  title: { gap: 6 },
  dot: { width: 8, height: 8, borderRadius: circle(8), backgroundColor: colors.text },
  foot: {
    marginTop: -space[3],
    paddingTop: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
});
