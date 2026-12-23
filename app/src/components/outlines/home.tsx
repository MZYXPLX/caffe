import { useWindowDimensions, View } from 'react-native';

import { home, screenGutter, space } from '../../theme';
import { cafeOnStreetHeight, streetIconAt, styles as street } from '../home/CafeOnStreet';
import { styles as cards } from '../home/CardsSection';
import { styles as challenge } from '../home/ChallengeSection';
import { styles as checkIn } from '../home/CheckInSection';
import { styles as header } from '../home/HomeHeader';
import { styles as section } from '../home/shared';
import { useLargeText } from '../ui/textScale';
import {
  Building,
  BuildingAt,
  ButtonPlace,
  ChipPlace,
  CupRow,
  IconPlace,
  Line,
  Outline,
} from './parts';

/** Under the bar (7.1): the greeting, the nearest café on its street, your cards, a challenge. */
export function HomeOutline() {
  const { width, fontScale } = useWindowDimensions();
  const large = useLargeText();
  const wide = width - 2 * screenGutter(width);
  const tile = Math.round(home.cardTileWidth * Math.min(home.maxTileScale, Math.max(1, fontScale)));
  return (
    <Outline name="Home" style={{ gap: space[6] }}>
      <View style={header.greeting}>
        <Line variant="headline" width="86%" large={2} />
        <Line variant="small" width="56%" />
      </View>
      <View style={checkIn.section}>
        <View style={[street.scene, { width: wide, height: cafeOnStreetHeight(wide) }]}>
          <BuildingAt at={streetIconAt(wide)} />
        </View>
        <View style={checkIn.body}>
          <View style={checkIn.where}>
            <View style={checkIn.pin}>
              <IconPlace />
            </View>
            <View style={checkIn.words}>
              <Line width="78%" large={2} />
              <CupRow />
              <Line variant="small" width={72} />
            </View>
          </View>
          <ButtonPlace words={148} />
        </View>
      </View>
      <View style={section.section}>
        <View style={section.header}>
          <Line variant="section" width={104} />
          <View style={section.link}>
            <Line variant="small" width={68} />
          </View>
        </View>
        <View style={[cards.row, { flexDirection: 'row' }]}>
          {[0, 1].map((i) => (
            <View key={i} style={[section.card, cards.tile, cards.inRow, { width: tile }]}>
              <Building width={home.cardTileHut} style={cards.hut} />
              <View style={cards.name}>
                <Line variant="section" large={2} />
                <Line variant="label" width="70%" />
              </View>
              <CupRow />
            </View>
          ))}
        </View>
      </View>
      <View style={section.section}>
        <View style={section.header}>
          <Line variant="section" width={108} />
          <View style={section.link}>
            <Line variant="small" width={36} />
          </View>
        </View>
        <View style={[section.card, challenge.card]}>
          <View style={[challenge.top, large ? challenge.stacked : null]}>
            <Line width="100%" large={2} style={large ? null : challenge.title} />
            <ChipPlace words={44} />
          </View>
          <View style={challenge.track} />
          <View style={challenge.foot}>
            <Line variant="small" width={76} />
            <Line variant="small" width={80} />
          </View>
        </View>
      </View>
    </Outline>
  );
}
