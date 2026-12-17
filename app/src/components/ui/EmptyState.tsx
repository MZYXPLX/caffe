import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { borderWidth, colors, radii, space } from '../../theme';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

export type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  body: string;
  /** One secondary button, for example "Find a café". */
  action?: { label: string; onPress?: () => void };
  testID?: string;
};

/** What a list shows when it has nothing yet: a dashed box, centred (board 3.1). */
export function EmptyState({ icon, title, body, action, testID }: EmptyStateProps) {
  return (
    <View testID={testID} style={styles.box}>
      <View style={styles.tile}>
        <Icon icon={icon} color="textMuted" />
      </View>
      <Text variant="section" style={styles.centre}>
        {title}
      </Text>
      <Text variant="small" color="textMuted" style={styles.centre}>
        {body}
      </Text>
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          variant="secondary"
          size="compact"
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: space[6],
    paddingHorizontal: space[4],
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  tile: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
  },
  centre: {
    textAlign: 'center',
  },
  button: {
    paddingHorizontal: space[4],
  },
});
