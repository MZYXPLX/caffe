// A person's page (7.12 to 7.16, 7.18, 7.22, 7.31, 7.32): the big polaroid with who they are on it, their
// prompts, Coffee and Activities beside their piles of photos, and the communities they show. A part with
// nothing in it is left out. Your own page is this one too, with the parts only you see (`own`).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { PAGE_LIMITS, type OpenPage, type PagePrompt, type PhotoPile } from '../../data';
import { drawnSize } from '../../lib/androidTextSize';
import { borderWidth, colors, radii, screenGutter, space, tapTarget, typeScale } from '../../theme';
import { CommunityMark, Heading, PressableScale, Text } from '../ui';
import { LARGE_TEXT, useTextScale } from '../ui/textScale';
import { BigPrint, useBigPrint } from './BigPrint';
import { firstNameOf } from './parts';
import {
  PolaroidPile,
  photoInPile,
  usePile,
  type PileFrame,
  type PileName,
  type PileSpot,
} from './PolaroidPile';
import { PhotoViewer } from './PhotoViewer';

/** How long the line under the tick stays (7.16). */
export const TICK_LINE_MS = 4000;

export const PILES: readonly { key: PhotoPile; name: PileName; side: 1 | -1 }[] = [
  { key: 'coffee', name: 'Coffee', side: 1 },
  { key: 'activities', name: 'Activities', side: -1 },
];

/** Whether the tick's line shows. A touch anywhere takes it away, and so do four seconds. */
export function useTickLine(start = false) {
  const [open, setOpen] = useState(start);
  // On a board it stays until a touch: there is time to look at it.
  const stays = useRef(start);
  // The touch that lands on the tick has already closed the line: the tap must not open it again.
  const closed = useRef(false);
  useEffect(() => {
    if (!open || stays.current) return;
    const timer = setTimeout(() => setOpen(false), TICK_LINE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return {
    open,
    onTouch: () => {
      closed.current = open;
      stays.current = false;
      if (open) setOpen(false);
    },
    onTick: () => {
      if (!closed.current) setOpen((now) => !now);
      closed.current = false;
    },
  };
}
export type TickLine = ReturnType<typeof useTickLine>;

/** A private page (7.18): the initials and the name on the polaroid, and `children` under it. */
export function PrivatePage({
  name,
  initials,
  children,
}: {
  name: string;
  initials: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.page}>
      <BigPrint fit={useBigPrint(name)} picture={null} initials={initials} name={name} />
      {children}
    </View>
  );
}

/** What the tick means, once it is tapped (7.16). */
const TickMeans = ({ name }: { name: string }) => (
  <View style={styles.tickLine} accessibilityLiveRegion="polite" testID="tick-line">
    <Text variant="small">{tickMeans(name)}</Text>
  </View>
);
const tickMeans = (name: string) => `A barista has scanned ${firstNameOf(name)} at a café`;
/** About how high it is: as many lines as its words take in this room. */
const tickLineHeight = (name: string, room: number, scale: number) =>
  Math.ceil((tickMeans(name).length * 6.6 * scale) / (room - 2 * space[3])) *
    drawnSize(typeScale.small.lineHeight, scale) +
  2 * space[2];

/** What a person says to one prompt. The question small, the answer large. */
function Prompt({ prompt }: { prompt: PagePrompt }) {
  return (
    <View
      accessible
      accessibilityLabel={`${prompt.prompt}: ${prompt.answer}`}
      style={styles.prompt}
      testID={`page-prompt-${prompt.key}`}
    >
      <Text variant="small" color="textMuted">
        {prompt.prompt}
      </Text>
      <Text variant="pageAnswer">{prompt.answer}</Text>
    </View>
  );
}

type Count = { value: number; one: string; many: string; note: string | null };
const words = ({ value, one, many }: Count) => (value === 1 ? one : many);
const digits = (value: number) => value.toLocaleString('en-GB');

function BigNumber({ count }: { count: Count }) {
  return (
    <View
      accessible
      accessibilityLabel={[`${digits(count.value)} ${words(count)}`, count.note]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.number}>
        <Text variant="pageNumber" accessibilityRole="none">
          {digits(count.value)}
        </Text>
        <Text>{words(count)}</Text>
      </View>
      {count.note ? (
        <Text variant="small" color="textMuted">
          {count.note}
        </Text>
      ) : null}
    </View>
  );
}

/** About how wide the numbers are, so that the pile beside them takes the rest. */
function numbersWidth(counts: readonly Count[], scale: number): number {
  const wide = counts.flatMap((count) => [
    digits(count.value).length * 27 + 7 + words(count).length * 7.4,
    (count.note?.length ?? 0) * 6.4,
  ]);
  return Math.ceil(Math.max(108, ...wide) * scale);
}
/** Beside the numbers a pile this narrow says nothing any more: it goes under them. */
const LEAST_PILE = 176;
const BESIDE = space[2];

/** How wide the pile is, and whether it stands under the numbers instead of beside them. */
export function usePileRoom(counts: readonly Count[]) {
  const { width: screen } = useWindowDimensions();
  const scale = useTextScale();
  const room = screen - screenGutter(screen) - numbersWidth(counts, scale) - BESIDE;
  const under = scale >= LARGE_TEXT || room < LEAST_PILE;
  return {
    under,
    photo: under ? Math.round(Math.min(screen * 0.655, 300)) : photoInPile(Math.min(300, room)),
  };
}

/** Coffee or Activities: the numbers, and the pile beside them, or under them with large text (7.32). */
function Part({
  title,
  counts,
  side,
  pile,
}: {
  title: PileName;
  counts: readonly Count[];
  side: 1 | -1;
  /** Null: no photo to show. */
  pile: ((width: number) => ReactNode) | null;
}) {
  const edge = screenGutter(useWindowDimensions().width);
  const { under, photo } = usePileRoom(counts);
  const numbers = counts.map((count) => <BigNumber key={count.many} count={count} />);
  if (!pile) {
    return (
      <View style={styles.alone}>
        <Heading level="section">{title}</Heading>
        <View style={styles.apart}>{numbers}</View>
      </View>
    );
  }
  if (under) {
    return (
      <View style={styles.under}>
        <Heading level="section">{title}</Heading>
        {numbers}
        <View style={[styles.middle, { marginHorizontal: -edge }]}>{pile(photo)}</View>
      </View>
    );
  }
  const column = (
    <View style={styles.numbers}>
      <Heading level="section">{title}</Heading>
      {numbers}
    </View>
  );
  // The pile reaches to the edge of the screen, on its own side.
  return (
    <View style={[styles.beside, side === 1 ? { marginRight: -edge } : { marginLeft: -edge }]}>
      {side === 1 ? column : null}
      {pile(photo)}
      {side === -1 ? column : null}
    </View>
  );
}

const eventsOf = (count: number) => `${digits(count)} ${count === 1 ? 'event' : 'events'}`;

/** A community they show: its mark, and how many of its events they went to. */
function CommunityRow({
  community,
  both,
  onPress,
}: {
  community: OpenPage['communities'][number];
  /** You are in it too, and both of you show your names there. */
  both: boolean;
  onPress: () => void;
}) {
  const large = useTextScale() >= LARGE_TEXT;
  const kind = both ? `${community.kind}. You are in it too` : community.kind;
  const events = community.events > 0 ? eventsOf(community.events) : null;
  const went = events ? (
    <Text variant="small" tabular>
      {events}
    </Text>
  ) : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[community.name, kind, events].filter(Boolean).join('. ')}
      onPress={onPress}
      style={[styles.community, large ? styles.communityLarge : null]}
      testID={`page-community-${community.id}`}
    >
      <CommunityMark id={community.id} name={community.name} size="card" />
      <View style={styles.flex}>
        <Text weight="semibold">{community.name}</Text>
        <Text variant="small" color="textMuted">
          {kind}
        </Text>
        {large ? went : null}
      </View>
      {large ? null : went}
    </PressableScale>
  );
}

/** The parts of your own page that only you see (7.22, 7.27). */
export type OwnParts = {
  /** Under the name: your friends, and what is left to add. */
  underName: ReactNode;
  /** At the foot: the reward that is nearest. */
  foot: ReactNode;
  /** A black frame was tapped. */
  onAdd: (pile: PhotoPile) => void;
};

export function PersonPageView({
  page,
  tick,
  onCommunity,
  onReport,
  own,
  stays = 0,
  photoOpen = false,
}: {
  page: OpenPage;
  tick: TickLine;
  onCommunity: (id: string) => void;
  /** Report an opened photo: on somebody else's page only. */
  onReport?: (photoId: string) => void;
  own?: OwnParts;
  /** How high what stays at the bottom of the screen is: the name shows over it at once. */
  stays?: number;
  /** Boards: start with the first Coffee photo opened (7.34). */
  photoOpen?: boolean;
}) {
  const scale = useTextScale();
  const [first, second, third] = page.prompts;
  const { coffee, activities } = page;
  const ran = (count: number) => (count > 0 ? `hosted ${digits(count)} of them` : null);
  const { width: screen, height: high } = useWindowDimensions();
  const print = useBigPrint(page.name, Boolean(page.scanned), stays);
  // Under the polaroid, or over the foot of its photo where the screen ends before that.
  const under = print.showsUnder(
    tickLineHeight(page.name, screen - 2 * screenGutter(screen), scale),
  );
  const means = tick.open ? <TickMeans name={page.name} /> : null;
  /** `covers`: it lies over the small pile, which is not drawn then. */
  const [opened, setOpened] = useState<{ key: PhotoPile; from: PileSpot; covers?: boolean } | null>(
    photoOpen ? { key: 'coffee', from: { x: screen * 0.7, y: high / 2, width: screen / 2 } } : null,
  );
  // Both stay the same: the viewer's drag is made from them.
  const covers = useCallback(
    (covers: boolean) => setOpened((now) => now && { ...now, covers }),
    [],
  );
  const closed = useCallback(() => setOpened(null), []);
  const both = new Set(page.you ? [] : page.shared.map((c) => c.id));

  const framesOf = (key: PhotoPile): PileFrame[] => {
    const photos = page.photos.filter((photo) => photo.pile === key).slice(0, PAGE_LIMITS.pile);
    const empty = own ? PAGE_LIMITS.pile - photos.length : 0;
    return [
      ...photos.map((photo) => ({ key: photo.id, photo })),
      ...Array.from({ length: empty }, (_, i) => ({
        key: `empty-${photos.length + i + 1}`,
        photo: null,
      })),
    ];
  };
  const frames = { coffee: framesOf('coffee'), activities: framesOf('activities') };
  const piles = {
    coffee: usePile(frames.coffee.length),
    activities: usePile(frames.activities.length),
  };
  const pileOf = (key: PhotoPile) => {
    const { name, side } = PILES.find((pile) => pile.key === key)!;
    if (frames[key].length === 0) return null;
    return function draw(width: number) {
      return (
        <PolaroidPile
          pile={piles[key]}
          frames={frames[key]}
          name={name}
          side={side}
          width={width}
          hidden={opened?.key === key && Boolean(opened.covers)}
          onOpen={(from) => setOpened({ key, from })}
          onAdd={own ? () => own.onAdd(key) : undefined}
        />
      );
    };
  };
  const shown = opened ? PILES.find((pile) => pile.key === opened.key)! : null;

  return (
    <View style={styles.page}>
      <BigPrint
        fit={print}
        picture={page.picture}
        initials={page.initials}
        name={page.name}
        tick={page.scanned ? tick.onTick : undefined}
        from={page}
        note={under ? null : means}
      />
      {(under && means) || own || first ? (
        <View style={styles.first}>
          {under ? means : null}
          {own?.underName}
          {first ? <Prompt prompt={first} /> : null}
        </View>
      ) : null}

      <View style={styles.rule} />
      <View style={styles.part}>
        <Part
          title="Coffee"
          side={1}
          counts={[
            { value: coffee.visits, one: 'visit', many: 'visits', note: null },
            {
              value: coffee.cafes,
              one: 'café',
              many: 'cafés',
              note:
                coffee.newThisMonth > 0 ? `${digits(coffee.newThisMonth)} new this month` : null,
            },
          ]}
          pile={pileOf('coffee')}
        />
        {second ? <Prompt prompt={second} /> : null}
      </View>

      <View style={styles.rule} />
      <View style={styles.part}>
        <Part
          title="Activities"
          side={-1}
          counts={[
            {
              value: activities.events,
              one: 'event',
              many: 'events',
              note: ran(activities.eventsHosted),
            },
            {
              value: activities.hangouts,
              one: 'hangout',
              many: 'hangouts',
              note: ran(activities.hangoutsHosted),
            },
          ]}
          pile={pileOf('activities')}
        />
        {page.communities.length > 0 ? (
          <View style={styles.communities} testID="page-communities">
            {page.communities.map((community) => (
              <CommunityRow
                key={community.id}
                community={community}
                both={both.has(community.id)}
                onPress={() => onCommunity(community.id)}
              />
            ))}
          </View>
        ) : null}
        {third ? <Prompt prompt={third} /> : null}
      </View>
      {own?.foot ? (
        <>
          <View style={styles.rule} />
          {own.foot}
        </>
      ) : null}

      {opened && shown ? (
        <PhotoViewer
          pile={piles[shown.key]}
          frames={frames[shown.key]}
          name={shown.name}
          side={shown.side}
          from={opened.from}
          onCovers={covers}
          onClosed={closed}
          onReport={
            onReport
              ? (photoId) => {
                  // Closed first: the report comes over the page, and Back leads to the page.
                  setOpened(null);
                  onReport(photoId);
                }
              : undefined
          }
          onAdd={
            own
              ? () => {
                  setOpened(null);
                  own.onAdd(shown.key);
                }
              : undefined
          }
        />
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  page: { gap: space[8] },
  first: { gap: space[5] },
  tickLine: {
    alignSelf: 'flex-start',
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  prompt: { gap: 2 },
  rule: { height: borderWidth.hairline, backgroundColor: colors.line },
  part: { gap: space[6] },
  beside: { flexDirection: 'row', alignItems: 'center', gap: BESIDE },
  numbers: { flex: 1, minWidth: 0, gap: space[3] },
  under: { gap: space[6] },
  middle: { alignItems: 'center' },
  alone: { gap: space[2] },
  apart: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 44, rowGap: space[2] },
  number: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 7 },
  communities: { gap: 14 },
  community: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  communityLarge: { alignItems: 'flex-start' },
});
