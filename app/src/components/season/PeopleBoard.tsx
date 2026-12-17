// 11.1 Leaderboard, people: the top three, a gap line, then the people around you with your own
// row edged in cyan, and the days left. You always see yourself, wherever you are; someone who
// hides from boards is "A Commotion member" to everyone else.
import { StyleSheet, View } from 'react-native';

import type { BoardPlace, SeasonPeople } from '../../data';
import { daysLeftText, dayMonth } from '../../lib/dates';
import { borderWidth, colors, radii, space } from '../../theme';
import { LeaderboardRow, PressableScale, Text } from '../ui';
import { HIDDEN_MEMBER } from '../ui/LeaderboardRow';
import { useLargeText } from '../ui/textScale';
import { Initials, PageTitle, xpText } from './parts';

export const XP_FOOTNOTE =
  'XP comes from coffees at partner cafés and from challenges. It shows your standing only and is never spent.';

/** "Lahore · ends 31 Dec · 14 days left". */
export function seasonLine(people: Pick<SeasonPeople, 'city' | 'endsAt'>, now: Date): string {
  const end = new Date(people.endsAt);
  return `${people.city} · ends ${dayMonth(end)} · ${daysLeftText(end, now)}`;
}

export function PeopleBoard({
  people,
  now,
  onPastSeasons,
}: {
  people: SeasonPeople;
  now: Date;
  onPastSeasons: () => void;
}) {
  const large = useLargeText();
  const { you } = people;
  return (
    <>
      <View style={[styles.heading, large ? styles.headingStacked : null]}>
        <PageTitle title={`${people.month} season`} line={seasonLine(people, now)} />
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel="Past seasons"
          onPress={onPastSeasons}
          style={styles.past}
          testID="season-past"
        >
          <Text variant="small" weight="semibold">
            Past seasons
          </Text>
        </PressableScale>
      </View>

      {people.top.length ? (
        large ? (
          <View style={styles.rows} accessibilityLabel="Top three" testID="season-top">
            {people.top.map((p) => (
              <PlaceRow key={p.rank} place={p} top />
            ))}
          </View>
        ) : (
          <Podium top={people.top} />
        )
      ) : (
        <Text variant="small" color="textMuted" testID="season-empty">
          Nobody has XP yet this season. The first check-in tops the board.
        </Text>
      )}

      {people.gap > 0 || people.around.length || you?.kind === 'notYet' ? (
        <View style={styles.rows}>
          {people.gap > 0 ? <GapLine count={people.gap} /> : null}
          {people.around.map((p) => (
            <PlaceRow key={p.rank} place={p} behind={you} />
          ))}
          {you?.kind === 'notYet' ? <NotYetRow name={you.name} /> : null}
        </View>
      ) : null}

      <Text variant="label" color="textMuted">
        {XP_FOOTNOTE}
      </Text>
    </>
  );
}

/** One place under the top three, by the shared row (board 3.1). */
function PlaceRow({
  place,
  behind,
  top = false,
}: {
  place: BoardPlace;
  behind?: SeasonPeople['you'];
  top?: boolean;
}) {
  const ahead = place.you && behind?.kind === 'ranked' ? behind.ahead : null;
  return (
    <LeaderboardRow
      place={place.rank}
      name={place.name}
      xp={place.xp}
      kind={place.you ? 'you' : place.hidden ? 'hidden' : top ? 'top' : 'default'}
      behind={ahead ? `${xpText(ahead.xp)} behind #${ahead.rank}` : undefined}
      testID={place.you ? 'season-you' : `season-place-${place.rank}`}
    />
  );
}

/** No XP yet: your row asks for the first check-in (Proposed, built as written). */
function NotYetRow({ name }: { name: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${name}, you, not on the board yet. Check in once to join.`}
      style={styles.notYet}
      testID="season-you"
    >
      <View style={styles.notYetPlace} />
      <Initials name={name} size={32} lit />
      <View style={styles.who}>
        <Text variant="small" weight="semibold">
          {`${name} (you)`}
        </Text>
        <Text variant="label" color="cyan">
          Check in once to join
        </Text>
      </View>
    </View>
  );
}

/** "42 others", between two lines. */
function GapLine({ count }: { count: number }) {
  return (
    <View style={styles.gap} accessibilityLabel={`${count} others`} testID="season-gap">
      <View style={styles.gapRule} />
      <Text variant="label" color="textMuted">
        {`${count} ${count === 1 ? 'other' : 'others'}`}
      </Text>
      <View style={styles.gapRule} />
    </View>
  );
}

/** The top three side by side: second, first, third, the first raised and edged in cyan. */
function Podium({ top }: { top: BoardPlace[] }) {
  const order = [top[1], top[0], top[2]];
  return (
    <View style={styles.podium} accessibilityLabel="Top three" testID="season-top">
      {order.map((p, i) =>
        p ? (
          <View
            key={p.rank}
            accessible
            accessibilityLabel={`Number ${p.rank}, ${shownName(p)}, ${xpText(p.xp)}`}
            style={[styles.step, p.rank === 1 ? styles.first : null]}
            testID={`season-top-${p.rank}`}
          >
            <Text variant="label" weight="semibold" color="cyan" tabular>
              {`#${p.rank}`}
            </Text>
            <Initials
              name={p.name}
              size={p.rank === 1 ? 52 : 44}
              lit={p.rank === 1}
              ring={p.rank !== 1}
              hidden={p.hidden}
            />
            <Text
              variant="label"
              weight="semibold"
              color={p.hidden ? 'textMuted' : 'text'}
              style={styles.center}
            >
              {shownName(p)}
            </Text>
            <Text variant="label" color="cyan" tabular>
              {xpText(p.xp)}
            </Text>
          </View>
        ) : (
          <View key={`empty-${i}`} style={styles.emptyStep} />
        ),
      )}
    </View>
  );
}

const shownName = (p: BoardPlace) =>
  p.hidden ? HIDDEN_MEMBER : p.you ? `${p.name} (you)` : p.name;

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space[3],
  },
  headingStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  past: {
    minHeight: 48,
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  podium: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
  },
  step: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: space[2],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  first: {
    paddingTop: space[5],
    borderColor: colors.cyan,
  },
  emptyStep: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  rows: {
    gap: 6,
  },
  gap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  gapRule: {
    flex: 1,
    height: borderWidth.hairline,
    backgroundColor: colors.line,
  },
  notYet: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: 14,
    paddingVertical: space[2],
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.strong,
    borderColor: colors.cyan,
    borderRadius: radii.inner,
  },
  notYetPlace: {
    minWidth: 32,
  },
  who: {
    flex: 1,
    minWidth: 0,
  },
});
