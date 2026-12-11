import { StyleSheet, View, type ViewProps } from 'react-native';

import { colors, radii, space } from '../../theme';

export type CardProps = ViewProps & {
  /** 16 or 20 (default). */
  padding?: 'compact' | 'regular';
};

/** A card: surface fill, radius 24, no border. The fill separates it from the background. */
export function Card({ padding = 'regular', style, ...rest }: CardProps) {
  return (
    <View
      {...rest}
      style={[styles.card, { padding: padding === 'compact' ? space[4] : space[5] }, style]}
    />
  );
}

/** A box inside a card: surface-inner fill, radius 16, no border. */
export function InnerBox({ style, ...rest }: ViewProps) {
  return <View {...rest} style={[styles.inner, style]} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    gap: space[3],
  },
  inner: {
    backgroundColor: colors.surfaceInner,
    borderRadius: radii.inner,
    paddingVertical: space[3],
    paddingHorizontal: 14,
    gap: space[1],
  },
});
