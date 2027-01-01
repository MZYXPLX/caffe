// What a ticket was (11.5, 11.6), large enough to read at arm's length in the dark. A guest who is in stands on
// white; everything else is dark, with a red sign where nobody gets in with it and an amber one where there is
// something to do. It never lies over the frame.
import {
  Check,
  ChevronRight,
  Clock,
  RotateCcw,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ScanAnswer } from '../../data';
import { circle, colors, HEADING_MAX_FONT_SCALE, radii, space, typeScale } from '../../theme';
import { breakAtHyphen, fitWords } from '../people/fitWords';
import { useLowScreen } from '../people/parts';
import { Button, Heading, Icon, Picture, PressableScale, Text, useLargeText } from '../ui';
import {
  answerWords,
  BY_HAND_LATER,
  NO_CONNECTION_SPOKEN,
  NOTHING_CHECKED,
  PAYMENT_OPEN,
  spokenAnswer,
} from './copy';

type Good = Extract<ScanAnswer, { kind: 'in' }>;

/** On a low phone the frame keeps the room, so large text grows less: it is large to begin with. */
const LOW_MOST = 1.2;

/** The card's two columns: how large the round one is, and the room beside it for the words. */
function useColumns(kind: 'face' | 'sign') {
  const { width } = useWindowDimensions();
  const low = useLowScreen();
  const large = useLargeText();
  const tight = low || width < 375;
  const round = kind === 'face' ? (large ? 72 : tight ? 96 : FACE) : large ? 56 : tight ? 72 : SIGN;
  const close = tight || large;
  const side = close ? space[4] : kind === 'face' ? space[6] : space[5];
  const gap = close ? space[4] : kind === 'face' ? space[5] : 18;
  return {
    round,
    pad: { paddingHorizontal: side, paddingVertical: close ? space[4] : space[6] },
    gap,
    room: width - 2 * CARD_EDGE - 2 * side - gap - round,
    most: low ? LOW_MOST : HEADING_MAX_FONT_SCALE,
    minHeight: close ? 0 : LEAST,
    close,
  };
}

export function AnswerCard({
  answer,
  opensAt,
  busy,
  onProof,
  onLetIn,
}: {
  answer: ScanAnswer;
  opensAt: number;
  busy: boolean;
  onProof: (paymentId: string) => void;
  onLetIn: () => void;
}) {
  if (answer.kind === 'in') return <GoodCard answer={answer} opensAt={opensAt} onProof={onProof} />;
  return <OtherCard answer={answer} opensAt={opensAt} busy={busy} onLetIn={onLetIn} />;
}

function GoodCard({
  answer,
  opensAt,
  onProof,
}: {
  answer: Good;
  opensAt: number;
  onProof: (paymentId: string) => void;
}) {
  const { round, pad, gap, room, most, minHeight, close } = useColumns('face');
  const { guest, payment } = answer;
  const title = breakAtHyphen(answerWords(answer, opensAt)!.title);
  const fit = fitWords(title, room, typeScale.headline.fontSize, most);
  return (
    <View style={[styles.card, styles.good]} testID="door-in">
      <View
        accessible
        accessibilityLabel={spokenAnswer(answer, opensAt)}
        style={[styles.row, pad, { gap, minHeight }]}
      >
        <Face guest={guest} size={round} />
        <Heading
          color="bg"
          accessibilityRole="text"
          maxFontSizeMultiplier={fit.most}
          style={[styles.words, sized(fit.fontSize, 'headline')]}
          testID="door-answer"
        >
          {title}
        </Heading>
      </View>
      {payment ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${PAYMENT_OPEN}. See the proof`}
          onPress={() => onProof(payment.id)}
          style={[styles.payment, close ? styles.paymentClose : null]}
          testID="door-proof"
        >
          <View style={styles.paymentLine}>
            <Text
              weight="semibold"
              color="bg"
              maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}
              style={styles.paymentWords}
            >
              {PAYMENT_OPEN}
            </Text>
            <View style={styles.proof}>
              <Text weight="semibold" color="bg" maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}>
                See the proof
              </Text>
              <Icon icon={ChevronRight} size="inline" color="bg" />
            </View>
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** The guest's picture, or their initials, with the tick on it. Somebody unseen has only the tick. */
function Face({ guest, size }: { guest: Good['guest']; size: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const picture = guest?.picture && guest.picture !== failed ? guest.picture : null;
  if (!guest) {
    return (
      <View style={[styles.face, styles.tick, round(size)]}>
        <Glyph icon={Check} size={size * 0.54} color="text" stroke={3} />
      </View>
    );
  }
  const tick = Math.round(size * 0.433);
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.face, round(size)]} testID="door-face">
        {picture ? (
          <Picture uri={picture} face={size} onGone={() => setFailed(picture)} />
        ) : (
          <Text
            variant="cafeName"
            maxFontSizeMultiplier={1}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {guest.initials ?? ''}
          </Text>
        )}
      </View>
      <View style={[styles.badge, styles.tick, round(tick)]}>
        <Glyph icon={Check} size={tick * 0.54} color="text" stroke={3} />
      </View>
    </View>
  );
}

const SIGNS: Partial<Record<ScanAnswer['kind'], LucideIcon>> = {
  used: X,
  otherEvent: X,
  gaveUp: X,
  outOfDate: RotateCcw,
  punchCard: RotateCcw,
  closed: Clock,
};

/** Nobody gets in with these two. The rest is settled at the door, and a place given up can be given back. */
const NO_WAY_IN: readonly ScanAnswer['kind'][] = ['used', 'otherEvent'];

function OtherCard({
  answer,
  opensAt,
  busy,
  onLetIn,
}: {
  answer: Exclude<ScanAnswer, Good>;
  opensAt: number;
  busy: boolean;
  onLetIn: () => void;
}) {
  const { room, most } = useColumns('sign');
  const words = answerWords(answer, opensAt);
  if (!words) return null;
  const fit = fitWords(words.title, room, typeScale.cafeName.fontSize, most);
  const mayLetIn = answer.kind === 'gaveUp' && answer.canLetIn;
  return (
    <SignCard
      icon={SIGNS[answer.kind] ?? X}
      tone={NO_WAY_IN.includes(answer.kind) ? 'danger' : 'caution'}
      label={spokenAnswer(answer, opensAt)}
      testID="door-other"
      below={
        mayLetIn ? (
          <Button
            label={busy ? 'Checking' : 'Let in'}
            disabled={busy}
            onPress={onLetIn}
            testID="door-let-in"
          />
        ) : null
      }
    >
      <Heading
        level="cafeName"
        accessibilityRole="text"
        maxFontSizeMultiplier={fit.most}
        style={sized(fit.fontSize, 'cafeName')}
        testID="door-answer"
      >
        {words.title}
      </Heading>
      {words.line ? <Text maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}>{words.line}</Text> : null}
    </SignCard>
  );
}

/** Without internet nothing is known about a ticket (11.3). */
export function NoConnectionCard() {
  const { most } = useColumns('sign');
  return (
    <SignCard icon={WifiOff} label={NO_CONNECTION_SPOKEN} testID="door-offline">
      <Text variant="code" maxFontSizeMultiplier={most}>
        No connection.
      </Text>
      <Text maxFontSizeMultiplier={most}>{NOTHING_CHECKED}</Text>
      <Text variant="small" color="textMuted" maxFontSizeMultiplier={most}>
        {BY_HAND_LATER}
      </Text>
    </SignCard>
  );
}

/** Dark, with a round sign on the left. */
function SignCard({
  icon,
  tone = 'caution',
  label,
  below = null,
  testID,
  children,
}: {
  icon: LucideIcon;
  tone?: 'caution' | 'danger';
  label: string;
  below?: ReactNode;
  testID: string;
  children: ReactNode;
}) {
  const { round: size, pad, gap, minHeight } = useColumns('sign');
  return (
    <View
      style={[styles.card, styles.other, pad, { minHeight }]}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <View accessible accessibilityLabel={label} style={[styles.row, styles.grow, { gap }]}>
        <View
          style={[styles.face, round(size), { backgroundColor: colors[tone] }]}
          testID={`door-sign-${tone}`}
        >
          <Glyph icon={icon} size={size * 0.545} color="bg" stroke={2.5} />
        </View>
        <View style={styles.words}>{children}</View>
      </View>
      {below}
    </View>
  );
}

/** A sign to be seen from afar: larger and heavier than the icons beside words. */
const Glyph = ({
  icon: Sign,
  size,
  color,
  stroke,
}: {
  icon: LucideIcon;
  size: number;
  color: 'text' | 'bg';
  stroke: number;
}) => <Sign size={size} color={colors[color]} strokeWidth={stroke} />;

/** Lora with the lines as far apart as at the size it is drawn at on the boards. */
const sized = (fontSize: number, as: 'headline' | 'cafeName') => ({
  fontSize,
  lineHeight: Math.round((fontSize * typeScale[as].lineHeight) / typeScale[as].fontSize),
});

const round = (size: number) => ({ width: size, height: size, borderRadius: circle(size) });

/** As on the boards, where there is room. */
const FACE = 120;
const SIGN = 88;
const LEAST = 168;
/** Between the card and the edge of the screen. */
export const CARD_EDGE = space[4];

const styles = StyleSheet.create({
  card: { borderRadius: radii.card, overflow: 'hidden' },
  good: { backgroundColor: colors.text },
  other: { backgroundColor: colors.bg, justifyContent: 'center', gap: space[4] },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flexGrow: 1 },
  words: { flex: 1, minWidth: 0, gap: 6 },
  face: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.line,
  },
  tick: { backgroundColor: colors.bg },
  badge: {
    position: 'absolute',
    right: -8,
    bottom: -4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.text,
  },
  payment: {
    minHeight: 60,
    paddingVertical: space[2],
    paddingLeft: space[6],
    paddingRight: space[5],
    justifyContent: 'center',
    backgroundColor: colors.caution,
  },
  paymentLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[3],
  },
  // In line with the picture above it, as on the board.
  paymentClose: { paddingLeft: space[4], paddingRight: space[4] },
  paymentWords: { flexGrow: 1 },
  proof: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
});
