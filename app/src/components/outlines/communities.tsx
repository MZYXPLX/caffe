import { useWindowDimensions, View } from 'react-native';

import { screenGutter } from '../../theme';
import { styles as page } from '../communities/CommunityPageView';
import { styles as tab } from '../communities/CommunitiesTabView';
import { EventStreet, eventStreetAt } from '../communities/EventStreet';
import { styles as visited } from '../communities/MostVisited';
import { SectionTitle } from '../communities/parts';
import { styles as top } from '../communities/TopEvent';
import { useLargeText } from '../ui/textScale';
import { Building, ButtonPlace, IconPlace, Line, Mark, Outline, Page } from './parts';

const useGutter = () => ({ paddingHorizontal: screenGutter(useWindowDimensions().width) });

/** The Communities tab (12.1) under its bar: the street with no mark on it yet, and the rows. */
export function CommunitiesOutline() {
  const large = useLargeText();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const pad = { paddingHorizontal: gutter };
  const at = eventStreetAt(width, 'tab', true);
  return (
    <Outline name="communities">
      <View style={[tab.body, pad, tab.underTop]}>
        <View style={{ marginHorizontal: -gutter }}>
          <View style={[top.scene, { minHeight: at.height }]}>
            <View style={top.event}>
              <EventStreet cafe={null} community={null} />
              <View style={[top.words, pad, { marginTop: at.words }, top.end]}>
                <Line width={132} />
                <Line variant="code" width="84%" large={2} />
                <Line variant="small" width="68%" large={2} />
              </View>
            </View>
          </View>
        </View>
        {[
          // Later this week, with who goes at the end of its rows, and your communities.
          { title: 132, rows: [0, 1, 2, 3], end: true },
          { title: 158, rows: [0, 1], end: false },
        ].map(({ title, rows, end }) => (
          <View key={title}>
            <Line variant="section" width={title} style={tab.title} />
            {rows.map((i) => (
              <View
                key={i}
                style={[tab.row, large ? tab.rowLarge : null, i > 0 ? tab.divided : null]}
              >
                <Mark size="list" />
                <View style={tab.words}>
                  <Line width="62%" />
                  <Line variant="small" width="80%" />
                  {large && end ? <Line variant="small" width={56} /> : null}
                </View>
                {!large && end ? <Line variant="small" width={56} /> : null}
              </View>
            ))}
          </View>
        ))}
      </View>
    </Outline>
  );
}

/** The most visited communities (12.24), under the page's title. */
export function MostVisitedOutline() {
  const large = useLargeText();
  return (
    <Outline name="the most visited communities">
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            visited.row,
            large ? visited.rowLarge : null,
            i > 0 ? visited.divided : null,
          ]}
        >
          <View style={visited.rank}>
            <Line variant="section" width={26} />
          </View>
          <Mark size="list" />
          <View style={visited.words}>
            <Line width="66%" />
            <Line variant="small" width="48%" />
            {large ? <Line variant="small" width={72} /> : null}
          </View>
          {large ? null : <Line variant="small" width={72} />}
        </View>
      ))}
    </Outline>
  );
}

/** A community's page (12.3), under its real bar. */
export function CommunityOutline() {
  const large = useLargeText();
  const pad = useGutter();
  const half = large ? null : page.half;
  return (
    <Outline name="the community" fill>
      <Page>
        <View style={[page.body, pad]}>
          <View style={page.intro}>
            <View style={[page.head, page.headGap]}>
              <Mark size="page" />
              <View style={page.names}>
                <Line variant="headline" width="78%" large={2} />
                <Line variant="small" width="52%" />
              </View>
            </View>
            <Line lines={3} large={5} />
            <View style={page.actions}>
              <View style={large ? page.stack : page.pair}>
                <ButtonPlace size="compact" words={36} style={half} />
                <ButtonPlace kind="secondary" size="compact" words={50} style={half} />
              </View>
              <ButtonPlace kind="secondary" size="compact" words={128} />
              <Line variant="small" lines={2} large={3} />
            </View>
            <Line variant="small" width="80%" large={2} />
          </View>
          <View>
            <SectionTitle>Next event</SectionTitle>
            <View style={page.card}>
              <View style={page.eventWords}>
                <Line width="58%" />
                <Line variant="small" width="74%" large={2} />
                <Line variant="small" width="40%" />
              </View>
              <View style={large ? page.placesStack : page.placesRow}>
                <Line variant="small" width={110} />
              </View>
              <View style={page.bar} />
              <View style={page.seeEvent}>
                <View style={page.flex}>
                  <Line variant="small" width={94} />
                </View>
                <IconPlace />
              </View>
            </View>
          </View>
          <View>
            <SectionTitle>Meets at</SectionTitle>
            <View style={page.list}>
              <View style={page.row}>
                <Building width={44} />
                <View style={page.flex}>
                  <Line width="56%" />
                  <Line variant="small" width="72%" />
                </View>
                <Line width={24} />
              </View>
            </View>
          </View>
        </View>
      </Page>
    </Outline>
  );
}
