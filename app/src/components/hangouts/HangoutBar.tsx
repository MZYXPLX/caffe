// The place and the time of a hangout, fixed over its chat (21.14, 21.39): the café as the map draws it,
// and Route for whoever still has to get there. With large text it is one row, the place alone, that opens
// the hangout, so that the messages and the field keep room. One that was on and is over has no place any more: the line
// then says how long the chat stays open.
import { Clock, MapPin } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { dataNow, type HangoutCafe, type HangoutPage } from '../../data';
import { hangoutArea } from '../../lib/hangouts';
import { borderWidth, colors, screenGutter, space, tapTarget } from '../../theme';
import { asOfText } from '../states';
import { CafeIcon, Icon, PressableScale, Text, useLargeText } from '../ui';
import { chatCloses, useHangoutCafe, whenText } from './onNow';
import { RowAction } from './parts';

/** As wide as on the board. */
const CAFE = 52;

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
  const over = page.status === 'over';
  const place = over ? null : page.place;
  const { cafe, tone, closed } = useHangoutCafe(place ?? undefined);
  const now = dataNow();
  const old = asOf === undefined || over ? null : `As of ${asOfText(asOf, now)}`;
  const closes = chatCloses(page.startsAt, now);
  const when = over ? closes && `The chat stays open until ${closes}` : whenText(page, now);
  const where = over
    ? 'This hangout is over'
    : place?.kind === 'cafe'
      ? `${place.cafe.name}, ${place.cafe.area || hangoutArea(page)}`
      : place && `${place.name}, ${hangoutArea(page)}`;
  // Who started one that is on is there already.
  const route =
    place?.kind === 'cafe' && !(page.now && page.mine === 'starter') ? place.cafe : null;
  const [first, second] = where ? [where, [when, old]] : [when, [old]];
  return (
    <View style={[styles.bar, { marginHorizontal: screenGutter(width) }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={[where, when, old, 'Open the hangout'].filter(Boolean).join(', ')}
        onPress={onOpen}
        style={styles.words}
        testID="chat-hangout"
      >
        {large ? null : cafe ? (
          <CafeIcon cafe={cafe} width={CAFE} tone={tone} closed={closed} />
        ) : (
          <Icon icon={over ? Clock : MapPin} size="inline" />
        )}
        <View style={styles.flex}>
          <Text weight="semibold" numberOfLines={large ? 1 : 2}>
            {large && !over && place
              ? place.kind === 'cafe'
                ? place.cafe.name
                : place.name
              : first}
          </Text>
          {large && !over ? null : (
            <Text variant="small" color="textMuted" tabular numberOfLines={2}>
              {second.filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>
      </PressableScale>
      {route ? (
        <RowAction
          label="Route"
          spoken={`Route to ${route.name} in Google Maps`}
          onPress={() => onRoute(route)}
          testID="chat-route"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  words: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular,
    paddingTop: space[2],
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  flex: { flex: 1, minWidth: 0 },
});
