// The place and the time of a hangout, fixed over its chat (21.14), with Route for a partner café.
// With large text it is one row that opens the hangout, so that the messages and the field keep room.
import { ChevronRight, MapPin, Navigation } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { dataNow, type HangoutCafe, type HangoutPage } from '../../data';
import { hangoutWhen } from '../../lib/hangouts';
import { borderWidth, colors, screenGutter, space, tapTarget } from '../../theme';
import { TopIcon } from '../people/parts';
import { asOfText } from '../states';
import { Icon, PressableScale, Text, useLargeText } from '../ui';

export function HangoutBar({
  page,
  asOf,
  onOpen,
  onRoute,
}: {
  page: HangoutPage;
  /** It may be old: when it was read. */
  asOf?: number;
  onOpen: () => void;
  onRoute: (cafe: HangoutCafe) => void;
}) {
  const large = useLargeText();
  const { width } = useWindowDimensions();
  const { place, status } = page;
  if (status === 'cancelled' || status === 'over') return null;
  const now = dataNow();
  const when = hangoutWhen(page, now);
  const where = place && (place.kind === 'cafe' ? place.cafe.name : place.name);
  const old = asOf === undefined ? null : `As of ${asOfText(asOf, now)}`;
  return (
    <View style={[styles.bar, { paddingLeft: screenGutter(width) }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={[where, when, old, 'Open the hangout'].filter(Boolean).join(', ')}
        onPress={onOpen}
        style={styles.words}
        testID="chat-hangout"
      >
        <Icon icon={MapPin} size="small" />
        <View style={styles.flex}>
          <Text variant="small" weight="semibold" numberOfLines={large ? 1 : 2}>
            {large ? 'Where and when' : (where ?? when)}
          </Text>
          {large ? null : (
            <Text variant="label" color="textMuted" tabular numberOfLines={1}>
              {[where ? when : null, old].filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>
        <Icon icon={ChevronRight} size="inline" color="textMuted" />
      </PressableScale>
      {place?.kind === 'cafe' ? (
        <TopIcon
          icon={Navigation}
          label={`Route to ${place.cafe.name} in Google Maps`}
          onPress={() => onRoute(place.cafe)}
          testID="chat-route"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingRight: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
  },
  words: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  flex: { flex: 1, minWidth: 0 },
});
