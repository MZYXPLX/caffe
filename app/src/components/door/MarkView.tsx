// Marking by hand (11.7): who came and was not scanned. A tap marks, a second one takes it back; a scan is not
// taken back here. It works from 30 minutes before the start until 24 hours after the end, and says until when.
import { Check, Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Door, DoorCount, DoorGuest } from '../../data';
import { clock } from '../../lib/dates';
import { borderWidth, circle, colors, iconSize, space } from '../../theme';
import { OrganiserScreen } from '../organiser/parts';
import { Heading, Icon, Picture, PressableScale, Text } from '../ui';
import { GUEST, guestLine, untilWhen } from './copy';
import { HowMany } from './HowMany';
import { FAILED, useMarks, type MarkRow } from './useMarks';

export function MarkView({
  door,
  now,
  counted,
  onBack,
  onNotHost,
}: {
  door: Door;
  now: number;
  /** The newest count, from any host's phone. */
  counted: DoorCount | null;
  onBack: () => void;
  onNotHost: () => void;
}) {
  const opens = Date.parse(door.opensAt);
  const until = Date.parse(door.marksUntil);
  const open = now >= opens && now < until;
  const { rows, toggle, count } = useMarks(door, counted, onNotHost);
  return (
    <OrganiserScreen testID="mark-guests" top={{ onBack, title: door.event.title }} streets={false}>
      <View style={styles.head}>
        <Heading accessibilityRole="header">Who came?</Heading>
        {open ? (
          <>
            <Text>{"Tap people who came but weren't scanned."}</Text>
            <Text variant="small" color="textMuted" testID="mark-until">
              {`You can do this until ${untilWhen(until, now)}.`}
            </Text>
          </>
        ) : (
          <Text testID="mark-closed">
            {now < opens
              ? `You can mark people from ${clock(new Date(opens))}.`
              : 'The number is final. People can no longer be marked.'}
          </Text>
        )}
      </View>
      {now < opens ? null : door.guests === 0 ? (
        <Text color="textMuted" testID="mark-nobody">
          Nobody has a place at this event.
        </Text>
      ) : (
        <HowMany
          count={open ? count : (counted ?? door)}
          over={now >= Date.parse(door.event.endsAt)}
          testID="mark-count"
        />
      )}
      {open ? (
        <View>
          {rows.map((row, i) => (
            <GuestRow key={row.key} row={row} first={i === 0} onToggle={() => toggle(row)} />
          ))}
        </View>
      ) : null}
    </OrganiserScreen>
  );
}

function GuestRow({
  row,
  first,
  onToggle,
}: {
  row: MarkRow;
  first: boolean;
  onToggle: () => void;
}) {
  const name = row.name ?? GUEST;
  const line = row.failed ? FAILED[row.failed] : guestLine(row);
  const label = `${name}, ${line}`.replace(/\.$/, '');
  const look = [styles.row, first ? null : styles.divider];
  const inside = (
    <>
      <GuestCircle guest={row} />
      <View style={styles.words}>
        <Text>{name}</Text>
        <Text variant="label" color={row.failed ? 'caution' : 'textMuted'} tabular>
          {line}
        </Text>
      </View>
      {/* A scan stands, so its tick is quiet. What a tap can change is a circle, full or empty. */}
      <View
        style={[styles.box, row.how ? styles[row.how] : null]}
        testID={`tick-${row.how ?? 'none'}`}
      >
        {row.how === 'hand' ? (
          <Check size={iconSize.inline} color={colors.bg} strokeWidth={2.5} />
        ) : row.how === 'scan' ? (
          <Icon icon={Check} size="inline" color="textMuted" />
        ) : null}
      </View>
    </>
  );
  if (row.how === 'scan') {
    return (
      <View accessible accessibilityLabel={label} style={look} testID={`guest-${row.key}`}>
        {inside}
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: row.how !== null }}
      onPress={onToggle}
      style={look}
      testID={`guest-${row.key}`}
    >
      {inside}
    </PressableScale>
  );
}

/** Two letters or the small picture. Of somebody the host does not see, a ticket. */
function GuestCircle({ guest }: { guest: Pick<DoorGuest, 'initials' | 'picture'> }) {
  const [failed, setFailed] = useState<string | null>(null);
  const { picture, initials } = guest;
  return (
    <View
      style={styles.circle}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {picture && picture !== failed ? (
        <Picture uri={picture} face={CIRCLE} onGone={() => setFailed(picture)} />
      ) : initials ? (
        <Text variant="small" weight="semibold" maxFontSizeMultiplier={1.3}>
          {initials}
        </Text>
      ) : (
        <Icon icon={Ticket} size="inline" color="textMuted" />
      )}
    </View>
  );
}

const CIRCLE = 40;
const BOX = 32;

export const styles = StyleSheet.create({
  head: { gap: 6 },
  row: {
    minHeight: 60,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  words: { flex: 1, minWidth: 0 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: circle(CIRCLE),
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: circle(BOX),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  hand: { borderColor: colors.text, backgroundColor: colors.text },
  scan: { borderColor: 'transparent' },
});
