// A hangout as a row of the Hangouts tab (21.1, 21.40, 21.41): who started it, what, when and where, and how
// it stands. The place shows only when this answer of the server gave it; the area stands there for the rest.
import { MessagesSquare } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Hangout } from '../../data';
import { clock } from '../../lib/dates';
import { hangoutArea, hangoutWhen, openText } from '../../lib/hangouts';
import { borderWidth, circle, colors, space, type ColorToken } from '../../theme';
import { PersonCircle } from '../friends/parts';
import { Icon, NotYet, PressableScale, Text, useLargeText } from '../ui';

const CIRCLE = 36;

/** "Until 7 pm" for one that is on now, or "Now" where the end is not theirs to know. */
export const rowWhen = (h: Hangout, now: Date): string =>
  !h.now ? hangoutWhen(h, now) : h.until ? `Until ${clock(new Date(h.until))}` : 'Now';

/** The café or the place for who may know it, and the area for everybody else. */
export const rowWhere = (h: Hangout): string => h.where ?? hangoutArea(h);

const wantText = (n: number) => (n === 1 ? '1 person wants to join' : `${n} people want to join`);

/**
 * "Hira is coming", "Hira and 2 others are coming". `going` is how many there are: somebody the starter
 * hid is coming as well, and has no name here.
 */
export function comingText(names: readonly string[], going: number): string {
  const [first] = names;
  if (!first) return going === 1 ? '1 person is coming' : `${going} people are coming`;
  const others = going - 1;
  if (others < 1) return `${first} is coming`;
  return `${first} and ${others} ${others === 1 ? 'other' : 'others'} are coming`;
}

type Stand = { text: string; color: ColorToken };
const said = (text: string, color: ColorToken = 'text'): Stand => ({ text, color });

/**
 * How it stands with the person. `old`: read a while ago, so only what cannot have changed. Null: not
 * known yet.
 */
export function rowStand(h: Hangout, old: boolean): Stand | null {
  const started = !h.now && h.status === 'on';
  switch (h.mine) {
    case 'starter':
      if (old) return said('You started it');
      if (started) return said('Started');
      if (h.waiting) return said(wantText(h.waiting), 'caution');
      return said(h.going ? comingText(h.coming ?? [], h.going) : 'You started it');
    case 'going':
      return old ? null : said(started ? 'Started' : "You're going");
    case 'asked':
      return old ? null : said('Request sent');
    default: {
      // How many places are left may have changed since.
      const text = openText(old ? { ...h, placesLeft: null } : h);
      return text ? said(text, 'textMuted') : null;
    }
  }
}

export function HangoutRow({
  hangout,
  now,
  old = false,
  first = false,
  onPress,
}: {
  hangout: Hangout;
  now: Date;
  /** Read a while ago. */
  old?: boolean;
  /** No line over it. */
  first?: boolean;
  onPress: () => void;
}) {
  const large = useLargeText();
  const { title, locked, womenOnly } = hangout;
  const at = `${rowWhen(hangout, now)} · ${rowWhere(hangout)}`;
  const stand = rowStand(hangout, old);
  const women = womenOnly ? (
    <Text variant="label" style={styles.women}>
      Women only
    </Text>
  ) : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        womenOnly ? 'Women only' : null,
        hangout.until ? 'on now' : null,
        at,
        stand?.text,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={[styles.row, first ? null : styles.divider]}
      testID={`hangout-${hangout.id}`}
    >
      <Starter hangout={hangout} />
      <View style={styles.words}>
        <View style={large ? null : styles.head}>
          <Text weight="semibold" style={styles.title}>
            {title}
          </Text>
          {women}
        </View>
        <Text variant="small" tabular>
          {at}
        </Text>
        {stand ? (
          <Text
            variant="small"
            weight={stand.color === 'textMuted' ? 'regular' : 'semibold'}
            color={stand.color}
            tabular
          >
            {stand.text}
          </Text>
        ) : locked ? null : (
          <NotYet width={120} height={16} style={styles.notYet} />
        )}
      </View>
    </PressableScale>
  );
}

/** Whose it is: "You", their picture or letter, or neither where that is not theirs to know. */
function Starter({ hangout: { mine, starter, locked } }: { hangout: Hangout }) {
  if (mine !== 'starter' && starter) return <PersonCircle person={starter} size={CIRCLE} />;
  return (
    <View
      style={styles.circle}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {mine === 'starter' ? (
        <Text variant="label" weight="semibold" allowFontScaling={false}>
          You
        </Text>
      ) : mine === null && !locked ? null : (
        <Icon icon={MessagesSquare} size="small" color="textMuted" />
      )}
    </View>
  );
}

export const styles = StyleSheet.create({
  row: {
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: 'transparent',
  },
  divider: { borderTopColor: colors.line },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: circle(CIRCLE),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  words: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  title: { flexShrink: 1, flexGrow: 1 },
  women: { flexShrink: 0 },
  notYet: { marginVertical: 2 },
});
