import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { borderWidth, colors, punchCup, radii, space } from '../../theme';
import { Cup } from './Cup';
import { punchCounts } from './MiniPunchRow';
import { Text } from './Text';

/**
 * punched: empty and pink. now: punched a moment ago. pending: about to be punched, before the
 * barista confirms. next: the first cup still to come. waiting: the rest, full and grey.
 */
export type CupState = 'punched' | 'now' | 'pending' | 'next' | 'waiting';

export type PunchCupsProps = {
  /** Punches on the card now. */
  have: number;
  /** Slots on the card, 6 to 12. Values outside are clamped. */
  total: number;
  /** Cups per row. */
  cols?: number;
  /** Tile height: 64 on the welcome card, 56 on success screens, 32 in staff results. */
  tile?: number;
  /** How many of the latest punches have just landed: ringed, and marked "Now" where there is room. */
  now?: number;
  /** How many cups are about to be punched. */
  pending?: number;
  /** Ring the next cup to fill. Staff boards do not. */
  next?: boolean;
  /**
   * The punches that just landed, oldest first, one value each: as a value goes from 0 to 1 its
   * cup turns from full to punched (canvas Motion, "Punch landing"). They are the newest punches
   * on the card.
   */
  landing?: readonly SharedValue<number>[];
  /** A landing cup also grows into place. Off when the phone asks for less motion: fade only. */
  grow?: boolean;
};

/** What each slot shows, in order. */
export function cupStates({
  have,
  total,
  now = 0,
  pending = 0,
  next = true,
}: Pick<PunchCupsProps, 'have' | 'total' | 'now' | 'pending' | 'next'>): CupState[] {
  const card = punchCounts(have, total);
  const fresh = Math.min(card.have, Math.max(0, now));
  const coming = Math.min(card.total - card.have, Math.max(0, pending));
  return Array.from({ length: card.total }, (_, i) => {
    if (i < card.have) return i >= card.have - fresh ? 'now' : 'punched';
    if (i < card.have + coming) return 'pending';
    return next && i === card.have + coming ? 'next' : 'waiting';
  });
}

/** How a slot is drawn. Full and empty differ by coffee and steam, not only by colour. */
export function cupLook(state: CupState) {
  const full = state === 'next' || state === 'waiting';
  const color = !full ? colors.pink : state === 'next' ? colors.text : colors.textMuted;
  const border = {
    punched: { borderWidth: borderWidth.hairline, borderColor: colors.line },
    now: { borderWidth: borderWidth.strong, borderColor: colors.pink },
    pending: {
      borderWidth: borderWidth.hairline,
      borderColor: colors.pink,
      borderStyle: 'dashed' as const,
    },
    next: { borderWidth: borderWidth.strong, borderColor: colors.text },
    waiting: { borderWidth: borderWidth.hairline, borderColor: colors.line },
  }[state];
  return { full, color, border };
}

/**
 * A punch card's slots as coffee cups in tiles (canvas PunchCups, D53): one drink is one punch,
 * so no slot names a drink. Decorative: `RewardLine` under it speaks the count.
 */
export function PunchCups({
  have,
  total,
  cols = punchCup.perRow,
  tile = 56,
  now,
  pending,
  next,
  landing = [],
  grow = true,
}: PunchCupsProps) {
  const states = cupStates({ have, total, now, pending, next });
  // The first slot that is landing now: the newest punches, as many as there are values.
  const firstLanding = punchCounts(have, total).have - landing.length;
  const gap = tile >= 48 ? space[2] : punchCup.smallTileGap;
  const rows = Array.from({ length: Math.ceil(states.length / cols) }, (_, r) =>
    Array.from({ length: cols }, (_, c) => r * cols + c),
  );

  const draw = (state: CupState) => {
    const { full, color, border } = cupLook(state);
    // One ring at a time: while a punch lands, the ring is its own (9.3).
    const ring = now && state === 'next' ? cupLook('waiting').border : border;
    return (
      <View
        style={[
          styles.tile,
          { minHeight: tile, borderRadius: tile >= 48 ? radii.inner : radii.chip },
          ring,
        ]}
        testID={`cup-${state}`}
      >
        <Cup
          size={tile >= 56 ? punchCup.large : tile >= 40 ? punchCup.medium : punchCup.small}
          color={color}
          full={full}
          steam={full && tile >= 40}
        />
        {state === 'now' && tile >= 56 ? (
          <Text
            variant="label"
            weight="semibold"
            color="pink"
            numberOfLines={1}
            // A tile is about 42 wide on a 360 screen.
            maxFontSizeMultiplier={1.4}
          >
            Now
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <View
      style={{ gap }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {rows.map((row) => (
        <View key={row[0]} style={[styles.row, { gap }]} testID="cup-row">
          {row.map((index) => {
            const state = states[index];
            if (state === undefined) return <View key={index} style={styles.cell} />;
            const arrive = index >= firstLanding ? landing[index - firstLanding] : undefined;
            if (!arrive) {
              return (
                <View key={index} style={styles.cell}>
                  {draw(state)}
                </View>
              );
            }
            return (
              <View key={index} style={styles.cell}>
                {/* The cup as it was, full, underneath. */}
                <View style={StyleSheet.absoluteFill}>{draw('waiting')}</View>
                <LandingCup arrive={arrive} grow={grow}>
                  {draw(state)}
                </LandingCup>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** A cup landing: as `arrive` goes from 0 to 1 it fades in over the full cup, and grows. */
function LandingCup({
  arrive,
  grow,
  children,
}: {
  arrive: SharedValue<number>;
  grow: boolean;
  children: ReactNode;
}) {
  const look = useAnimatedStyle(() => ({
    opacity: arrive.value,
    transform: [{ scale: grow ? interpolate(arrive.value, [0, 1], [0.6, 1]) : 1 }],
  }));
  return (
    <Animated.View style={[styles.fill, look]} testID="punch-fill">
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    flexBasis: 0,
  },
  fill: {
    flexGrow: 1,
  },
  tile: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: colors.surfaceInner,
  },
});
