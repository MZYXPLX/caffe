// The next event the customer goes to or hosts, with the community's own mark. Communities have no
// accent colour.
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { HomeEvent } from '../../data';
import { startsText } from '../../lib/dates';
import { space } from '../../theme';
import { shortWhen } from '../communities/format';
import { CommunityMark, Icon, Text } from '../ui';
import { CardLink, HomeSection } from './shared';

export function EventSection({
  event,
  now,
  onOpen,
}: {
  event: HomeEvent;
  now: Date;
  onOpen: () => void;
}) {
  const day = new Date(event.startsAt);
  const when = event.dayOnly ? shortWhen(day, now, true) : startsText(day, now);
  const where = event.verification ? 'Verify to see where' : event.cafe.shortName;
  // "9 pm" never breaks across two lines.
  const whenShown = when.replace(/ (?=[ap]m$)/, '\u00a0');
  return (
    <HomeSection title="Your next event">
      <CardLink
        label={`${event.title}, ${event.community.name}, ${event.dayOnly ? where : `at ${event.cafe.name}`}, ${when}`}
        onPress={onOpen}
        style={styles.row}
        testID="home-event"
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <CommunityMark id={event.community.id} name={event.community.name} size="card" />
        </View>
        <View style={styles.words}>
          <Text weight="semibold">{event.title}</Text>
          <Text variant="small" color="textMuted" tabular>
            {`${event.community.name} · ${where} · ${whenShown}`}
          </Text>
        </View>
        <Icon icon={ChevronRight} size="inline" color="textMuted" />
      </CardLink>
    </HomeSection>
  );
}

export const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    paddingVertical: space[3],
    paddingRight: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
