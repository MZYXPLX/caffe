// Wallet with no cards yet (board 10.2): what a card is, six empty cups, three steps to the
// first punch and the way to the map. No sample card and no sample café. It goes for good once
// the first punch lands, because from then on Wallet has a card to show.
import { StyleSheet, View } from 'react-native';

import { borderWidth, colors, radii, space } from '../../theme';
import { Body, Button, Cup, Heading, Text } from '../ui';

const STEPS = [
  'Find a café on the map.',
  'Order, then show your code at the counter.',
  'Watch your card fill up here.',
];

export function WalletEmpty({
  onFindCafe,
}: {
  /** To the map. Left out in the first version, which has none: its step goes too. */
  onFindCafe?: () => void;
}) {
  const steps = onFindCafe ? STEPS : STEPS.slice(1);
  return (
    <View style={styles.page} testID="wallet-empty">
      <View style={styles.card}>
        <View
          style={styles.cups}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <Cup key={i} size={28} color={colors.textMuted} full={false} steam />
          ))}
        </View>
        <Heading level="section">Your first card starts with your first drink</Heading>
        <Body small color="textMuted">
          Check in at a partner café and the barista adds a punch for every drink. Fill the card and
          your reward is ready.
        </Body>
      </View>
      <View style={styles.steps} accessibilityRole="list">
        {steps.map((step, i) => (
          <View key={step} style={styles.step} accessibilityLabel={`Step ${i + 1}. ${step}`}>
            <View style={styles.number}>
              <Text variant="small" weight="semibold" tabular>
                {String(i + 1)}
              </Text>
            </View>
            <Body style={styles.stepText}>{step}</Body>
          </View>
        ))}
      </View>
      {onFindCafe ? (
        <View style={styles.footer}>
          <Button label="Find a café" onPress={onFindCafe} testID="wallet-find-cafe" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    gap: space[5],
  },
  card: {
    padding: space[5],
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderStyle: 'dashed',
    borderRadius: radii.card,
  },
  cups: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  steps: {
    gap: space[3],
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  number: {
    width: 32,
    height: 32,
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    flex: 1,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: space[6],
  },
});
