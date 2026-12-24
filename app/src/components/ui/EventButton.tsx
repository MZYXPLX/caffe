import type { LucideIcon } from 'lucide-react-native';
import { Check, Clock, Send } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { PUSHES_WORK } from '../../lib/firstVersion';
import { timeLeftText, useTimeLeft } from '../../lib/timeLeft';
import { circle, colors, radii, space, tapTarget, type ColorToken } from '../../theme';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

/**
 * Where the event page's button stands for you (board 3.7 and CLAUDE.md, Events). The seven RSVP
 * states, plus `now` (it is on, check in) and `over`:
 * - open: you can say you are going. Button "Going".
 * - going: "You are going", with Cancel.
 * - full: no places left. Button "Join waitlist", or none where there is no waitlist.
 * - waitlisted: "You are 3rd on the waitlist", with Leave waitlist.
 * - approval: the organisers approve each request. Button "Request to join".
 * - requested: "Request sent".
 * - pay and paymentSent: a paid event (D127). Both buttons open the payment.
 * - cancelled: the organiser cancelled it.
 */
export type EventButtonState =
  | { kind: 'open' }
  | { kind: 'going' }
  | { kind: 'full'; capacity: number; waitlist?: boolean }
  | { kind: 'waitlisted'; position: number }
  | {
      kind: 'approval';
      /** Why it needs approval, for example "This event is women-only, so the organisers ...". */
      note: string;
    }
  | {
      kind: 'requested';
      /** Who answers, for example "Zara or Omar". */
      organisers: string;
    }
  /** On, or about to be, with room: button "Walk in" takes a place at once. */
  | { kind: 'walkIn'; placesLeft: number; until: string }
  /** They took one: Check in at the café, Route elsewhere, and a way to give it back. */
  | { kind: 'walkedIn'; near: boolean }
  /** A place at a paid event is held until the deadline, on this phone's clock. */
  | { kind: 'pay'; deadline: number | null }
  /** The organisers are looking at the screenshot. */
  | { kind: 'paymentSent' }
  | { kind: 'cancelled'; by?: string; date?: string }
  | { kind: 'now'; until: string }
  | { kind: 'over'; attended: boolean; xp?: number };

export type EventButtonKind = EventButtonState['kind'];

export type EventButtonProps = {
  state: EventButtonState;
  /**
   * The state's one action: Going, Cancel, Join waitlist, Leave waitlist, Request to join, Check
   * in or See what is next. Requested and cancelled have none.
   */
  onPress?: () => void;
  /** `walkedIn`: Check in, or Route away from the café. `onPress` gives the place back. */
  onCheckIn?: () => void;
  testID?: string;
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

/** Where you stand, in a line: "You are going", "Request sent" (3.7, 21.7). */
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

/** A state with nothing to tap, and what it means under it: cancelled, full, over (3.7, 21.7). */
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
function HeldBox({ deadline }: { deadline: number | null }) {
  const left = useTimeLeft(deadline);
  return (
    <View accessible accessibilityRole="text" style={styles.status}>
      <Icon icon={Clock} size="inline" color="caution" />
      <Text weight="semibold" tabular style={styles.flex}>
        {left === null ? 'Your place is held' : `Your place is held. ${timeLeftText(left)}`}
      </Text>
    </View>
  );
}

function Note({ children }: { children: string }) {
  return (
    <Text variant="small" color="textMuted">
      {children}
    </Text>
  );
}

/** The event page's main action and what it says about your place (board 3.7). */
export function EventButton({ state, onPress, onCheckIn, testID }: EventButtonProps) {
  return (
    <View testID={testID} style={styles.stack}>
      {(() => {
        switch (state.kind) {
          case 'open':
            return <Button label="Going" onPress={onPress} />;
          case 'going':
            return (
              <>
                <StatusBox icon={Check}>You are going</StatusBox>
                <Button label="Cancel" variant="secondary" size="compact" onPress={onPress} />
              </>
            );
          case 'full':
            if (state.waitlist === false) {
              return (
                <Note>
                  {`All ${state.capacity} places are taken. If someone cancels, you can say you are going here.`}
                </Note>
              );
            }
            return (
              <>
                <Note>
                  {`All ${state.capacity} places are taken. If someone cancels, the first person on the waitlist gets the place.`}
                </Note>
                <Button label="Join waitlist" onPress={onPress} />
              </>
            );
          case 'waitlisted':
            return (
              <>
                <StatusBox icon={Clock} iconColor="caution">
                  {`You are ${ordinal(state.position)} on the waitlist`}
                </StatusBox>
                <Button
                  label="Leave waitlist"
                  variant="secondary"
                  size="compact"
                  onPress={onPress}
                />
              </>
            );
          case 'approval':
            return (
              <>
                <Note>{state.note}</Note>
                <Button label="Request to join" onPress={onPress} />
              </>
            );
          case 'requested':
            return (
              <>
                <StatusBox icon={Send}>Request sent</StatusBox>
                <Note>
                  {`${state.organisers} will answer before the event.${PUSHES_WORK ? ' You will get a push either way.' : ''}`}
                </Note>
              </>
            );
          case 'walkIn':
            return (
              <>
                <StatusBox dot>{`Walk-ins until ${state.until}`}</StatusBox>
                <Button label="Walk in" onPress={onPress} />
                <Note>
                  {`${state.placesLeft} ${state.placesLeft === 1 ? 'place' : 'places'} left. Tap and you have one. The organisers hear that you are coming.`}
                </Note>
              </>
            );
          case 'walkedIn':
            return (
              <>
                <StatusBox icon={Check}>You have a place</StatusBox>
                <Button label={state.near ? 'Check in' : 'Route'} onPress={onCheckIn} />
                <Note>The barista scans your code at the counter, and then you are counted.</Note>
                <Button
                  label="Give the place back"
                  variant="secondary"
                  size="compact"
                  onPress={onPress}
                />
              </>
            );
          case 'pay':
            return (
              <>
                <HeldBox deadline={state.deadline} />
                <Button label="Pay for your place" onPress={onPress} />
              </>
            );
          case 'paymentSent':
            return (
              <>
                <StatusBox icon={Clock} iconColor="caution">
                  The organisers are looking at your payment
                </StatusBox>
                <Button
                  label="See your payment"
                  variant="secondary"
                  size="compact"
                  onPress={onPress}
                />
              </>
            );
          case 'cancelled':
            return (
              <StatusCard
                title="Event cancelled"
                tone="danger"
                note={
                  state.by && state.date
                    ? `${state.by} cancelled this event on ${state.date}. Nothing else is needed from you.`
                    : 'Nothing else is needed from you.'
                }
              />
            );
          case 'now':
            return (
              <>
                <StatusBox dot>{`On now, until ${state.until}`}</StatusBox>
                <Button label="Check in" onPress={onPress} />
                <Note>
                  The barista scans your code at the counter. You can come without a drink.
                </Note>
              </>
            );
          case 'over':
            return (
              <>
                <View accessible accessibilityRole="text" style={[styles.box, styles.overBox]}>
                  <View style={styles.flex}>
                    <Text weight="semibold">This event is over</Text>
                    {state.attended ? <Note>You were there.</Note> : null}
                  </View>
                  {state.attended && state.xp ? (
                    <Text weight="semibold" color="cyan" tabular>
                      {`+${state.xp} XP`}
                    </Text>
                  ) : null}
                </View>
                <Button
                  label="See what is next"
                  variant="secondary"
                  size="compact"
                  onPress={onPress}
                />
              </>
            );
        }
      })()}
    </View>
  );
}

const DOT = 10;

const styles = StyleSheet.create({
  stack: {
    gap: 10,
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
  overBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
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
});
