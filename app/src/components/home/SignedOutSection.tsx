// Home with nobody signed in: what an account keeps, and the way in. Without it the only way in
// was the profile button at the top left. Signing in from here asks with the plain screen (6.9).
import { StyleSheet, View } from 'react-native';

import { colors, radii, space } from '../../theme';
import { Body, Button, Heading } from '../ui';

export function SignedOutSection({
  onSignIn,
  onExplore,
}: {
  onSignIn: () => void;
  /** Left out in the first version, which has no map, events or leaderboard to name. */
  onExplore?: () => void;
}) {
  return (
    <View style={styles.card} testID="home-signed-out">
      <View style={styles.words}>
        <Heading level="section">Your punch cards live here</Heading>
        <Body color="textMuted">
          {onExplore
            ? 'Sign in with your mobile number to see your cards, rewards, events and your place on the leaderboard.'
            : 'Sign in with your mobile number to see your cards and rewards.'}
        </Body>
      </View>
      <View style={styles.actions}>
        <Button label="Sign in" onPress={onSignIn} testID="home-sign-in" />
        {onExplore ? (
          <Button
            variant="secondary"
            label="Explore cafés nearby"
            onPress={onExplore}
            testID="home-explore"
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space[4],
    gap: space[5],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  words: {
    gap: space[2],
  },
  actions: {
    gap: space[3],
  },
});
