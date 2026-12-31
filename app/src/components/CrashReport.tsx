// Dev and staging only: the error that closed the app last time, on Home, in plain text, so the
// owner can send it to the team. The text can be selected and copied; Share opens the phone's
// share sheet, which also offers Copy.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { crashText, forgetCrash, lastCrash, type CrashRecord } from '../lib/crashLog';
import { openShare } from '../lib/overTheApp';
import { space } from '../theme';
import { Button, Card, Heading, InnerBox, Text } from './ui';

export function CrashReport() {
  const [record, setRecord] = useState<CrashRecord | null>(() => lastCrash());
  if (!record) return null;
  const text = crashText(record);
  return (
    <Card bordered="danger" testID="crash-report">
      <Heading level="section">
        {record.fatal ? 'The app closed with an error' : 'A screen hit an error'}
      </Heading>
      <Text variant="small" color="textMuted">
        Send this to the Commotion team. It is only shown on test builds.
      </Text>
      <InnerBox style={styles.box}>
        <Text variant="label" selectable>
          {text}
        </Text>
      </InnerBox>
      <View style={styles.buttons}>
        <View style={styles.button}>
          <Button
            label="Share"
            variant="secondary"
            size="compact"
            accessibilityHint="Opens the share sheet, where you can copy it or send it"
            onPress={() => {
              openShare({ message: text }).catch(() => {});
            }}
          />
        </View>
        <View style={styles.button}>
          <Button
            label="Dismiss"
            variant="secondary"
            size="compact"
            onPress={() => {
              forgetCrash();
              setRecord(null);
            }}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: space[3],
  },
  buttons: {
    flexDirection: 'row',
    gap: space[3],
  },
  button: {
    flex: 1,
  },
});
