// A person page as others see it (7.12 to 7.16, 7.22, 7.31, 7.32): the main photo with the name on
// a flat band, their prompts, the communities they show, three facts and more photos. A part with
// nothing in it is left out. The two chips of the season are status only and cannot be tapped.
import { ChevronRight, CircleCheck, MapPin } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { OpenPage, PagePhoto } from '../../data';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { PHOTO_SHAPE } from '../../lib/photoCrop';
import {
  borderWidth,
  colors,
  communityMarkSize,
  photoBand,
  radii,
  space,
  tapTarget,
} from '../../theme';
import { CommunityMark, Heading, Icon, PressableScale, Text, useLargeText } from '../ui';
import { Facts, firstNameOf, MorePhoto, PhotoFill, PromptCard } from './parts';

/** How long the line under the tick stays (7.16). */
export const TICK_LINE_MS = 4000;
/** The photo always shows this much above the band. */
const PHOTO_ABOVE = 160;

/** Whether the tick's line shows. A touch anywhere takes it away, and so do four seconds. */
export function useTickLine(start = false) {
  const [open, setOpen] = useState(start);
  // The touch that lands on the tick has already closed the line: the tap must not open it again.
  const closed = useRef(false);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setOpen(false), TICK_LINE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return {
    open,
    onTouch: () => {
      closed.current = open;
      if (open) setOpen(false);
    },
    onTick: () => {
      if (!closed.current) setOpen((now) => !now);
      closed.current = false;
    },
  };
}
export type TickLine = ReturnType<typeof useTickLine>;

/** The name in full, the tick straight after its last word. It wraps and is never cut. */
function FullName({ name, tick }: { name: string; tick?: () => void }) {
  if (!tick) return <Heading level="cafeName">{name}</Heading>;
  const words = name.trim().split(/\s+/);
  const last = words.pop() ?? '';
  return (
    <View style={styles.name}>
      {words.map((word, i) => (
        <Heading
          key={i}
          level="cafeName"
          accessibilityLabel={i === 0 ? name : undefined}
          importantForAccessibility={i === 0 ? 'yes' : 'no'}
          accessibilityElementsHidden={i > 0}
        >
          {word}
        </Heading>
      ))}
      <View style={styles.lastWord}>
        <Heading
          level="cafeName"
          style={styles.shrink}
          importantForAccessibility={words.length ? 'no' : 'yes'}
          accessibilityElementsHidden={words.length > 0}
        >
          {last}
        </Heading>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scanned at a café"
          onPress={tick}
          style={styles.tick}
          testID="page-tick"
        >
          <Icon icon={CircleCheck} />
        </Pressable>
      </View>
    </View>
  );
}

function SeasonChips({ season, city }: { season: OpenPage['season']; city: string | null }) {
  if (!season) return null;
  const xp = `${season.xp.toLocaleString('en-GB')} XP`;
  const rank =
    season.rank === null ? 'Not ranked yet' : `#${season.rank}${city ? ` in ${city}` : ''}`;
  return (
    <View
      accessible
      accessibilityLabel={`${xp} this season, rank: ${rank}`}
      style={styles.chips}
      testID="page-season"
    >
      {[xp, rank].map((words) => (
        <View key={words} style={styles.chip}>
          <Text variant="label" weight="semibold" color="cyan" tabular>
            {words}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The main photo, or the initials in its shape, with what stands on the band. */
function MainPhoto({
  photo,
  initials,
  children,
}: {
  photo: PagePhoto | undefined;
  initials: string;
  children: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const [band, setBand] = useState(0);
  const large = useLargeText();
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.main,
        photo ? null : styles.noPhoto,
        width === 0
          ? { aspectRatio: PHOTO_SHAPE }
          : // The band grows upward over the photo, and the card grows with it.
            { minHeight: Math.max(width / PHOTO_SHAPE, band + PHOTO_ABOVE) },
        { paddingBottom: band },
      ]}
      testID="page-photo"
    >
      {photo ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={photo.uri ? 'Main photo' : 'Main photo, placeholder'}
          style={photo.uri ? StyleSheet.absoluteFill : null}
        >
          <PhotoFill photo={photo} words="Main photo" />
        </View>
      ) : (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {/* A drawing in place of a photo: it does not grow with the text setting. */}
          <Text variant="headline" allowFontScaling={false} style={styles.initials}>
            {initials}
          </Text>
        </View>
      )}
      <View
        style={[styles.band, large ? styles.bandLarge : null]}
        onLayout={(e) => setBand(e.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </View>
  );
}

export function PrivatePhoto({ name, initials }: { name: string; initials: string }) {
  return (
    <MainPhoto photo={undefined} initials={initials}>
      <FullName name={name} />
    </MainPhoto>
  );
}

export function PersonPageView({
  page,
  tick,
  onCommunity,
  afterPhoto,
}: {
  page: OpenPage;
  tick: TickLine;
  onCommunity: (id: string) => void;
  /** Under the main photo: what is left to add to your own page (7.27). */
  afterPhoto?: ReactNode;
}) {
  const [main, ...more] = page.photos;
  const [first, second, third] = page.prompts;
  const count = page.photos.length;
  const photo = (i: number) => {
    const found = more[i];
    return found ? (
      <MorePhoto key={found.id} photo={found} words={`Photo ${i + 2} of ${count}`} />
    ) : null;
  };
  return (
    <>
      <MainPhoto photo={main} initials={page.initials}>
        <FullName name={page.name} tick={page.scanned ? tick.onTick : undefined} />
        {tick.open ? (
          <View style={styles.tickLine} accessibilityLiveRegion="polite" testID="tick-line">
            <Text variant="small">
              {`A barista has scanned ${firstNameOf(page.name)} at a partner café`}
            </Text>
          </View>
        ) : null}
        {page.area ? (
          <View style={styles.area}>
            <Icon icon={MapPin} size="small" />
            <Text variant="small" style={styles.shrink}>
              {[page.area, page.city].filter(Boolean).join(', ')}
            </Text>
          </View>
        ) : null}
        {LEADERBOARD_SHOWN ? <SeasonChips season={page.season} city={page.city} /> : null}
      </MainPhoto>
      {afterPhoto}
      {first ? <PromptCard prompt={first} /> : null}
      {page.shared.length > 0 ? (
        <View style={styles.shared} testID="page-shared" accessible>
          <CommunityMark id={page.shared[0]!.id} name={page.shared[0]!.name} size="map" />
          <Text weight="semibold" style={styles.flex}>
            {`You are both in ${listOf(page.shared.map((c) => c.name))}`}
          </Text>
        </View>
      ) : null}
      {page.communities.length > 0 ? (
        <View style={styles.section}>
          <Heading level="section">Communities</Heading>
          <View style={styles.rows}>
            {page.communities.map((c, i) => (
              <PressableScale
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`${c.name}, ${c.kind}`}
                onPress={() => onCommunity(c.id)}
                style={[styles.community, i > 0 ? styles.divider : null]}
                testID={`page-community-${c.id}`}
              >
                <CommunityMark id={c.id} name={c.name} size="list" />
                <View style={styles.flex}>
                  <Text weight="semibold">{c.name}</Text>
                  <Text variant="label" color="textMuted">
                    {c.kind}
                  </Text>
                </View>
                <Icon icon={ChevronRight} size="inline" color="textMuted" />
              </PressableScale>
            ))}
          </View>
        </View>
      ) : null}
      <Facts page={page} />
      {photo(0)}
      {second ? <PromptCard prompt={second} /> : null}
      {photo(1)}
      {photo(2)}
      {third ? <PromptCard prompt={third} /> : null}
      {photo(3)}
      {photo(4)}
    </>
  );
}

/** "Margin Notes", "Margin Notes and Open Verse", "A, B and C". */
const listOf = (names: string[]): string =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  main: {
    width: '100%',
    borderRadius: radii.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  noPhoto: { backgroundColor: colors.surface },
  initials: { fontSize: 72, lineHeight: 88 },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: space[4],
    paddingBottom: space[4],
    gap: 6,
    backgroundColor: photoBand,
  },
  bandLarge: { gap: space[2] },
  // A space of the name's own size between its words.
  name: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[2] },
  lastWord: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center' },
  tick: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    marginVertical: -space[2],
    marginLeft: -2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickLine: {
    alignSelf: 'flex-start',
    marginTop: 2,
    marginBottom: space[1],
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  area: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chips: {
    marginTop: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  chip: {
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  shared: {
    minHeight: communityMarkSize.map + space[3] * 2,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  section: { gap: space[3] },
  rows: {
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  community: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
