import * as Updates from 'expo-updates';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAppEnv } from '../lib/appEnv';
import { previewUpdatesOn, useUpdateChecks } from '../lib/updates';
import { borderWidth, colors, screenGutter, space } from '../theme';
import { Button, Text } from './ui';

// Dev and staging only (D52): says when a preview update has downloaded. It sits under the
// screen, not over it, so it never covers a screen's own buttons.
export function UpdateNotice() {
  const on = previewUpdatesOn(getAppEnv());
  const { isUpdatePending } = Updates.useUpdates();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  useUpdateChecks(on);

  if (!on || !isUpdatePending) return null;

  return (
    <View
      testID="update-notice"
      style={[
        styles.bar,
        { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[3] },
      ]}
    >
      <Text variant="small" style={styles.text}>
        An update is ready
      </Text>
      {/* Regular height (56): the bar can show under staff mode screens too. */}
      <Button
        variant="secondary"
        label="Restart"
        onPress={() => {
          // Fails only where updates are off; the update then applies at the next launch.
          Updates.reloadAsync().catch(() => {});
        }}
        testID="update-restart"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[3],
    paddingTop: space[3],
    backgroundColor: colors.surface,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  text: {
    flexGrow: 1,
    flexShrink: 1,
  },
});
