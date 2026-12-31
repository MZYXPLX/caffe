import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { screenGutter, tapTarget } from '../../theme';
import { styles as frame, underBar } from '../communities/EventFrame';
import { styles as page } from '../communities/EventPageView';
import { EventStreet, eventStreetAt } from '../communities/EventStreet';
import { styles as parts } from '../communities/parts';
import { Heading } from '../ui';
import { useLargeText } from '../ui/textScale';
import { ButtonPlace, IconPlace, Line, Mark, Outline, Page, Round } from './parts';

/**
 * An event's page (12.6) under its real bar, with the button's place at the bottom. The street has no café
 * on it yet: whether the person may know which one it is comes with the answer.
 */
export function EventOutline() {
  const large = useLargeText();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const wide = width - 2 * screenGutter(width);
  return (
    <Outline name="the event" fill>
      <Page>
        <View style={[frame.body, pad]}>
          <View style={frame.head}>
            <View style={frame.community}>
              <Mark size="map" />
              <Line variant="small" width={150} />
            </View>
            <Line variant="cafeName" width="82%" large={2} />
          </View>
          <View style={frame.card}>
            <View style={{ height: eventStreetAt(wide, 'card', true).height }}>
              <EventStreet cafe={null} community={null} size="card" width={wide} />
            </View>
            <View style={frame.rows}>
              {(['72%', '58%', '64%'] as const).map((words, i) => (
                <View key={words} style={[parts.infoRow, i > 0 ? parts.divider : null]}>
                  <IconPlace size="small" />
                  <Line width={words} large={2} />
                </View>
              ))}
            </View>
          </View>
          <Line lines={3} large={5} />
          {/* What the café gives at tonight's event. */}
          <View style={page.perk}>
            <Round size={20} on="inner" />
            <Line variant="small" lines={3} large={5} style={page.flex} />
          </View>
          <View style={page.who}>
            <Heading level="section">Who is going</Heading>
            <View style={page.faces}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={i > 0 ? page.faceOverlap : null}>
                  <Round size={page.face.width} />
                </View>
              ))}
              <View style={[page.flex, page.facesLine]}>
                <Line variant="small" width="62%" />
              </View>
            </View>
            <View style={large ? page.nameStack : page.nameRow}>
              <Line
                variant="label"
                lines={2}
                large={3}
                style={large ? { alignSelf: 'stretch' } : page.flex}
              />
              <View style={page.showName}>
                <Line variant="small" width={98} />
              </View>
            </View>
          </View>
          {/* Room for "Report this event": most of it is under the bar. */}
          <View style={frame.room} />
          <View style={{ height: tapTarget.regular }} />
        </View>
      </Page>
      <View style={[frame.bar, pad, { paddingBottom: underBar(bottom) }]}>
        <ButtonPlace words={52} />
      </View>
    </Outline>
  );
}
