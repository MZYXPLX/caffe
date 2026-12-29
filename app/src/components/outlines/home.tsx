import { useWindowDimensions, View, type ViewStyle } from 'react-native';

import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { colors, home, screenGutter, space } from '../../theme';
import { cafeOnStreetHeight, streetIconAt, styles as street } from '../home/CafeOnStreet';
import { styles as cards } from '../home/CardsSection';
import { styles as challenge } from '../home/ChallengeSection';
import { styles as checkIn } from '../home/CheckInSection';
import { styles as event } from '../home/EventSection';
import { styles as header } from '../home/HomeHeader';
import { styles as rewards } from '../home/RewardsSection';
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
  Mark,
  Outline,
} from './parts';

/** What stands beside the picture of a reward or an event. */
const RowWords = ({ style }: { style: ViewStyle }) => (
  <>
    <View style={style}>
      <Line width="62%" />
      <Line variant="small" width="88%" large={2} />
    </View>
    <IconPlace />
  </>
);

/**
 * Under the bar (7.1), for somebody who comes back: the greeting, the nearest café on its street, a
 * reward that is ready, the next event and their cards, with a challenge once those show.
 */
export function HomeOutline() {
  const { width, fontScale } = useWindowDimensions();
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
          <Line variant="section" width={132} />
        </View>
        <View style={[section.card, rewards.reward, { borderColor: colors.surface }]}>
          <View style={[rewards.tile, rewards.tileEmpty]} />
          <RowWords style={rewards.words} />
        </View>
      </View>
      <View style={section.section}>
        <View style={section.header}>
          <Line variant="section" width={140} />
        </View>
        <View style={[section.card, event.row]}>
          <Mark size="card" />
          <RowWords style={event.words} />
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
      {LEADERBOARD_SHOWN ? <ChallengePlace /> : null}
    </Outline>
  );
}

function ChallengePlace() {
  const large = useLargeText();
  return (
    <View style={section.section}>
      <View style={section.header}>
        <Line variant="section" width={108} />
        <View style={section.link}>
          <Line variant="small" width={36} />
        </View>
      </View>
      <View style={[section.card, challenge.card]}>
        <View style={[challenge.top, large ? challenge.stacked : null]}>
          <Line width="100%" lines={2} large={3} style={large ? null : challenge.title} />
          <ChipPlace xp words={44} />
        </View>
        <View style={challenge.track} />
        <View style={challenge.foot}>
          <Line variant="small" width={76} />
          <Line variant="small" width={80} />
        </View>
      </View>
    </View>
  );
}
