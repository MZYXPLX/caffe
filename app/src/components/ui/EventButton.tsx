import type { LucideIcon } from 'lucide-react-native';
import { Check, Clock, Send } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { EVENT_TICKETS } from '../../lib/eventTickets';
import { timeLeftText, useTimeLeft } from '../../lib/timeLeft';
import { circle, colors, radii, space, tapTarget, type ColorToken } from '../../theme';
import { Button } from './Button';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useLargeText } from './textScale';

/**
 * Where a person stands with an event (boards 3.7 and 12.7), one at a time. Each has a line that says it
 * and at most one button. `price` is "Rs 500", where a place costs money (D127).
 */
export type EventButtonState =
  /** They can say they are going. */
  | { kind: 'open'; price?: string }
  | { kind: 'going' }
  /** It is on, and they have a place. `give`: it can still be given back. */
  | { kind: 'here'; until: string; give?: boolean }
  /** It is on, and they have no place and cannot get one: `why`. */
  | { kind: 'on'; until: string; why?: string }
  /** On, or about to be, with room: a place at once. */
  | { kind: 'walkIn'; placesLeft: number; until: string; price?: string }
  | { kind: 'full'; capacity: number; waitlist?: boolean }
  /** `justFull`: they tapped Going, and the last place went to somebody else first. */
  | { kind: 'waitlisted'; position: number; justFull?: boolean }
  /** The organisers answer each person. */
  | { kind: 'approval' }
  | { kind: 'requested' }
  | { kind: 'declined' }
  /** A place at a paid event is held until the deadline, on this phone's clock. */
  | { kind: 'pay'; deadline: number | null }
  /** The organisers are looking at the screenshot. */
  | { kind: 'paymentSent' }
  | { kind: 'cancelled'; by?: string; date?: string }
  /** `next`: the community has another one. */
  | { kind: 'over'; community: string; next?: boolean; there?: 'yes' | 'missed'; xp?: number };

export type EventButtonKind = EventButtonState['kind'];

/** What a state says and offers. */
type Look = {
  icon?: LucideIcon;
  iconColor?: ColorToken;
  /** On now. */
  dot?: boolean;
  title?: string;
  titleColor?: ColorToken;
  note?: string;
  noteColor?: ColorToken;
  /** Beside the title, in red: gives the place back. */
  give?: string;
  button?: { label: string; quiet?: boolean; ticket?: boolean };
};

const TICKET = { label: 'Open my ticket', ticket: true };
const YOU_GET = EVENT_TICKETS ? 'You get a ticket for the door.' : undefined;
const priced = (words: string, price?: string) => (price ? `${words}, ${price}` : words);
const placesLeft = (n: number) => `${n} ${n === 1 ? 'place' : 'places'} left.`;

function lookOf(state: EventButtonState): Look {
  switch (state.kind) {
    case 'open':
      return { title: YOU_GET, button: { label: priced('Going', state.price) } };
    case 'going':
      return {
        icon: Check,
        title: "You're going",
        give: 'Cancel my place',
        button: EVENT_TICKETS ? TICKET : undefined,
      };
    case 'here':
      return {
        dot: true,
        title: `On now, until ${state.until}`,
        note: EVENT_TICKETS ? undefined : 'You have a place.',
        give: state.give ? 'Cancel my place' : undefined,
        button: EVENT_TICKETS ? TICKET : undefined,
      };
    case 'on':
      return { dot: true, title: `On now, until ${state.until}`, note: state.why };
    case 'walkIn':
      return {
        dot: true,
        title: `On now, until ${state.until}`,
        note: `Walk-ins welcome. ${placesLeft(state.placesLeft)}`,
        button: { label: priced('Walk in', state.price) },
      };
    case 'full': {
      const title = `All ${state.capacity} places are taken`;
      return state.waitlist === false
        ? { title, note: 'If someone cancels, you can take the place here.' }
        : {
            title,
            note: 'If someone cancels, the first person waiting gets the place.',
            button: { label: 'Join the waitlist' },
          };
    }
    case 'waitlisted':
      return {
        icon: Clock,
        iconColor: 'caution',
        title: `You're ${ordinal(state.position)} on the waitlist`,
        note: state.justFull ? 'The last place went to somebody else just before you.' : undefined,
        button: { label: 'Leave the waitlist', quiet: true },
      };
    case 'approval':
      return {
        title: 'The organisers say yes or no',
        note: 'You hear before the event.',
        button: { label: 'Request to join' },
      };
    case 'requested':
      return {
        icon: Send,
        title: 'Request sent',
        button: { label: 'Take it back', quiet: true },
      };
    case 'declined':
      return { title: 'The organisers could not give you a place' };
    case 'pay':
      return {
        icon: Clock,
        iconColor: 'caution',
        title: 'Your place is held',
        button: { label: 'Pay for your place' },
      };
    case 'paymentSent':
      return {
        icon: Clock,
        iconColor: 'caution',
        title: 'The organisers are looking at your payment',
        button: { label: 'See your payment', quiet: true },
      };
    case 'cancelled': {
      const team = state.by === 'Commotion';
      const who = team || !state.by ? 'Cancelled' : `${state.by} cancelled it`;
      return {
        title: team ? 'Cancelled by Commotion' : 'This event is cancelled',
        titleColor: 'danger',
        note: `${state.date ? `${who} on ${state.date}. ` : ''}You don't have to do anything.`,
      };
    }
    case 'over':
      return {
        icon: state.there === 'yes' ? Check : undefined,
        title:
          state.there === 'yes'
            ? 'You were there'
            : state.there === 'missed'
              ? "We didn't see you there"
              : 'This event is over',
        note:
          state.there === 'missed'
            ? 'If you came, ask the host to mark you.'
            : state.xp
              ? `+${state.xp} XP`
              : undefined,
        noteColor: state.xp ? 'cyan' : undefined,
        button: {
          label: state.next ? `See the next ${state.community} event` : `See ${state.community}`,
          quiet: true,
        },
      };
  }
}

/** Whether a state has a button. Without one its line is all there is, so it stands where the button would. */
export const hasEventButton = (state: EventButtonState): boolean =>
  lookOf(state).button !== undefined;
/** Whether a state says anything beside its button. */
export const hasEventLine = (state: EventButtonState): boolean => {
  const { title, note } = lookOf(state);
  return title !== undefined || note !== undefined;
};

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Where you stand, in a line: "You are going", "Request sent" (21.7). */
export function StatusBox({
  icon,
  iconColor = 'text',
  dot = false,
  children,
  testID,
}: {
  icon?: LucideIcon;
  iconColor?: ColorToken;
  dot?: boolean;
  children: string;
  testID?: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={styles.status}
      testID={testID}
    >
      {icon ? <Icon icon={icon} size="inline" color={iconColor} /> : null}
      {dot ? <View style={styles.dot} /> : null}
      <Text weight="semibold" tabular style={styles.flex}>
        {children}
      </Text>
    </View>
  );
}

/** A state with nothing to tap, and what it means under it: cancelled, full, over (21.7). */
export function StatusCard({
  title,
  note,
  tone = 'text',
  testID,
}: {
  title: string;
  note?: string;
  tone?: 'text' | 'danger';
  testID?: string;
}) {
  return (
    <View accessible accessibilityRole="text" style={styles.box} testID={testID}>
      <Text weight="semibold" color={tone}>
        {title}
      </Text>
      {note ? <Note>{note}</Note> : null}
    </View>
  );
}

/** Counts down by itself, so it is not read out at every step. */
function TimeLeft({ deadline }: { deadline: number }) {
  const left = useTimeLeft(deadline);
  return left === null ? null : (
    <Text variant="small" tabular>
      {timeLeftText(left)}
    </Text>
  );
}

function Note({ children }: { children: string }) {
  return (
    <Text variant="small" color="textMuted">
      {children}
    </Text>
  );
}

/** What is so for the person, above the button (12.7). */
export function EventLine({
  state,
  onGive,
  giveLabel,
  disabled = false,
  testID = 'event-line',
}: {
  state: EventButtonState;
  /** Gives the place back. */
  onGive?: () => void;
  /** Spoken in place of "Cancel my place", with the event's name. */
  giveLabel?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const large = useLargeText();
  const {
    icon,
    iconColor = 'text',
    dot,
    title,
    titleColor = 'text',
    note,
    noteColor,
    give,
  } = lookOf(state);
  if (!hasEventLine(state)) return null;
  return (
    <View style={styles.line} testID={testID}>
      <View style={[styles.titleRow, large && give ? styles.titleStack : null]}>
        <View
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          style={[styles.title, large && give ? null : styles.flex]}
        >
          {icon ? <Icon icon={icon} size="small" color={iconColor} /> : null}
          {dot ? <View style={styles.dot} /> : null}
          <Text weight="semibold" tabular color={titleColor} style={styles.shrink}>
            {title}
          </Text>
        </View>
        {give && onGive ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={giveLabel ?? give}
            accessibilityState={{ disabled }}
            onPress={disabled ? undefined : onGive}
            style={styles.give}
            testID="event-give"
          >
            <Text variant="small" weight="semibold" color="danger">
              {give}
            </Text>
          </PressableScale>
        ) : null}
      </View>
      {note ? (
        <Text variant="small" color={noteColor} tabular>
          {note}
        </Text>
      ) : null}
      {state.kind === 'pay' && state.deadline !== null ? (
        <TimeLeft deadline={state.deadline} />
      ) : null}
    </View>
  );
}

/** The state's one button, or nothing where it has none. */
export function EventAction({
  state,
  onPress,
  onTicket,
  disabled = false,
  compact = false,
  testID = 'event-button',
}: {
  state: EventButtonState;
  onPress?: () => void;
  /** Open my ticket (EVENT_TICKETS). */
  onTicket?: () => void;
  disabled?: boolean;
  /** Lower, where there is little room. */
  compact?: boolean;
  testID?: string;
}) {
  const { button } = lookOf(state);
  return button ? (
    <Button
      label={button.label}
      variant={button.quiet ? 'secondary' : 'primary'}
      size={compact ? 'compact' : undefined}
      disabled={disabled}
      onPress={button.ticket ? onTicket : onPress}
      testID={testID}
    />
  ) : null;
}

/** The line and the button together, where they are not apart: an event's card on the map (5.6). */
export function EventButton({
  state,
  onPress,
  onGive,
  testID,
}: {
  state: EventButtonState;
  onPress?: () => void;
  onGive?: () => void;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.stack}>
      <EventLine state={state} onGive={onGive} />
      <EventAction state={state} onPress={onPress} />
    </View>
  );
}

const DOT = 10;

const styles = StyleSheet.create({
  stack: {
    gap: 10,
  },
  line: {
    gap: space[1],
  },
  titleRow: {
    minHeight: space[6],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  titleStack: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  give: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
  status: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  box: {
    gap: space[1],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: circle(DOT),
    backgroundColor: colors.text,
  },
  flex: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
});
