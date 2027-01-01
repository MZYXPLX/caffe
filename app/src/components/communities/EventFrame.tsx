// What every state of an event's page shares (12.6, 12.12, 12.13, 12.25, 12.26): the bar with Close and
// Share, the event under its community, the café on its street, and what stays at the bottom while the page
// scrolls (3.7).
import { Calendar, MapPin, Users } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import type { EventCard } from '../../data';
import type { CafeTone } from '../../lib/cafeIcon';
import type { SceneCafe } from '../home/HomeScene';
import { ScreenScroll } from '../ScreenScroll';
import { CommunityMark, Heading, PressableScale, Text, useQuietDots, useWholeParts } from '../ui';
import { EventStreet, eventStreetAt } from './EventStreet';
import { InfoRow, LinkLine, ScreenTop } from './parts';

/** How much stays free under what the bottom bar says: the phone's own bar, and some room. */
export const underBar = (inset: number) => Math.max(inset + space[4], space[8]);

export function EventFrame({
  children,
  end,
  bar,
  onClose,
  onShare,
  onReport,
}: {
  children: ReactNode;
  /** The last lines of the page, at its foot also where the page is short. */
  end?: ReactNode;
  /** Stays in place. Left out where there is nothing to do and nothing to say. */
  bar?: ReactNode;
  onClose: () => void;
  onShare: () => void;
  onReport: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <View style={styles.screen}>
      <ScreenScroll
        testID="event-page"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: bar ? space[5] : underBar(insets.bottom) },
        ]}
      >
        <ScreenTop close onBack={onClose} onShare={onShare} />
        <View style={[styles.body, pad]}>
          {children}
          <View style={styles.room} />
          <View style={styles.end}>
            {end}
            <LinkLine label="Report this event" onPress={onReport} centred testID="report-event" />
          </View>
        </View>
      </ScreenScroll>
      {bar ? (
        <View
          style={[styles.bar, pad, { paddingBottom: underBar(insets.bottom) }]}
          testID="event-bar"
        >
          {bar}
        </View>
      ) : null}
    </View>
  );
}

/** Whose event it is, and what it is. */
export function EventHead({
  event: { community, title },
  onCommunity,
}: {
  event: Pick<EventCard, 'community' | 'title'>;
  onCommunity: () => void;
}) {
  const whole = useWholeParts('small', 50);
  const { quiet, onTextLayout } = useQuietDots({ variant: 'small' });
  return (
    <View style={styles.head}>
      <PressableScale
        accessibilityRole="link"
        accessibilityLabel={`${community.name}, ${community.kind}`}
        onPress={onCommunity}
        style={styles.community}
        testID="event-community"
      >
        <CommunityMark id={community.id} name={community.name} size="map" />
        <Text variant="small" onTextLayout={onTextLayout} style={styles.shrink}>
          <Text variant="small" weight="semibold">
            {community.name}
          </Text>
          <Text variant="small" color="textMuted">
            {quiet(` · ${whole(community.kind)}`)}
          </Text>
        </Text>
      </PressableScale>
      <Heading level="cafeName" accessibilityRole="header">
        {title}
      </Heading>
    </View>
  );
}

/** The café on its street, or the empty street, over when, where and how many. */
export function EventFacts({
  community,
  cafe,
  tone,
  when,
  where,
  onCafe,
  places,
}: {
  community: EventCard['community'];
  /** Null for somebody who may not know it. */
  cafe: SceneCafe | null;
  tone?: CafeTone;
  when: string;
  where: string;
  onCafe?: () => void;
  places?: string | null;
}) {
  const { width } = useWindowDimensions();
  const wide = width - 2 * screenGutter(width);
  const place = <InfoRow icon={MapPin} text={where} divider />;
  return (
    <View style={styles.card}>
      <View style={{ height: eventStreetAt(wide, 'card', cafe !== null).height }}>
        <EventStreet cafe={cafe} tone={tone} community={community} size="card" width={wide} />
      </View>
      <View style={styles.rows}>
        <InfoRow icon={Calendar} text={when} />
        {onCafe ? (
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={where}
            onPress={onCafe}
            testID="event-cafe"
          >
            {place}
          </PressableScale>
        ) : (
          place
        )}
        {places ? <InfoRow icon={Users} text={places} divider /> : null}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
  },
  body: {
    flexGrow: 1,
    gap: space[5],
  },
  room: {
    flexGrow: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  head: {
    gap: space[1],
  },
  community: {
    minHeight: tapTarget.regular,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  rows: {
    paddingTop: space[1],
    paddingBottom: space[2],
    paddingHorizontal: space[4],
  },
  end: {
    gap: 10,
  },
  bar: {
    paddingTop: space[3],
    gap: 10,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
});
