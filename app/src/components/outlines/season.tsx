import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '../../theme';
import { styles as list } from '../season/ChallengeList';
import { styles as challenge } from '../season/ChallengeView';
import { COMMUNITIES_LINE, styles as clubs } from '../season/CommunitiesBoard';
import { styles as parts } from '../season/parts';
import { boardLayout, styles as people } from '../season/PeopleBoard';
import { styles as past } from '../season/PastSeasonsView';
import { styles as result } from '../season/SeasonResultView';
import { Heading, Text } from '../ui';
import { styles as boardRow } from '../ui/LeaderboardRow';
import { useLargeText, useTextScale } from '../ui/textScale';
import { Building, ChipPlace, Line, Mark, Outline, Page, Round } from './parts';

const border = { borderColor: colors.line };

/** One place on the people board: yours is taller, with a second line under the name. */
const Place = ({ height, you = false }: { height?: number; you?: boolean }) => {
  const large = useLargeText();
  return (
    <View style={[boardRow.row, you ? boardRow.you : null, border, height ? { height } : null]}>
      <Line variant="small" width={24} style={boardRow.place} />
      <Round size={boardRow.avatar.width} />
      <View style={boardRow.who}>
        <Line variant="small" width="58%" />
        {you ? <Line variant="label" width="70%" /> : null}
        {large ? <Line variant="small" width={64} /> : null}
      </View>
      {large ? null : <Line variant="small" width={52} />}
    </View>
  );
};

/** The people board (9.1): the month, the top three, then the list with your row in it. */
export function PeopleOutline() {
  const scale = useTextScale();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { rows, listed, gap } = boardLayout(scale, height - insets.top - insets.bottom);
  return (
    <Outline name="the leaderboard" fill>
      <Page>
        <View style={people.head}>
          <View style={parts.title}>
            <Line variant="headline" width="74%" large={2} />
            <View style={parts.titleRow}>
              <Line variant="small" width={186} large={2} style={parts.titleLine} />
              <View style={people.past}>
                <Text variant="small" weight="semibold" color="textMuted">
                  Past seasons
                </Text>
              </View>
            </View>
          </View>
          {listed ? (
            <View style={people.rows}>
              {[0, 1, 2].map((i) => (
                <Place key={i} />
              ))}
            </View>
          ) : (
            <View style={people.podium}>
              {[44, 52, 44].map((size, i) => (
                <View key={i} style={[people.step, i === 1 ? people.first : null, border]}>
                  <Line variant="label" width={18} />
                  <Round size={size} />
                  <Line variant="label" width="76%" />
                  <Line variant="label" width="60%" />
                </View>
              ))}
            </View>
          )}
          <View style={people.gap}>
            <View style={people.gapRule} />
            <Line variant="label" width={148} />
            <View style={people.gapRule} />
          </View>
        </View>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ marginBottom: gap }}>
            <Place you={i === 2} height={i === 2 ? rows.you : rows.other} />
          </View>
        ))}
      </Page>
    </Outline>
  );
}

/** The community board (9.4): the month, then a card for each community. */
export function CommunityBoardOutline() {
  const large = useLargeText();
  const rank = <Line variant="small" width={20} style={clubs.rank} />;
  const names = (
    <View style={clubs.names}>
      <Line variant="small" width="66%" />
      <Line variant="label" width="84%" />
    </View>
  );
  const count = (
    <View style={clubs.count}>
      <Line width={20} />
      <Line variant="tab" width={46} />
    </View>
  );
  return (
    <Outline name="the community board" style={{ gap: space[4] }}>
      <View style={parts.title}>
        <Line variant="headline" width="74%" large={2} />
        <Text variant="small" color="textMuted">
          {COMMUNITIES_LINE}
        </Text>
      </View>
      <View style={clubs.rows}>
        {[0, 1, 2, 3, 4].map((i) =>
          large ? (
            <View key={i} style={[clubs.row, clubs.rowStacked]}>
              <View style={clubs.top}>
                {rank}
                <Mark size="list" />
                <View style={clubs.fill} />
                {count}
              </View>
              <View>
                <Line variant="small" width="66%" />
                <Line variant="label" width="84%" />
              </View>
            </View>
          ) : (
            <View key={i} style={clubs.row}>
              {rank}
              <Mark size="list" />
              {names}
              {count}
            </View>
          ),
        )}
      </View>
    </Outline>
  );
}

/** This season's challenges (9.5): one card each. */
export function ChallengesOutline() {
  const large = useLargeText();
  return (
    <Outline name="your challenges" style={{ gap: space[4] }}>
      <View style={parts.title}>
        <Heading>Challenges</Heading>
        <Line variant="small" width="86%" large={2} />
      </View>
      <View style={list.list}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={list.card}>
            <View style={[list.head, large ? list.headStacked : null]}>
              <Line width={186} lines={2} large={3} style={list.title} />
              <ChipPlace xp words={46} />
            </View>
            <View style={parts.track} />
            <View style={list.foot}>
              <Line variant="small" width={76} />
              <Line variant="small" width={80} />
            </View>
          </View>
        ))}
      </View>
    </Outline>
  );
}

/** One challenge (9.6): what counts so far, the steps, and the cafés that count. */
export function ChallengeOutline() {
  const large = useLargeText();
  return (
    <Outline name="the challenge" style={{ gap: space[4] }}>
      <View style={challenge.head}>
        <ChipPlace xp words={132} />
        <Line variant={large ? 'section' : 'cafeName'} width="76%" />
      </View>
      <View style={challenge.box}>
        <View style={challenge.count}>
          <Line variant="headline" width={20} />
          <Line width={150} />
        </View>
        <View style={challenge.segments}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={challenge.segment} />
          ))}
        </View>
        <View style={challenge.steps}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[challenge.step, i < 2 ? challenge.stepRule : null]}>
              <View style={parts.stepCircle} />
              <View style={challenge.stepLabel}>
                <Line variant="small" width="64%" />
              </View>
              <Line variant="small" width={84} style={challenge.stepEarned} />
            </View>
          ))}
        </View>
      </View>
      <View style={challenge.cafes}>
        <Heading level="section">Cafés that count</Heading>
        {[0, 1, 2].map((i) => (
          <View key={i} style={challenge.cafe}>
            <Building width={48} />
            <View style={challenge.cafeText}>
              <Line width="58%" />
              <Line variant="small" width="88%" large={2} />
            </View>
          </View>
        ))}
      </View>
    </Outline>
  );
}

/** Past seasons (9.7), under its real title and switch: your best, then a card for each month. */
export function PastSeasonsOutline() {
  const large = useLargeText();
  return (
    <Outline name="your past seasons" style={{ gap: space[4] }}>
      <View style={past.best}>
        {[34, 62, 58].map((width, i) => (
          <View key={i} style={[past.fact, large ? past.factStacked : null]}>
            <Line variant="label" width={58} />
            <Line variant="section" width={width} />
          </View>
        ))}
      </View>
      <View style={past.list}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={past.season}>
            <View style={past.seasonHead}>
              <Line variant="section" width={92} />
              <Line variant="small" width={84} />
            </View>
            <View style={parts.track} />
            <Line variant="small" width="84%" large={2} />
          </View>
        ))}
        <View style={past.joined}>
          <Line variant="small" width="58%" />
          <Line variant="small" lines={2} large={3} />
        </View>
      </View>
    </Outline>
  );
}

/** How a season ended (9.8): your place, what you did, and the top three. */
export function SeasonResultOutline() {
  const large = useLargeText();
  const rank = <Line variant="small" width={18} style={result.topRank} />;
  return (
    <Outline name="your season" style={{ gap: space[4] }}>
      <View style={parts.title}>
        <Line variant="headline" width="82%" large={2} />
        <Line variant="small" width="56%" />
      </View>
      <View style={[result.card, border]}>
        <View style={[result.placeRow, large ? result.placeStacked : null]}>
          <View>
            <Line variant="small" width={84} />
            <Line variant="headline" lineHeight={result.place.lineHeight} width={72} />
          </View>
          <Line width={64} style={large ? null : result.xp} />
        </View>
        <Line width="88%" large={2} />
        <View style={result.facts}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[result.fact, large ? result.factWide : null]}>
              <Line variant="code" width={18} on="inner" />
              <Line variant="small" width={52} on="inner" />
            </View>
          ))}
        </View>
      </View>
      <View style={result.top}>
        <Heading level="section">Top three</Heading>
        <View style={result.topList}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[
                result.topRow,
                large ? result.topStacked : null,
                i > 0 ? result.topRule : null,
              ]}
            >
              <View style={result.topHead}>
                {rank}
                <Round size={40} />
              </View>
              <View style={large ? null : result.topName}>
                <Line width="56%" />
              </View>
              {large ? null : <Line variant="small" width={52} />}
            </View>
          ))}
        </View>
      </View>
    </Outline>
  );
}
