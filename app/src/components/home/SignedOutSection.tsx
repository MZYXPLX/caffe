// Home with nobody signed in: what an account keeps, and the way in. Without it the only way in
// was the profile button at the top left. Signing in from here asks with the plain screen (6.9).
import { StyleSheet, View } from 'react-native';

import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { colors, radii, space } from '../../theme';
import { Body, Button, Heading } from '../ui';

export function SignedOutSection({
  onSignIn,
  onExplore,
}: {
  onSignIn: () => void;
  onExplore: () => void;
}) {
  return (
    <View style={styles.card} testID="home-signed-out">
      <View style={styles.words}>
        <Heading level="section">Your punch cards live here</Heading>
        <Body color="textMuted">
          {LEADERBOARD_SHOWN
            ? 'Sign in to see your cards, rewards, events and your place on the leaderboard.'
            : 'Sign in to see your cards, your rewards and the events you are going to.'}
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
