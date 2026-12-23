// A first open with nothing kept on the phone: the screen in grey, in the places its parts will take
// (owner's direction 2). Surface tones only, no spinner and no shimmer. Later opens show the kept copy.
import { useWindowDimensions, StyleSheet, View } from 'react-native';

import { circle, colors, home, radii, space } from '../../theme';
import { cafeOnStreetHeight } from '../home/CafeOnStreet';
import { Block, Outline } from './index';

const Round = ({ size }: { size: number }) => (
  <View style={[styles.round, { width: size, height: size, borderRadius: circle(size) }]} />
);

/** A row of a list: a mark, two lines. */
const Row = ({ divider = false }: { divider?: boolean }) => (
  <View style={[styles.row, divider ? styles.divider : null]}>
    <Round size={40} />
    <View style={styles.lines}>
      <Block width="60%" height={18} />
      <Block width="40%" height={14} />
    </View>
  </View>
);

const Rows = ({ count }: { count: number }) => (
  <View style={styles.list}>
    {Array.from({ length: count }, (_, i) => (
      <Row key={i} divider={i > 0} />
    ))}
  </View>
);

/** Home (7.1): the greeting, the café on its street, the cards and the challenge. */
export function HomeOutline() {
  const { width } = useWindowDimensions();
  return (
    <Outline style={styles.sections}>
      <View style={styles.top}>
        <Round size={home.avatar} />
        <Block width={72} height={24} />
      </View>
      <View style={styles.lines}>
        <Block width="75%" height={34} />
        <Block width="45%" height={14} />
      </View>
      <View style={styles.panel}>
        <View style={[styles.picture, { height: cafeOnStreetHeight(width) }]} />
        <View style={styles.body}>
          <Block width="70%" height={18} />
          <Block width="100%" height={52} />
        </View>
      </View>
      <View style={styles.lines}>
        <Block width="40%" height={22} />
        <View style={styles.tiles}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.tile}>
              <Block width="70%" height={20} />
              <Block width="50%" height={14} />
              <Block width="90%" height={14} />
            </View>
          ))}
        </View>
      </View>
    </Outline>
  );
}

/** The Communities tab (12.1): this week, then the ones to discover. */
export function CommunitiesOutline() {
  return (
    <Outline style={styles.sections}>
      <View style={styles.lines}>
        <Block width="40%" height={22} />
        <Rows count={2} />
      </View>
      <View style={styles.lines}>
        <Block width="35%" height={22} />
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.list}>
            <Row />
          </View>
        ))}
      </View>
    </Outline>
  );
}

/** A board (11.1, 11.2): the first three, then the rows under them. */
export function BoardOutline() {
  return (
    <Outline style={styles.sections}>
      <View style={styles.podium}>
        {[96, 120, 80].map((height, i) => (
          <View key={i} style={styles.place}>
            <Round size={48} />
            <View style={[styles.step, { height }]} />
          </View>
        ))}
      </View>
      <Rows count={5} />
    </Outline>
  );
}

/** A page about one thing: a café, a community, an event or a card. */
export function PageOutline() {
  return (
    <Outline style={styles.sections}>
      <View style={styles.lines}>
        <Block width="70%" height={36} />
        <Block width="50%" height={14} />
      </View>
      <View style={styles.tall} />
      <View style={styles.lines}>
        <Block width="40%" height={22} />
        <Rows count={2} />
      </View>
    </Outline>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6] },
  round: { backgroundColor: colors.surfaceInner },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lines: { gap: space[3], flexGrow: 1, flexShrink: 1 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  list: { paddingHorizontal: space[4], borderRadius: radii.card, backgroundColor: colors.surface },
  panel: { overflow: 'hidden', borderRadius: radii.card, backgroundColor: colors.surface },
  picture: { backgroundColor: colors.surfaceInner },
  body: { padding: space[4], gap: space[4] },
  tiles: { flexDirection: 'row', gap: space[3] },
  tile: {
    flex: 1,
    minHeight: home.cardTileMinHeight,
    justifyContent: 'space-between',
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3] },
  place: { flex: 1, alignItems: 'center', gap: space[2] },
  step: { alignSelf: 'stretch', borderRadius: radii.inner, backgroundColor: colors.surface },
  tall: { height: 180, borderRadius: radii.card, backgroundColor: colors.surface },
});
