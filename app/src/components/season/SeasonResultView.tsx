// 11.6 The season is over: your place and XP in cyan, better or worse than last month, what you
// did, and the top three. No prize: XP is standing only. The XP counts up in 400 ms; no confetti.
// A lower place is said in white, never red. Someone hidden from boards still sees their own.
import { StyleSheet, View } from 'react-native';

import type { SeasonResult } from '../../data';
import { dayMonth } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { borderWidth, colors, radii, space } from '../../theme';
import { CountUp, Heading, Text } from '../ui';
import { HIDDEN_MEMBER } from '../ui/LeaderboardRow';
import { useLargeText } from '../ui/textScale';
import { Initials, PageTitle, xpText } from './parts';

export const RESULT_FOOTNOTE =
  'XP starts again at 0 for everyone. Your punches and rewards stay as they are.';

/** "Lahore · 1 to 31 Dec". */
export function resultLine(r: SeasonResult): string {
  const start = new Date(r.startsAt);
  return `${r.city} · ${lahore(start).date} to ${dayMonth(new Date(r.endsAt))}`;
}

/** Better or worse than the month before, in words. */
export function compareLine(r: SeasonResult): string {
  if (!r.before) return 'Your first season on the board.';
  const moved = r.before.rank - r.rank;
  const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`;
  if (moved === 0) return `The same place as ${r.before.month}.`;
  if (moved < 0) return `${places(-moved)} down on ${r.before.month}.`;
  return r.best
    ? `Your best yet, ${places(moved)} up on ${r.before.month}.`
    : `${places(moved)} up on ${r.before.month}.`;
}

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "2,480 XP", on the UI thread while it counts. */
function xpWorklet(value: number): string {
  'worklet';
  const digits = String(Math.max(0, Math.round(value)));
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return `${out} XP`;
}

export function SeasonResultView({ result: r }: { result: SeasonResult }) {
  const reduceMotion = useReduceMotion();
  // At large text the XP goes under the place, at the start of its line, as 11.1's rows stack.
  const large = useLargeText();
  const line = compareLine(r);
  return (
    <>
      <PageTitle title={`${r.month} is done`} line={resultLine(r)} />

      <View
        style={styles.card}
        accessible
        accessibilityLabel={`You finished number ${r.rank} with ${xpText(r.xp)}. ${line} ${counted(r.cafes, 'café')}, ${counted(r.challenges, 'challenge')}, ${counted(r.events, 'event')}.`}
        testID="result-card"
      >
        <View style={[styles.placeRow, large ? styles.placeStacked : null]}>
          <View>
            <Text variant="small">You finished</Text>
            <Text variant="headline" color="cyan" tabular style={styles.place}>
              {`#${r.rank}`}
            </Text>
          </View>
          <CountUp
            from={0}
            to={r.xp}
            start
            reduceMotion={reduceMotion}
            format={xpWorklet}
            color="cyan"
            weight="semibold"
            style={large ? styles.xpStacked : styles.xp}
            testID="result-xp"
          />
        </View>
        <Text testID="result-compare">{line}</Text>
        <View style={styles.facts}>
          <Fact large={large} value={r.cafes} one="café" many="cafés" />
          <Fact value={r.challenges} one="challenge" many="challenges" large={large} />
          <Fact value={r.events} one="event" many="events" large={large} />
        </View>
      </View>

      <View style={styles.top}>
        <Heading level="section">{r.top.length < 3 ? 'Top of the season' : 'Top three'}</Heading>
        <View style={styles.topList}>
          {r.top.map((p, i) => (
            <View
              key={p.rank}
              accessible
              accessibilityLabel={`Number ${p.rank}, ${p.hidden ? HIDDEN_MEMBER : p.name}, ${xpText(p.xp)}`}
              style={[
                styles.topRow,
                large ? styles.topStacked : null,
                i > 0 ? styles.topRule : null,
              ]}
            >
              {/* At large text the name takes its own line under the rank, mark and XP. */}
              <View style={styles.topHead}>
                <Text variant="small" weight="semibold" color="cyan" tabular style={styles.topRank}>
                  {`#${p.rank}`}
                </Text>
                <Initials name={p.name} size={40} hidden={p.hidden} />
                {large ? (
                  <Text variant="small" color="cyan" tabular style={styles.topXpStacked}>
                    {xpText(p.xp)}
                  </Text>
                ) : null}
              </View>
              <Text style={large ? null : styles.topName}>
                {p.hidden ? HIDDEN_MEMBER : p.you ? `${p.name} (you)` : p.name}
              </Text>
              {large ? null : (
                <Text variant="small" color="cyan" tabular>
                  {xpText(p.xp)}
                </Text>
              )}
            </View>
          ))}
        </View>
      </View>

      <Text variant="small" color="textMuted">
        {RESULT_FOOTNOTE}
      </Text>
    </>
  );
}

function Fact({
  value,
  one,
  many,
  large,
}: {
  value: number;
  one: string;
  many: string;
  large: boolean;
}) {
  // At large text each fact takes the whole width, so its word never breaks.
  return (
    <View style={[styles.fact, large ? styles.factWide : null]}>
      <Text variant="code" tabular>
        {String(value)}
      </Text>
      <Text variant="small" color="textMuted">
        {value === 1 ? one : many}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    padding: space[5],
    gap: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.cyan,
    borderRadius: radii.card,
  },
  placeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  place: {
    fontSize: 48,
    lineHeight: 56,
  },
  // The counting XP is a text input: on the web it has a width of its own, so its text sits at
  // the end of it, as on the board.
  xp: {
    paddingBottom: space[2],
    textAlign: 'right',
  },
  placeStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  xpStacked: {
    textAlign: 'left',
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  fact: {
    flexGrow: 1,
    flexBasis: 80,
    gap: 2,
    paddingVertical: 14,
    paddingHorizontal: space[3],
    backgroundColor: colors.surfaceInner,
    borderRadius: radii.inner,
  },
  factWide: {
    flexBasis: '100%',
  },
  top: {
    gap: 10,
  },
  topStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: space[1],
    paddingVertical: space[3],
  },
  topHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  topXpStacked: {
    flex: 1,
    textAlign: 'right',
  },
  topList: {
    paddingHorizontal: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  topRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
  },
  topRule: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  topRank: {
    minWidth: 24,
  },
  topName: {
    flex: 1,
    minWidth: 0,
  },
});
