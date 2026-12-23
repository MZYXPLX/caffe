import { StyleSheet, View, type ViewProps } from 'react-native';

import { borderWidth, colors, radii, space, type ColorToken } from '../../theme';

export type CardProps = ViewProps & {
  /** 16 or 20 (default). */
  padding?: 'compact' | 'regular';
  /**
   * Adds a 1px border. `true` draws it in `line`, for check-in, leaderboard, list and staff
   * cards; Home, café, community and event cards have none. Pass a colour token to show state
   * with the card's accent, such as `pink` on the reward-ready card or `cyan` on your own
   * leaderboard row.
   */
  bordered?: boolean | ColorToken;
};

/** A card: surface fill, radius 24. No border unless `bordered`. */
export function Card({ padding = 'regular', bordered = false, style, ...rest }: CardProps) {
  return (
    <View
      {...rest}
      style={[
        styles.card,
        { padding: padding === 'compact' ? space[4] : space[5] },
        bordered
          ? [styles.bordered, { borderColor: colors[bordered === true ? 'line' : bordered] }]
          : null,
        style,
      ]}
    />
  );
}

/** A box inside a card: surface-inner fill, radius 16, no border. */
export function InnerBox({ style, ...rest }: ViewProps) {
  return <View {...rest} style={[styles.inner, style]} />;
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    gap: space[3],
  },
  bordered: {
    borderWidth: borderWidth.hairline,
  },
  inner: {
    backgroundColor: colors.surfaceInner,
    borderRadius: radii.inner,
    paddingVertical: space[3],
    paddingHorizontal: 14,
    gap: space[1],
  },
});
