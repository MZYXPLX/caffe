import { StyleSheet } from 'react-native';

import { formatSeconds, Text } from './ui';

/** Under a disabled send button: how long until a new code can be asked for. */
export function ResendWait({ seconds }: { seconds: number }) {
  return (
    <Text variant="small" color="textMuted" tabular style={styles.line} testID="resend-wait">
      {`You can ask for a new code in ${formatSeconds(seconds)}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: {
    textAlign: 'center',
  },
});
