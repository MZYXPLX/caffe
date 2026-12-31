// Home with nobody signed in: a café on its street, as the map shows without an account, what an account
// keeps, and the way in. Signing in from here asks with the plain screen (6.9).
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { MapCafe } from '../../data';
import { hoursStatus } from '../../lib/cafe';
import { screenGutter, space } from '../../theme';
import { Body, Button, Heading } from '../ui';
import { ScenePicture, sceneAt } from './HomeScene';

export function SignedOutSection({
  cafe,
  clock,
  onSignIn,
  onExplore,
}: {
  /** The café in the picture; null while the map has not come. */
  cafe: MapCafe | null;
  /** Minutes after midnight. */
  clock: number;
  onSignIn: () => void;
  onExplore: () => void;
}) {
  const { width } = useWindowDimensions();
  return (
    <View testID="home-signed-out">
      <View
        style={[
          styles.scene,
          { height: sceneAt(width, 'here').height, marginHorizontal: -screenGutter(width) },
        ]}
      >
        <ScenePicture
          cafe={cafe}
          tone="white"
          closed={cafe !== null && hoursStatus(cafe, clock) === 'closed'}
          size="here"
          runsOn
        />
      </View>
      <View style={styles.words}>
        <Heading level="section" style={styles.centre}>
          Your friends, events and punch cards show here
        </Heading>
        <Body color="textMuted" style={styles.centre}>
          Sign in to see them.
        </Body>
      </View>
      <View style={styles.actions}>
        <Button label="Sign in" onPress={onSignIn} testID="home-sign-in" />
        <Button
          variant="secondary"
          label="Explore cafés nearby"
          onPress={onExplore}
          testID="home-explore"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Up to the date.
  scene: {
    marginTop: -space[3],
  },
  words: {
    gap: space[1],
  },
  centre: {
    textAlign: 'center',
  },
  actions: {
    marginTop: space[5],
    gap: space[3],
  },
});
