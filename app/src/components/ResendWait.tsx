import { CircleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { formatSeconds, Icon, Text } from './ui';

/** Under a disabled send button: the server said not yet (canvas "asked too soon"). */
export function ResendWait({ seconds }: { seconds: number }) {
  const line = `You can ask for a new code in ${formatSeconds(seconds)}`;
  return (
    // No live region: the number changes every second and would be read out each time.
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={line}
      style={styles.row}
      testID="resend-wait"
    >
      <Icon icon={CircleAlert} size="alert" color="danger" />
      <Text variant="small" color="danger" tabular style={styles.text}>
        {line}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
  },
  text: {
    flex: 1,
  },
});
