import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { screenGutter, space } from '../../theme';
import { sceneAt, sceneOn, StreetOf, styles as scene } from '../home/HomeScene';
import { styles as rows } from '../home/rows';
import { useLargeText } from '../ui';
import { Building, BuildingAt, CupRow, IconPlace, Line, Mark, Outline } from './parts';

/** The scene while it is not known what comes first: a café on its street, and its two lines. */
export function SceneOutline() {
  return (
    <Outline name="What is on now">
      <Scene />
    </Outline>
  );
}

export function Scene({ size = 'out' }: { size?: 'out' | 'wallet' }) {
  const { width, height } = useWindowDimensions();
  const gutter = screenGutter(width);
  const drawn = sceneOn(height, size, useLargeText());
  const at = sceneAt(width, drawn);
  return (
    <View style={[scene.scene, { minHeight: at.height, marginHorizontal: -gutter }]}>
      <View style={[scene.picture, scene.clipped]}>
        <StreetOf width={width} size={drawn} />
        <BuildingAt at={at.icon} />
      </View>
      <View style={[scene.words, { marginTop: at.words, marginHorizontal: gutter }]}>
        <Line variant="code" width="72%" large={2} />
        <Line variant="small" width="52%" />
      </View>
    </View>
  );
}

/** One row, with the arrow at its end or "Ticket" beside it, under it with large text. */
export function RowPlace({
  first,
  picture,
  ticket = false,
  children,
}: {
  first: boolean;
  picture: ReactNode;
  ticket?: boolean;
  children: ReactNode;
}) {
  const large = useLargeText();
  return (
    <View style={[rows.line, first ? null : rows.divided, large ? rows.wraps : null]}>
      <View style={[rows.row, large ? rows.whole : null]}>
        <View style={rows.picture}>{picture}</View>
        <View style={rows.words}>{children}</View>
        {ticket ? null : <IconPlace />}
      </View>
      {ticket ? (
        <View style={[rows.ticket, large ? rows.ticketUnder : null]}>
          <Line variant="small" width={40} />
          <IconPlace size="small" />
        </View>
      ) : null}
    </View>
  );
}

/** Home for somebody who comes back (7.35): a scene, two rows, and two cards under their title. */
export function HomeOutline() {
  return (
    <Outline name="Home" style={{ gap: space[6] }}>
      <Scene />
      <View>
        {[false, true].map((event) => (
          <RowPlace
            key={String(event)}
            first={!event}
            picture={event ? <Mark size="card" /> : <Building width={60} />}
            ticket={event}
          >
            <Line width="84%" large={2} />
            <Line variant="small" width="64%" />
            <Line variant="small" width="44%" />
          </RowPlace>
        ))}
      </View>
      <View>
        <View style={rows.header}>
          <Line variant="section" width={104} />
          <Line variant="small" width={36} />
        </View>
        {[0, 1].map((i) => (
          <RowPlace key={i} first={i === 0} picture={<Building width={60} />}>
            <Line width="44%" />
            <CupRow />
          </RowPlace>
        ))}
      </View>
    </Outline>
  );
}
