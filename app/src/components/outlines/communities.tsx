import { useWindowDimensions, View } from 'react-native';

import { screenGutter } from '../../theme';
import { styles as page } from '../communities/CommunityPageView';
import { styles as tab } from '../communities/CommunitiesTabView';
import { styles as event } from '../communities/EventPageView';
import { eventIconAt, HEIGHT as SCENE, styles as scene } from '../communities/EventScene';
import { SectionTitle, styles as parts } from '../communities/parts';
import { Heading } from '../ui';
import { useLargeText } from '../ui/textScale';
import {
  Building,
  BuildingAt,
  ButtonPlace,
  IconPlace,
  Line,
  Mark,
  Outline,
  Page,
  Round,
} from './parts';

const useGutter = () => ({ paddingHorizontal: screenGutter(useWindowDimensions().width) });

/** A section's title that is not known yet, in the room its heading takes. */
export const TitlePlace = ({ width }: { width: number }) => (
  <Line variant="section" width={width} style={parts.section} />
);

/** The Communities tab (12.1) under its chips: this week, yours, and the rest. */
export function CommunitiesOutline() {
  const large = useLargeText();
  const pad = useGutter();
  return (
    <Outline name="communities">
      <View style={[tab.body, pad]}>
        <View>
          <TitlePlace width={92} />
          <View style={tab.list}>
            {[0, 1].map((i) => (
              <View key={i} style={[tab.weekRow, i > 0 ? tab.divider : null]}>
                <Mark size="list" />
                <View style={tab.words}>
                  <Line width="74%" />
                  <Line variant="small" width="88%" />
                  {large ? <Line variant="small" width={56} /> : null}
                </View>
                {large ? null : <Line variant="small" width={56} />}
              </View>
            ))}
          </View>
        </View>
      </View>
      <View style={tab.block}>
        <View style={pad}>
          <TitlePlace width={158} />
        </View>
        <View style={[tab.mine, pad, { flexDirection: 'row' }]}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[tab.mineCard, large ? tab.mineCardLarge : null]}>
              <Mark size="list" />
              <View style={tab.mineWords}>
                <Line variant="section" width="86%" />
                <Line variant="label" width="70%" />
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={[tab.block, pad]}>
        <TitlePlace width={84} />
        <View style={tab.discover}>
          {[0, 1].map((i) => (
            <View key={i} style={tab.discoverRow}>
              <Mark size="card" />
              <View style={tab.words}>
                <Line variant="section" width="68%" />
                <Line variant="small" width="92%" large={2} />
                <Line variant="small" width="54%" />
              </View>
              <IconPlace />
            </View>
          ))}
        </View>
      </View>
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
          <View style={[page.head, page.headGap]}>
            <Mark size="page" />
            <Line variant="headline" width="78%" large={2} />
            <Line variant="small" width="52%" />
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

/** An event's page (12.5), under its real bar. */
export function EventOutline() {
  const large = useLargeText();
  const pad = useGutter();
  const { width } = useWindowDimensions();
  const wide = width - 2 * screenGutter(width);
  return (
    <Outline name="the event" fill>
      <Page>
        <View style={[event.body, pad]}>
          <View style={event.head}>
            <View style={event.community}>
              <Mark size="map" />
              <Line variant="small" width="46%" />
            </View>
            <Line variant="headline" width="82%" large={2} />
          </View>
          <View style={event.card}>
            <View style={[scene.scene, { width: wide, height: SCENE }]}>
              <BuildingAt at={eventIconAt(wide)} />
            </View>
            <View style={event.rows}>
              {(['72%', '58%', '64%'] as const).map((words, i) => (
                <View key={words} style={[parts.infoRow, i > 0 ? parts.divider : null]}>
                  <IconPlace size="small" />
                  <Line width={words} large={2} />
                </View>
              ))}
            </View>
          </View>
          <Line lines={2} large={4} />
          <View style={event.who}>
            <Heading level="section">Who is going</Heading>
            <View style={event.faces}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={i > 0 ? event.faceOverlap : null}>
                  <Round size={event.face.width} />
                </View>
              ))}
              <View style={[event.flex, event.facesLine]}>
                <Line variant="small" width="62%" />
              </View>
            </View>
            <View style={large ? event.nameStack : event.nameRow}>
              <Line variant="label" lines={2} large={3} style={large ? null : event.flex} />
              <View style={event.showName}>
                <Line variant="small" width={98} />
              </View>
            </View>
          </View>
          <View style={event.action}>
            <ButtonPlace words={52} />
            <Line variant="small" width="88%" large={2} style={{ alignSelf: 'center' }} />
          </View>
        </View>
      </Page>
    </Outline>
  );
}
