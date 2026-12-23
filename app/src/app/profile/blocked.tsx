// People you blocked (D117): the way to undo a block. First names only.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ReadState } from '../../components/account/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { BlockedOutline } from '../../components/outlines/account';
import { PeopleScreen, PeopleTop, RowsCard } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { Button, Text } from '../../components/ui';
import { peopleData, readAgain, useBlockedPeople, type BlockedPerson } from '../../data';
import { failedText } from '../../lib/connection';
import { borderWidth, circle, colors, space } from '../../theme';

export default function BlockedScreen() {
  const router = useRouter();
  return (
    <PeopleScreen
      testID="blocked"
      top={
        <PeopleTop
          title="People you blocked"
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
        />
      }
    >
      <SignInGate
        title="Sign in to see who you blocked"
        next="/profile/blocked"
        outline={<BlockedOutline />}
      >
        <Blocked />
      </SignInGate>
    </PeopleScreen>
  );
}

function Blocked() {
  const loaded = useBlockedPeople();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (loaded.status !== 'ready') {
    return <ReadState status={loaded.status} outline={<BlockedOutline />} onRetry={readAgain} />;
  }
  const people = loaded.data ?? [];
  if (people.length === 0) {
    return (
      <Text color="textMuted" testID="blocked-none">
        You have not blocked anyone. To block someone, open the menu on their page.
      </Text>
    );
  }
  const unblock = async ({ id }: BlockedPerson) => {
    setBusy(id);
    setError(null);
    const done = await peopleData()
      .unblock(id)
      .catch(() => null);
    setBusy(null);
    if (!done?.ok) setError(failedText('Could not save. Try again.'));
  };
  return (
    <View style={styles.list}>
      <Text variant="small" color="textMuted">
        You see nothing of each other. They are not told.
      </Text>
      {error ? <ErrorLine text={error} testID="blocked-error" /> : null}
      <RowsCard>
        {people.map((person, i) => (
          <View key={person.id} style={[styles.row, i > 0 ? styles.divider : null]}>
            <View style={styles.photo} importantForAccessibility="no-hide-descendants">
              <Text variant="label" weight="semibold">
                {person.initials}
              </Text>
            </View>
            <Text weight="semibold" style={styles.name}>
              {person.name}
            </Text>
            <Button
              variant="secondary"
              size="compact"
              label="Unblock"
              accessibilityLabel={`Unblock ${person.name}`}
              disabled={busy !== null}
              onPress={() => void unblock(person)}
              testID={`unblock-${person.id}`}
            />
          </View>
        ))}
      </RowsCard>
    </View>
  );
}

export const styles = StyleSheet.create({
  list: { gap: space[3] },
  row: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[3],
  },
  photo: {
    width: 40,
    height: 40,
    borderRadius: circle(40),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: '35%' },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
