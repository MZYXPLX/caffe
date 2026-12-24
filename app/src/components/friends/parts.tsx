// Pieces the friends screens share: somebody's photo or initials, and the two ways to add a friend.
import { useRouter, type Href } from 'expo-router';
import { QrCode, ScanLine } from 'lucide-react-native';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import type { FriendTag } from '../../data';
import { MY_FRIEND_CODE_PATH, SCAN_FRIEND_PATH } from '../../lib/friends';
import { circle, colors, space } from '../../theme';
import { Button, Text } from '../ui';

/** The photo, or the initials where there is none or it did not load. */
export function PersonCircle({
  person,
  size = 40,
}: {
  person: Pick<FriendTag, 'initials' | 'photo'>;
  size?: number;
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
        <Image
          source={{ uri: photo }}
          onError={() => setFailed(photo)}
          resizeMode="cover"
          // Android: a picture from a link is otherwise unpacked whole, 1080 wide.
          resizeMethod="resize"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Text variant={size > 56 ? 'body' : 'label'} weight="semibold">
          {person.initials}
        </Text>
      )}
    </View>
  );
}

/** Show your code, or scan theirs. */
export function WaysToAdd() {
  const router = useRouter();
  return (
    <View style={styles.ways}>
      <Button
        icon={QrCode}
        label="My code"
        onPress={() => router.push(MY_FRIEND_CODE_PATH as Href)}
        testID="friends-code"
      />
      <Button
        variant="secondary"
        icon={ScanLine}
        label="Scan a friend's code"
        onPress={() => router.push(SCAN_FRIEND_PATH as Href)}
        testID="friends-scan"
      />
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
  ways: { gap: space[2] },
});
