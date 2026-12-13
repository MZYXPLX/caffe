import { CircleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon, Text } from './ui';

/** An error under a form or action: a danger icon and words, read out as an alert. */
export function ErrorLine({ text, testID }: { text: string; testID?: string }) {
  return (
    <View
      style={styles.error}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={text}
      testID={testID}
    >
      <Icon icon={CircleAlert} size="small" color="danger" />
      <Text variant="small" color="danger" style={styles.errorText}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
  },
  errorText: {
    flex: 1,
  },
});
