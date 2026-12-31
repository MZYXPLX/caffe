// Dev and staging only: how far the last video came, when it never ended, so that the owner can send it
// to the team. The text is not selectable: Android would scroll to it, past the heading.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { space } from '../../theme';
import { Body, Button, InnerBox, Text } from '../ui';
import { VerifyScreen } from './parts';

export function VideoReport({ text, onDone }: { text: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <VerifyScreen
      testID="verify-report"
      title="Your last video did not finish"
      bottom={
        <>
          <Button
            label={copied ? 'Copied' : 'Copy the report'}
            onPress={() => void Clipboard.setStringAsync(text).then(() => setCopied(true))}
            testID="verify-report-copy"
          />
          <Button
            variant="secondary"
            label="Continue"
            onPress={onDone}
            testID="verify-report-done"
          />
        </>
      }
    >
      <Body>
        These are the steps it reached, for the Commotion team. There is no picture and no name in
        them. Only test builds show this.
      </Body>
      <InnerBox style={styles.box}>
        <Text variant="label">{text}</Text>
      </InnerBox>
    </VerifyScreen>
  );
}

const styles = StyleSheet.create({ box: { padding: space[3] } });
