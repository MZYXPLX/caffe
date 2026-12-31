// Manage one event: before the doors (13.18), while it is on (13.7) and after it (11.8). How many are going, are
// here or came, or what the café said, and the host's tools. Scanning opens 30 minutes before the start; marking
// by hand works until 24 hours after the end, and then the number is final. Cancel event asks first (13.9): it
// cannot be undone. The door QR opens the community, ready to join; it never checks anyone in.
import type { LucideIcon } from 'lucide-react-native';
import {
  Banknote,
  Calendar,
  ChevronRight,
  Clock,
  Megaphone,
  Pencil,
  QrCode as QrIcon,
  ReceiptText,
  ScanLine,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Door, DoorCount, OrganiserEvent } from '../../data';
import { clock, daysBetween } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { borderWidth, circle, colors, HEADING_MAX_FONT_SCALE, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { timeRange } from '../communities/format';
import { CANCELLED, doorTimes, opensText, OVER, untilWhen } from '../door/copy';
import { HowMany } from '../door/HowMany';
import { Button, Heading, Icon, PartsText, PressableScale, QrCode, Text } from '../ui';
import { eventStatus, hostName, shortDay, stateAt, untilText, whenText } from './copy';
import { Input, Notice, OrganiserScreen, Segments } from './parts';

function ToolRow({
  icon,
  title,
  line,
  waits = false,
  onPress,
  first,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
  /** Somebody waits for the host there. */
  waits?: boolean;
  onPress: () => void;
  first: boolean;
  testID: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      onPress={onPress}
      style={[styles.tool, first ? null : styles.divider]}
      testID={testID}
    >
      <Icon icon={icon} size="inline" />
      <View style={styles.flex}>
        <Text>{title}</Text>
        <Text
          variant="label"
          weight={waits ? 'semibold' : 'regular'}
          color={waits ? 'caution' : 'textMuted'}
        >
          {line}
        </Text>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

/** "Thu 29 Oct, 9 to 11 pm · Juniper". */
export const eventLine = (event: Pick<OrganiserEvent, 'startsAt' | 'endsAt' | 'cafe'>) =>
  `${shortDay(event.startsAt)}, ${timeRange(new Date(event.startsAt), new Date(event.endsAt))} · ${event.cafe.name}`;

/** "tonight at 9 pm", "tomorrow at 7 pm", "on Sat 14 Nov at 5 pm". */
function whenSpoken(startsAt: string, now: number): string {
  const start = new Date(startsAt);
  const days = daysBetween(new Date(now), start);
  const at = clock(start);
  if (days === 0) return `${lahore(start).hour >= 17 ? 'tonight' : 'today'} at ${at}`;
  if (days === 1) return `tomorrow at ${at}`;
  return `on ${shortDay(startsAt)} at ${at}`;
}

const capital = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;

/** What 13.9 says will happen. A café without a punch card has nobody to tell. */
export function cancelText(event: OrganiserEvent, now: number, pushes = true): string {
  const what = `${event.title}, ${whenSpoken(event.startsAt, now)}.`;
  const last = 'You cannot bring it back.';
  if (!pushes) return `${what} The event page will say it is cancelled. ${last}`;
  const { going } = event;
  const people = going > 0 ? `${going === 1 ? 'The 1 person' : `All ${going} people`} going` : null;
  const cafe = event.cafeHasCard === false ? null : hostName(event);
  const told = [people, cafe].filter(Boolean).join(' and ');
  const waiting = event.waitlist + event.pending;
  if (!told && waiting === 0) return `${what} Nobody is going yet. ${last}`;
  const one = told === cafe || (going === 1 && !cafe);
  const first = told
    ? ` ${capital(told)} ${one ? 'gets' : 'get'} a push straight away.`
    : ` The ${waiting} waiting for a place ${waiting === 1 ? 'gets' : 'get'} a push straight away.`;
  const also = told && waiting > 0 ? ` So do the ${waiting} waiting for a place.` : '';
  return `${what}${first}${also} ${last}`;
}

/**
 * An event that ended more than a day ago. It has left the list of the hosts' events, and a notice may still lead
 * here: how many came, for good.
 */
export function PastEventView({
  door: { event, here, guests },
  onBack,
  onEventPage,
}: {
  door: Door;
  onBack: () => void;
  onEventPage: () => void;
}) {
  const cancelled = event.phase === 'cancelled';
  return (
    <OrganiserScreen
      testID="manage-event"
      top={{ onBack, title: 'Your events' }}
      bottom={
        cancelled || guests === 0 ? undefined : (
          <HowMany count={{ here, guests }} over testID="manage-came" />
        )
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">{event.title}</Heading>
        <PartsText variant="small" color="textMuted" tabular>
          {eventLine(event)}
        </PartsText>
      </View>
      <Text weight="semibold" testID="manage-over">
        {cancelled ? CANCELLED : OVER}
      </Text>
      <ToolRow
        icon={Calendar}
        title="See the event page"
        line="What everyone else sees"
        onPress={onEventPage}
        first
        testID="manage-page"
      />
    </OrganiserScreen>
  );
}

export function ManageEventView({
  event,
  now,
  count = null,
  inviteLink,
  community,
  pushes = true,
  price = null,
  payments = null,
  paymentsWait = false,
  paid = 0,
  again = false,
  showCancel,
  cancelling,
  error,
  onBack,
  onVerify,
  onScan,
  onMark,
  onChange,
  onAgain,
  onAnnounce,
  onRequests,
  onEventPage,
  onShareQr,
  onPrice,
  onPayments,
  onCancelOpen,
  onCancelClose,
  onCancel,
}: {
  event: OrganiserEvent;
  now: number;
  /** How many are here, of everybody with a place, from any host's phone. Null until it is known. */
  count?: DoorCount | null;
  inviteLink: string | null;
  community: string;
  /** Whether an announcement and a cancelled event go out as a push. */
  pushes?: boolean;
  /** "Free" or "Rs 500 for a place"; null where this organiser sets no prices (D127). */
  price?: string | null;
  /** What waits at the payments; null where there are none. */
  payments?: string | null;
  /** Something at the payments waits for the host: it reads in amber, as in the list (13.6). */
  paymentsWait?: boolean;
  /** How many people sent a payment and would be owed a refund. */
  paid?: number;
  /** The café said no or did not answer, and no other one was asked yet. */
  again?: boolean;
  showCancel: boolean;
  cancelling: boolean;
  error: string | null;
  onBack: () => void;
  onVerify: () => void;
  onScan: () => void;
  onMark: () => void;
  onChange: () => void;
  onAgain: () => void;
  onAnnounce: () => void;
  onRequests: () => void;
  onEventPage: () => void;
  onShareQr: () => void;
  onPrice?: () => void;
  onPayments?: () => void;
  onCancelOpen: () => void;
  onCancelClose: () => void;
  onCancel: (reason: string, scope: 'one' | 'rest') => void;
}) {
  const [qr, setQr] = useState(false);
  const [reason, setReason] = useState('');
  const [scope, setScope] = useState<'one' | 'rest'>('one');
  const cafe = hostName(event);
  const state = stateAt(event, now);
  const status = eventStatus(event, now);
  const { opens, ends, marksUntil } = doorTimes(event);
  const over = state === 'done' || (state === 'confirmed' && now >= ends);
  const live = state === 'confirmed' && !over;
  const waits = state === 'requested';
  const refused = state === 'declined' || state === 'lapsed';
  const started = now >= Date.parse(event.startsAt);
  const on = live && started;
  const mayCancel = (live || waits) && !started;
  // Whoever is not verified sees no guest of theirs, so has no door.
  const door = event.verification
    ? null
    : over
      ? 'over'
      : !live
        ? null
        : now < opens
          ? 'closed'
          : 'open';
  // Until the first answer, what the list of their events said.
  const { here, guests } = count ?? { here: event.attended, guests: event.going };

  const tools = [
    // Whoever waits for the host comes first.
    event.approval && live
      ? {
          icon: Users,
          title: 'Who wants to join',
          line:
            event.pending === 0
              ? 'Nobody is waiting'
              : `${event.pending} ${event.pending === 1 ? 'person is' : 'people are'} waiting for you`,
          waits: event.pending > 0,
          onPress: onRequests,
          testID: 'manage-requests',
        }
      : null,
    payments !== null
      ? {
          icon: ReceiptText,
          title: 'Payments',
          line: payments,
          waits: paymentsWait,
          onPress: () => onPayments?.(),
          testID: 'manage-payments',
        }
      : null,
    // An event is not shown or announced until the café says yes.
    live || over
      ? {
          icon: Megaphone,
          title: 'Announce it',
          line: pushes ? 'A push to members and followers' : 'An announcement on your page',
          onPress: onAnnounce,
          testID: 'manage-announce',
        }
      : null,
    live || waits
      ? {
          icon: Pencil,
          title: 'Change details',
          line: event.locked ? 'Places or description' : 'Time, café, places or description',
          onPress: onChange,
          testID: 'manage-change',
        }
      : null,
    price !== null && (live || waits)
      ? {
          icon: Banknote,
          title: 'Price',
          line: price,
          onPress: () => onPrice?.(),
          testID: 'manage-price',
        }
      : null,
    live
      ? {
          icon: QrIcon,
          title: 'Door QR',
          line: 'Opens your community page, ready to join',
          onPress: () => setQr(true),
          testID: 'manage-qr',
        }
      : null,
    live || over
      ? {
          icon: Calendar,
          title: 'See the event page',
          line: 'What everyone else sees',
          onPress: onEventPage,
          testID: 'manage-page',
        }
      : null,
  ].filter((tool) => tool !== null);

  const cancel = mayCancel ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cancel event"
      onPress={onCancelOpen}
      style={({ pressed }) => [styles.cancel, pressed ? styles.pressed : null]}
      testID="manage-cancel"
    >
      <Text weight="semibold" color="danger">
        Cancel event
      </Text>
    </Pressable>
  ) : null;

  let bottom: ReactNode = cancel ?? undefined;
  if (again) {
    bottom = <Button label="Pick another café" onPress={onAgain} testID="manage-again" />;
  } else if (door === 'closed' || door === 'open') {
    bottom = (
      <View style={styles.bottom}>
        {door === 'closed' ? (
          <Text
            variant={daysBetween(new Date(now), new Date(opens)) === 0 ? 'code' : 'small'}
            maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}
            testID="manage-opens"
          >
            {opensText(opens, now)}
          </Text>
        ) : guests > 0 ? (
          <HowMany count={{ here, guests }} testID="manage-here" />
        ) : null}
        <Button
          label="Scan tickets"
          icon={ScanLine}
          disabled={door === 'closed'}
          onPress={onScan}
          testID="manage-scan"
        />
        {cancel ? <View style={styles.cancelBelow}>{cancel}</View> : null}
      </View>
    );
  } else if (door === 'over' && guests > 0) {
    bottom = (
      <View style={styles.bottom}>
        <View style={styles.came}>
          <HowMany count={{ here, guests }} over testID="manage-came" />
          {now < marksUntil ? (
            <Text variant="small" color="textMuted" testID="manage-marks">
              {`You can mark people who weren't scanned until ${untilWhen(marksUntil, now)}.`}
            </Text>
          ) : null}
        </View>
        {now < marksUntil ? (
          <Button
            label="Mark by hand"
            variant="secondary"
            icon={UserCheck}
            onPress={onMark}
            testID="manage-mark"
          />
        ) : null}
      </View>
    );
  }

  return (
    <OrganiserScreen testID="manage-event" top={{ onBack, title: 'Your events' }} bottom={bottom}>
      <View style={styles.head}>
        <Heading accessibilityRole="header">{event.title}</Heading>
        <PartsText variant="small" color="textMuted" tabular>
          {eventLine(event)}
        </PartsText>
      </View>

      <View style={styles.stands} accessibilityLiveRegion="polite">
        {over ? (
          <Text weight="semibold" testID="manage-over">
            {OVER}
          </Text>
        ) : live ? (
          <>
            {on ? (
              <View style={styles.on}>
                <View style={styles.dot} />
                <Text weight="semibold" style={styles.onWords} testID="manage-on">
                  {`On now, until ${clock(new Date(event.endsAt))}`}
                </Text>
              </View>
            ) : null}
            {/* While it is on, how many are here says more. */}
            {on && door === 'open' && guests > 0 ? null : (
              <Text weight="semibold" tabular testID="manage-going">
                {`${event.going} of ${event.capacity} going`}
              </Text>
            )}
            {event.waitlist > 0 ? (
              <Text variant="small" color="textMuted" tabular>
                {`${event.waitlist} on the waitlist`}
              </Text>
            ) : null}
            {event.perk === 'double_punch' ? (
              <Text variant="small" color="pink" style={styles.perk} testID="manage-perk">
                {`${capital(cafe)} gives a double punch at this event.`}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Text weight="semibold" color={status.tone} testID="manage-state">
              {status.text}
            </Text>
            {waits ? (
              <Text variant="small" color="textMuted">
                No answer means no. Members hear about it once the café says yes.
              </Text>
            ) : null}
            {state === 'declined' && event.declineReason ? (
              <Text variant="small">{event.declineReason}</Text>
            ) : null}
            {refused && !again ? (
              <Text variant="small" color="textMuted">
                You picked another café for it since.
              </Text>
            ) : null}
          </>
        )}
      </View>

      {live && event.change ? (
        <Notice icon={Clock} tone="caution" testID="manage-change-waiting">
          {`${event.verification ? capital(cafe) : event.change.cafe.name} has until ${untilText(event.change.answerBy)} to answer: ${whenText(event.change, now)}. Until it says yes, nothing changes.`}
        </Notice>
      ) : null}

      {event.verification ? (
        <View style={styles.verify} testID="manage-verify">
          <Text variant="small">
            You see the area only. Verify to see where your event is and to change its details.
          </Text>
          <Button label="Verify to see where" onPress={onVerify} testID="manage-verify-button" />
        </View>
      ) : null}

      {tools.length > 0 ? (
        <View>
          {tools.map((tool, i) => (
            <ToolRow key={tool.testID} first={i === 0} {...tool} />
          ))}
        </View>
      ) : null}

      <AskSheet
        visible={showCancel}
        title="Cancel this event?"
        onClose={onCancelClose}
        testID="cancel-sheet"
      >
        <Text variant="small">{cancelText(event, now, pushes)}</Text>
        {paid > 0 ? (
          <Text variant="small" color="caution" testID="cancel-refunds">
            {`${paid === 1 ? '1 person' : `${paid} people`} sent you a payment. You owe ${paid === 1 ? 'them' : 'each of them'} a full refund, and the list shows who.`}
          </Text>
        ) : null}
        {event.repeat && event.repeat !== 'none' ? (
          <Segments
            label="Which events"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'one', label: 'Only this one' },
              { value: 'rest', label: 'All that are left' },
            ]}
            testID="cancel-scope"
          />
        ) : null}
        <View style={styles.reason}>
          <Text variant="small" weight="semibold">
            Reason (optional)
          </Text>
          <Input
            value={reason}
            onChange={setReason}
            label="Reason, optional"
            placeholder={pushes ? 'Goes in the push' : 'Shows on the event page'}
            max={200}
            lines={2}
            testID="cancel-reason"
          />
        </View>
        {error ? (
          <Text variant="small" color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button
          label="Cancel event"
          variant="destructive"
          disabled={cancelling}
          onPress={() => onCancel(reason, scope)}
          testID="cancel-confirm"
        />
        <Button
          label="Keep event"
          variant="secondary"
          onPress={onCancelClose}
          testID="cancel-keep"
        />
      </AskSheet>

      <AskSheet visible={qr} title="Door QR" onClose={() => setQr(false)} testID="qr-sheet">
        <Text variant="small" color="textMuted">
          {`Put it by the door. It opens ${community} on Commotion, ready to join. It does not check anyone in.`}
        </Text>
        {inviteLink ? (
          <View style={styles.qr}>
            <QrCode
              value={inviteLink}
              size={220}
              accessibilityLabel={`QR code that opens ${community}`}
              testID="door-qr"
            />
          </View>
        ) : (
          <Text variant="small" color="danger">
            This community has no invite link yet. The Commotion team adds one.
          </Text>
        )}
        {inviteLink ? (
          <Button
            label="Share or print"
            variant="secondary"
            onPress={onShareQr}
            testID="qr-share"
          />
        ) : null}
        <Button label="Done" variant="quiet" onPress={() => setQr(false)} testID="qr-done" />
      </AskSheet>
    </OrganiserScreen>
  );
}

const DOT = 10;

export const styles = StyleSheet.create({
  head: {
    gap: 6,
  },
  stands: {
    gap: space[1],
  },
  perk: {
    marginTop: space[1],
  },
  bottom: {
    gap: space[4],
  },
  came: {
    gap: 10,
  },
  /** Nearer to the button than the number is. */
  cancelBelow: {
    marginTop: -space[2],
  },
  on: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  onWords: {
    flexShrink: 1,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: circle(DOT),
    backgroundColor: colors.text,
  },
  verify: {
    gap: space[3],
  },
  tool: {
    minHeight: 64,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  cancel: {
    minHeight: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
  reason: {
    gap: space[2],
  },
  qr: {
    alignItems: 'center',
  },
});
