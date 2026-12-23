// A printed one-time card on the customer's phone (docs/contracts/one-time-cards.md): the wait for
// the server, and why a card gave no punches. A card that worked shows the usual success (9.3). Not
// on the design sheet: made of the sheet's own parts.
import { Check, CircleAlert, TicketCheck, WifiOff } from 'lucide-react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import type { CardProblem } from '../../lib/printedCard';
import { colors, space } from '../../theme';
import { IconTile } from '../counter/CounterPage';
import { FormScreen } from '../FormScreen';
import { Body, Button, Heading } from '../ui';

export function PrintedCardWaiting() {
  return (
    <View style={styles.waiting} testID="card-checking" accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.text} />
      <Body color="textMuted">Checking your card</Body>
    </View>
  );
}

export function PrintedCardProblem({
  problem,
  offline = false,
  onRetry,
  onScan,
  onClose,
}: {
  problem: CardProblem;
  /** No answer came, which is not the card's fault. */
  offline?: boolean;
  onRetry: () => void;
  onScan: () => void;
  onClose: () => void;
}) {
  const { title, body, next } = problem;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${title}. ${body}`);
  }, [title, body]);
  return (
    <FormScreen
      testID="card-problem"
      footer={
        <>
          {next === 'retry' ? (
            <Button testID="card-retry" label="Try again" onPress={onRetry} />
          ) : next === 'scan' ? (
            <Button testID="card-scan-again" label="Scan again" onPress={onScan} />
          ) : null}
          <Button
            testID="card-close"
            variant={next ? 'secondary' : 'primary'}
            label={next ? 'Not now' : 'Close'}
            onPress={onClose}
          />
        </>
      }
    >
      <View style={styles.words}>
        <IconTile icon={offline ? WifiOff : CircleAlert} tone={offline ? 'danger' : 'caution'} />
        <Heading>{title}</Heading>
        <Body color="textMuted">{body}</Body>
      </View>
    </FormScreen>
  );
}

/** The punches are on the card, and the rest of the visit could not be read: said in words. */
export function PrintedCardAdded({
  cafeName,
  onSeeCard,
  onClose,
}: {
  cafeName: string;
  onSeeCard: () => void;
  onClose: () => void;
}) {
  return (
    <FormScreen
      testID="card-added"
      footer={
        <>
          <Button testID="card-see" icon={TicketCheck} label="See my card" onPress={onSeeCard} />
          <Button testID="card-close" variant="secondary" label="Done" onPress={onClose} />
        </>
      }
    >
      <View style={styles.words}>
        <IconTile icon={Check} />
        <Heading>Your punches are added</Heading>
        <Body color="textMuted">{`They are on your ${cafeName} card, in your wallet.`}</Body>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  waiting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    backgroundColor: colors.bg,
  },
  words: {
    gap: space[4],
    paddingTop: space[8],
  },
});
