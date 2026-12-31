// 11.5 Past seasons: your best rank, how many seasons and challenges, then one row per finished
// season, newest first. A month opens its result (11.6). Each season is one calendar month, and
// XP starts again at 0. In your first season, one line says this one moves here when it ends.
import { StyleSheet, View } from 'react-native';

import type { PastSeasons, SeasonResult } from '../../data';
import { dayMonth, monthName } from '../../lib/dates';
import { lahoreMidnight } from '../../lib/lahore';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { PageTitle, ProgressBar, xpText } from './parts';

/** Past seasons' own switch: back to the board or the challenges, or here. */
export type PastLink = 'leaderboard' | 'challenges';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "3 challenges · 6 cafés · top score 2,610 XP". */
export const seasonFacts = (s: SeasonResult) =>
  `${plural(s.challenges, 'challenge')} · ${plural(s.cafes, 'café')} · top score ${xpText(s.topXp)}`;

/** "You joined on 3 Nov" and what the list leaves out, and when this season moves here. */
export function joinedLines(past: PastSeasons): { title: string; body: string } {
  const end = new Date(past.current.endsAt);
  const moves = new Date(lahoreMidnight(end, 1));
  const movesLine = `${past.current.month} moves here on ${dayMonth(moves)}.`;
  if (!past.joinedOn || past.seasons.length === 0) {
    return { title: 'This is your first season', body: movesLine };
  }
  const joined = new Date(past.joinedOn);
  return {
    title: `You joined on ${dayMonth(joined)}`,
    body: `Seasons before ${monthName(joined)} are not shown. ${movesLine}`,
  };
}

/** The title and the switch: they wait for nothing, so they show while the seasons load. */
export function PastSeasonsTop({ onLink }: { onLink: (to: PastLink) => void }) {
  return (
    <>
      <PageTitle
        title="Past seasons"
        line="Each season runs for one calendar month. XP starts again at 0."
      />
      <View style={styles.switch} accessibilityRole="tablist">
        <SwitchLink label="Leaderboard" onPress={() => onLink('leaderboard')} />
        <SwitchLink label="Challenges" onPress={() => onLink('challenges')} />
        <SwitchLink label="Past seasons" chosen />
      </View>
    </>
  );
}

export function PastSeasonsView({
  past,
  onSeason,
  onLink,
}: {
  past: PastSeasons;
  onSeason: (id: string) => void;
  onLink: (to: PastLink) => void;
}) {
  const joined = joinedLines(past);
  return (
    <>
      <PastSeasonsTop onLink={onLink} />

      {past.seasons.length ? (
        <View style={styles.best} accessible testID="past-best">
          <Fact label="Best rank" value={`#${past.bestRank}`} cyan />
          <Fact label="Seasons" value={`${past.seasons.length} so far`} />
          <Fact label="Challenges" value={`${past.challengesDone} done`} />
        </View>
      ) : null}

      <View style={styles.list}>
        {past.seasons.map((s) => (
          <PressableScale
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${s.month}, number ${s.rank}, ${xpText(s.xp)}, ${seasonFacts(s)}`}
            accessibilityHint="Opens the season's result"
            onPress={() => onSeason(s.id)}
            style={styles.season}
            testID={`past-${s.id}`}
          >
            <View style={styles.seasonHead}>
              <Text variant="section" style={styles.month}>
                {s.month}
              </Text>
              <Text variant="small" weight="semibold" color="cyan" tabular>
                {`#${s.rank} · ${xpText(s.xp)}`}
              </Text>
            </View>
            <ProgressBar share={s.topXp > 0 ? s.xp / s.topXp : 0} />
            <Text variant="small" color="textMuted" tabular>
              {seasonFacts(s)}
            </Text>
          </PressableScale>
        ))}
        <View style={styles.joined} testID="past-joined">
          <Text variant="small" weight="semibold">
            {joined.title}
          </Text>
          <Text variant="small" color="textMuted">
            {joined.body}
          </Text>
        </View>
      </View>
    </>
  );
}

function Fact({ label, value, cyan = false }: { label: string; value: string; cyan?: boolean }) {
  // At large text the three facts stack, so no word breaks inside.
  const large = useLargeText();
  return (
    <View style={[styles.fact, large ? styles.factStacked : null]}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <Text variant="section" color={cyan ? 'cyan' : 'text'} tabular={cyan}>
        {value}
      </Text>
    </View>
  );
}

function SwitchLink({
  label,
  chosen = false,
  onPress,
}: {
  label: string;
  chosen?: boolean;
  onPress?: () => void;
}) {
  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      disabled={chosen}
      style={[styles.segment, chosen ? styles.chosen : null]}
      testID={`past-switch-${label.toLowerCase().replace(' ', '-')}`}
    >
      <Text
        variant="label"
        weight={chosen ? 'semibold' : 'regular'}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  switch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular - 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: radii.switchSegment,
    borderWidth: borderWidth.hairline,
    borderColor: 'transparent',
  },
  chosen: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  best: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    padding: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  fact: {
    flexGrow: 1,
    flexBasis: 90,
    gap: 2,
  },
  factStacked: {
    flexBasis: '100%',
  },
  list: {
    gap: 10,
  },
  season: {
    padding: space[4],
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  seasonHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  month: {
    textDecorationLine: 'underline',
  },
  joined: {
    gap: space[1],
    padding: space[4],
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
    borderRadius: radii.card,
  },
});
