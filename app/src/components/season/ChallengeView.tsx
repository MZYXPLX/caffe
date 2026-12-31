// 11.4 One challenge: its XP and end, progress step by step with where each step was earned, and
// the cafés that still count. A café opens the map with it at the front; the button opens the map
// with the nearest that counts at the front. With no café nearby that counts, the list shows the
// nearest in other neighbourhoods.
import { StyleSheet, View } from 'react-native';

import type { ChallengeDetail, CountingCafe } from '../../data';
import { hoursLine, walkText } from '../../lib/cafe';
import { dayMonth } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { borderWidth, colors, radii, space } from '../../theme';
import { CafeIcon } from '../ui/CafeIcon';
import { Heading, PressableScale, Text } from '../ui';
import { progressText } from './ChallengeList';
import { useLargeText } from '../ui/textScale';
import { PageTitle, StepMark, XpChip } from './parts';

/** Segments up to this many goals; a longer goal is one bar. */
const MAX_SEGMENTS = 8;

/** "+150 XP · ends 31 Dec", or "+80 XP added · done 14 Dec". */
export function detailChip({ challenge: c }: ChallengeDetail): string {
  return c.completedAt
    ? `+${c.xp} XP added · done ${dayMonth(new Date(c.completedAt))}`
    : `+${c.xp} XP · ends ${dayMonth(new Date(c.endsAt))}`;
}

/** "Cantt · 12 min walk · open until 1 am". */
export function countingLine({ cafe, walkMinutes }: CountingCafe, now: Date): string {
  const { hour, minute } = lahore(now);
  const hours = hoursLine(cafe, hour * 60 + minute);
  const lower = hours.charAt(0).toLowerCase() + hours.slice(1);
  return [cafe.area, walkMinutes !== null ? walkText(walkMinutes) : null, lower]
    .filter(Boolean)
    .join(' · ');
}

export const TOO_FEW_CAFES =
  'There are not enough cafés for this challenge yet. New ones count as soon as they join.';

/**
 * Whether the challenge asks for more cafés, or neighbourhoods, than there are left to visit. The
 * same café counts again toward mornings, so there one is enough.
 */
export function tooFewCafes({ challenge: c, cafes }: ChallengeDetail): boolean {
  if (c.completedAt) return false;
  const eachOnce = c.unitOne === 'café' || c.unitOne === 'neighbourhood';
  return cafes.length < (eachOnce ? c.goal - c.done : 1);
}

export function ChallengeView({
  detail,
  now,
  onCafe,
}: {
  detail: ChallengeDetail;
  now: Date;
  onCafe: (cafeId: string) => void;
}) {
  const { challenge: c, steps, cafes } = detail;
  // At large text a café-name title breaks inside its long words: a section title keeps them.
  const large = useLargeText();
  const segments = c.goal <= MAX_SEGMENTS ? c.goal : 1;
  return (
    <>
      <View style={styles.head}>
        <XpChip text={detailChip(detail)} filled={c.completedAt !== null} />
        <PageTitle title={c.shortTitle} level={large ? 'section' : 'cafeName'} />
      </View>

      <View
        style={styles.box}
        accessibilityLabel={`Progress, ${progressText(c).replace(' · ', ', ')}`}
        testID="challenge-progress"
      >
        <View style={styles.count} accessibilityElementsHidden importantForAccessibility="no">
          <Text variant="headline" color="cyan" tabular>
            {String(c.done)}
          </Text>
          <Text color="textMuted">{`of ${c.goal} ${c.goal === 1 ? c.unitOne : c.unit}`}</Text>
        </View>
        <View style={styles.segments}>
          {Array.from({ length: segments }, (_, i) => (
            <View
              key={i}
              style={[
                styles.segment,
                (segments === 1 ? c.done >= c.goal : i < c.done) ? styles.segmentDone : null,
              ]}
            />
          ))}
        </View>
        <View style={styles.steps}>
          {steps.map((step, i) => (
            <View
              key={`${step.label}-${i}`}
              accessible
              accessibilityLabel={`${step.label}, ${step.earned ?? 'not yet'}`}
              style={[styles.step, i < steps.length - 1 ? styles.stepRule : null]}
              testID="challenge-step"
            >
              <StepMark done={step.earned !== null} />
              <Text variant="small" style={styles.stepLabel}>
                {step.label}
              </Text>
              <Text variant="small" color="textMuted" tabular style={styles.stepEarned}>
                {step.earned ?? 'Not yet'}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {tooFewCafes(detail) ? (
        <Text variant="small" color="textMuted" testID="challenge-too-few">
          {TOO_FEW_CAFES}
        </Text>
      ) : null}

      {cafes.length ? (
        <View style={styles.cafes}>
          <Heading level="section">Cafés that count</Heading>
          {cafes.map((counting) => (
            <PressableScale
              key={counting.cafe.id}
              accessibilityRole="button"
              accessibilityLabel={`${counting.cafe.name}, ${countingLine(counting, now)}`}
              accessibilityHint={
                counting.onMap ? 'Opens the map with this café at the front' : 'Opens the café page'
              }
              onPress={() => onCafe(counting.cafe.id)}
              style={styles.cafe}
              testID="challenge-cafe"
            >
              <CafeIcon cafe={counting.cafe} width={48} tone="cyan" />
              <View style={styles.cafeText}>
                <Text weight="semibold">{counting.cafe.name}</Text>
                <Text variant="small" color="textMuted">
                  {countingLine(counting, now)}
                </Text>
              </View>
            </PressableScale>
          ))}
        </View>
      ) : null}
    </>
  );
}

export const styles = StyleSheet.create({
  head: {
    gap: space[2],
  },
  box: {
    padding: space[4],
    gap: space[3],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: space[2],
  },
  segments: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: space[2],
    borderRadius: radii.bar,
    backgroundColor: colors.surfaceInner,
  },
  segmentDone: {
    backgroundColor: colors.cyan,
  },
  steps: {
    marginTop: space[1],
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: space[3],
    paddingVertical: 10,
  },
  stepRule: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  stepLabel: {
    flex: 1,
    minWidth: 120,
  },
  stepEarned: {
    marginLeft: 'auto',
  },
  cafes: {
    gap: 10,
  },
  cafe: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
  },
  cafeText: {
    flex: 1,
    minWidth: 0,
  },
});
