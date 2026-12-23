import { StyleSheet, View } from 'react-native';
import Svg, { G } from 'react-native-svg';

import { ICON_VIEW } from '../../lib/cafeIcon/draw';
import { columnAt, columns, ROW, rowGround, rowStrength } from '../../lib/map/scroll';
import { colors, explore, punchCup } from '../../theme';
import { styles as card } from '../explore/MapCard';
import { ROW_ICON, styles as row } from '../explore/RankedRows';
import { SEARCH_ICON, styles as search } from '../explore/SearchPanel';
import { Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { Building, BuildingShape, CupRow, IconPlace, Line, Outline, useLineHeight } from './parts';

const MAP = 'the map';

/**
 * The cafés that are coming, over streets already drawn (18.8): one dark building a row, in the
 * map's own columns and at its own strength. One drawing, made after the map's first frame.
 */
export function MapBuildingsOutline({
  width,
  height,
  front,
}: {
  width: number;
  height: number;
  front: number;
}) {
  const cols = columns(width);
  const scale = explore.hut / ICON_VIEW.width;
  const rows = Array.from({ length: Math.ceil(front / ROW) + 1 }, (_, slot) => slot).reverse();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Outline name={MAP} quiet>
        <Svg width={width} height={height}>
          {rows.map((slot) => {
            const ground = rowGround(front, slot, 0);
            const x = columnAt(slot, cols) - (ICON_VIEW.ground.x - ICON_VIEW.x) * scale;
            const y = ground - (ICON_VIEW.ground.y - ICON_VIEW.y) * scale;
            return (
              <G
                key={slot}
                opacity={rowStrength(ground, slot, 0, height)}
                transform={`translate(${x - ICON_VIEW.x * scale} ${y - ICON_VIEW.y * scale}) scale(${scale})`}
              >
                <BuildingShape />
              </G>
            );
          })}
        </Svg>
      </Outline>
    </View>
  );
}

/** How tall `MapCardOutline` is, before anything is drawn: the map stands its front café over it. */
export function useMapCardHeight(): number {
  const { paddingTop, paddingBottom } = card.card;
  const name = Math.max(card.nameRow.minHeight, useLineHeight('cafeName'));
  const meta = useLineHeight('small') * (useLargeText() ? 2 : 1);
  const note = Math.max(punchCup.mini, useLineHeight('label'));
  const handle = card.handle.height + card.handleGap.marginBottom;
  return Math.round(paddingTop + handle + name + meta + note + 2 * card.cafe.gap + paddingBottom);
}

/** The card of the café in focus, over the tab bar. */
export const MapCardOutline = () => (
  <Outline name={MAP} over style={card.card}>
    <View style={[card.handle, card.handleGap]} />
    <View style={card.cafe}>
      <View style={card.nameRow}>
        <Line variant="cafeName" width="62%" />
        <IconPlace size="regular" />
      </View>
      <Line variant="small" width="84%" large={2} />
      <View style={card.noteRow}>
        <CupRow words={0} />
        <Line variant="label" width={150} />
      </View>
    </View>
  </Outline>
);

const LIST = 'the cafés';

/** Over the ranked list: which cafés these are. Said by the rows under it. */
export const ListHeadingOutline = () => (
  <Outline name={LIST} quiet hold>
    <View style={row.heading}>
      <View style={row.headingWords}>
        <Line variant="section" width="84%" large={2} />
        <Line variant="label" width="92%" large={2} />
      </View>
      <View style={row.change}>
        <Line variant="small" width={50} />
        <IconPlace size="small" />
      </View>
    </View>
  </Outline>
);

/** The ranked list (6.1): the café, its place and name, stars, distance, and your card. */
export const RankedListOutline = () => (
  <Outline name={LIST} style={{ gap: 10 }}>
    {[0, 1, 2, 3].map((i) => (
      <View key={i} style={row.row}>
        <Building width={ROW_ICON} />
        <View style={row.words}>
          <View style={row.nameLine}>
            <Line variant="small" width={18} />
            <Line variant="section" width={150} style={row.name} />
          </View>
          <Line variant="small" width="46%" />
          <Line variant="small" width="82%" large={2} />
          <View style={[row.card, { borderColor: colors.line }]}>
            <Line variant="label" width={96} />
          </View>
        </View>
      </View>
    ))}
  </Outline>
);

/** Search (6.3): the neighbourhoods, then the cafés. The field over it is already the real one. */
export const SearchOutline = () => (
  <Outline name="what you can search" style={search.results}>
    <View style={search.section}>
      <Text variant="label" weight="semibold" color="textMuted">
        Neighbourhoods
      </Text>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={search.hood}>
          <IconPlace />
          <View style={search.grow}>
            <Line width="58%" />
          </View>
          <Line variant="small" width={48} />
        </View>
      ))}
    </View>
    <View style={search.section}>
      <Line variant="label" width={130} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={search.cafe}>
          <Building width={SEARCH_ICON} />
          <View style={search.grow}>
            <Line width="54%" />
            <Line variant="small" width="78%" large={2} />
          </View>
          <Line variant="small" width={20} />
        </View>
      ))}
    </View>
  </Outline>
);
