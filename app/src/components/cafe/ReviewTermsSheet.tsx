// The step before a person's first review, and again when the terms change (D110). There is no board
// for it: it is the sheet that asks one thing (12.10, 12.14) with the line of links from sign-in.
// Change the rules here together with the version on the server (supabase/README.md, Reviews).
import { StyleSheet, View } from 'react-native';

import { space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { LegalLine } from '../LegalLine';
import { Body, Button } from '../ui';

const RULES = [
  'Write about your own visit.',
  'No insults or threats, and no personal details about anyone.',
  'Never take money or a gift for a review.',
  'The Commotion team can remove a review that breaks these rules.',
] as const;

export function ReviewTermsSheet({
  visible,
  onAccept,
  onClose,
}: {
  visible: boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  return (
    <AskSheet visible={visible} title="Before you post" onClose={onClose} testID="review-terms">
      <View style={styles.stack}>
        {RULES.map((rule) => (
          <Body key={rule}>{rule}</Body>
        ))}
      </View>
      <LegalLine doing="posting" />
      <View style={styles.stack}>
        <Button label="Accept and post" onPress={onAccept} testID="review-terms-accept" />
        <Button
          variant="secondary"
          label="Not now"
          onPress={onClose}
          testID="review-terms-not-now"
        />
      </View>
    </AskSheet>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: space[3],
  },
});
