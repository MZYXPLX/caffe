import { StyleSheet, View } from 'react-native';
import Svg, { G } from 'react-native-svg';

import { ICON_VIEW } from '../../lib/cafeIcon/draw';
import {
  columnAt,
  columns,
  namedAmount,
  passesButtons,
  ROW,
  rowGround,
  rowStrength,
} from '../../lib/map/scroll';
import { explore, punchCup } from '../../theme';
import { styles as card } from '../explore/MapCard';
import { ROW_ICON, styles as row } from '../explore/RankedRows';
import { styles as search } from '../explore/SearchPanel';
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
                // As on the map, none behind the two buttons without its name (5.1).
                opacity={
                  rowStrength(ground, slot, 0, height) *
                  (passesButtons(columnAt(slot, cols), width) ? namedAmount(ground, 0) : 1)
                }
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
  const { paddingTop } = card.card;
  const { paddingBottom } = card.content;
  const name = Math.max(card.nameRow.minHeight, useLineHeight('cafeName'));
  // With large text the walk and the hours have a line each (5.11).
  const lines = useLargeText() ? 2 : 1;
  const meta = useLineHeight('small') * lines;
  const note = Math.max(punchCup.mini, useLineHeight('label'));
  const handle = card.handle.height + card.handleGap.marginBottom;
  return Math.round(
    paddingTop + handle + name + meta + note + (1 + lines) * card.cafe.gap + paddingBottom,
  );
}

/** The card of the café in focus, over the tab bar. */
export function MapCardOutline() {
  const large = useLargeText();
  return (
    <Outline name={MAP} over style={[card.card, card.ground]}>
      <View style={[card.handle, card.handleGap]} />
      <View style={card.content}>
        <View style={card.cafe}>
          <View style={card.nameRow}>
            <Line variant="cafeName" width="62%" />
            {large ? null : <IconPlace size="regular" />}
          </View>
          <Line variant="small" width={large ? '52%' : '84%'} />
          {large ? <Line variant="small" width="70%" /> : null}
          <View style={card.noteRow}>
            <CupRow words={0} />
            <Line variant="label" width={150} />
          </View>
        </View>
      </View>
    </Outline>
  );
}

const LIST = 'the cafés';

/** Over the café list: the order the cafés are in, which is known once they are. Said by the rows. */
export const ListOrderOutline = () => (
  <Outline name={LIST} quiet hold>
    <View style={[row.order, useLargeText() ? null : row.orderOver]}>
      <View style={row.orderButton}>
        <Line variant="small" width={80} />
        <IconPlace size="small" />
      </View>
      <Line variant="label" width={170} />
    </View>
  </Outline>
);

/** The café list (8.7): the café, its name and score, the walk and its hours. */
export const RankedListOutline = () => (
  <Outline name={LIST}>
    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
      <RowOutline key={i} first={i === 0} />
    ))}
  </Outline>
);

const RowOutline = ({ first }: { first: boolean }) => (
  <View style={[row.row, first ? row.rowFirst : null]}>
    <Building width={ROW_ICON} />
    <View style={row.words}>
      <View style={row.nameLine}>
        <Line variant="section" width={120} style={row.name} />
        <Line width={56} />
      </View>
      <Line variant="small" width="70%" large={2} />
    </View>
  </View>
);

/** What a search finds (8.8), before its first answer: areas, then cafés. */
export const SearchOutline = () => (
  <Outline name="what you can search">
    <Text variant="label" weight="semibold" color="textMuted">
      Areas
    </Text>
    {[0, 1, 2].map((i) => (
      <View key={i} style={[search.area, i === 0 ? row.rowFirst : null]}>
        <View style={search.areaIcon}>
          <IconPlace />
        </View>
        <View style={row.grow}>
          <Line width="58%" />
        </View>
        <Line variant="small" width={48} />
      </View>
    ))}
    <Text variant="label" weight="semibold" color="textMuted" style={search.later}>
      Cafés
    </Text>
    {[0, 1, 2, 3].map((i) => (
      <RowOutline key={i} first={i === 0} />
    ))}
  </Outline>
);
