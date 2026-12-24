// Manage one event (13.7): places taken, what the café gives, and the organiser's tools. Cancel
// event asks first (13.9): it cannot be undone. The door QR opens the community, ready to join; it
// never checks anyone in.
import type { LucideIcon } from 'lucide-react-native';
import {
  Banknote,
  CalendarDays,
  ChevronRight,
  Clock,
  Megaphone,
  Pencil,
  QrCode as QrIcon,
  ReceiptText,
  Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { OrganiserEvent } from '../../data';
import { clock, daysBetween } from '../../lib/dates';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { Button, Heading, Icon, PressableScale, QrCode, Text } from '../ui';
import { hostName, shortDay, whenText } from './copy';
import { Input, Notice, OrganiserScreen, PlacesTaken, Segments } from './parts';
import { timeRange } from '../communities/format';

function ToolRow({
  icon,
  title,
  line,
  onPress,
  first,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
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
        <Text weight="semibold">{title}</Text>
        <Text variant="small" color="textMuted">
          {line}
        </Text>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

/** "Women only · you approve each person · no walk-ins". */
export const whoText = ({
  audience,
  approval,
  walkIns,
}: Pick<OrganiserEvent, 'audience' | 'approval' | 'walkIns'>) =>
  [
    audience === 'women' ? 'Women only' : 'Open to all',
    approval ? 'you approve each person' : null,
    walkIns ? 'walk-ins welcome' : 'no walk-ins',
  ]
    .filter(Boolean)
    .join(' · ');

/** "Thu 29 Oct, 9 to 11 pm · Juniper". */
export const eventLine = (event: OrganiserEvent) =>
  `${shortDay(event.startsAt)}, ${timeRange(new Date(event.startsAt), new Date(event.endsAt))} · ${event.cafe.name}`;

/** "tonight at 9 pm", "tomorrow at 7 pm", "on Sat 14 Nov at 5 pm". */
function whenSpoken(startsAt: string, now: number): string {
  const start = new Date(startsAt);
  const days = daysBetween(new Date(now), start);
  const at = clock(start);
  if (days === 0) return `${start.getHours() >= 17 ? 'tonight' : 'today'} at ${at}`;
  if (days === 1) return `tomorrow at ${at}`;
  return `on ${shortDay(startsAt)} at ${at}`;
}

const capital = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;

/** What 13.9 says will happen. */
export function cancelText(event: OrganiserEvent, now: number, pushes = true): string {
  if (!pushes) {
    return `${event.title}, ${whenSpoken(event.startsAt, now)}. The event page will say it is cancelled. You cannot bring it back.`;
  }
  const going = event.going;
  const who =
    going === 0
      ? `${capital(hostName(event))} gets`
      : `${going === 1 ? 'The 1 person' : `All ${going} people`} going and ${hostName(event)} get`;
  const waiting = event.waitlist + event.pending;
  const also = waiting > 0 ? ` So do the ${waiting} waiting for a place.` : '';
  return `${event.title}, ${whenSpoken(event.startsAt, now)}. ${who} a push straight away.${also} You cannot bring it back.`;
}

export function ManageEventView({
  event,
  now,
  inviteLink,
  community,
  whole = true,
  pushes = whole,
  price = null,
  payments = null,
  paid = 0,
  showCancel,
  cancelling,
  error,
  onBack,
  onVerify,
  onChange,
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
  inviteLink: string | null;
  community: string;
  /** False leaves out the door QR (not on the server yet). */
  whole?: boolean;
  /** Whether an announcement and a cancelled event go out as a push. */
  pushes?: boolean;
  /** "Free" or "Rs 500 for a place"; null where this organiser sets no prices (D127). */
  price?: string | null;
  /** What waits at the payments; null where there are none. */
  payments?: string | null;
  /** How many people sent a payment and would be owed a refund. */
  paid?: number;
  showCancel: boolean;
  cancelling: boolean;
  error: string | null;
  onBack: () => void;
  onVerify: () => void;
  onChange: () => void;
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
  const Cafe = capital(cafe);
  const accepted = event.state === 'confirmed';
  const { approval } = event;
  const on = now >= Date.parse(event.startsAt) - 30 * 60_000 && now < Date.parse(event.endsAt);
  const chip = accepted ? `Accepted by ${cafe}` : `Waiting for ${cafe}`;

  return (
    <OrganiserScreen
      testID="manage-event"
      top={{ onBack, title: 'Your events' }}
      bottom={
        <Button
          label="Cancel event"
          variant="destructive"
          onPress={onCancelOpen}
          testID="manage-cancel"
        />
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">{event.title}</Heading>
        <Text variant="small" color="textMuted">
          {eventLine(event)}
        </Text>
      </View>

      <View style={styles.card}>
        <PlacesTaken
          going={event.going}
          capacity={event.capacity}
          right={
            <View style={styles.chip}>
              <Text variant="label" weight="semibold" color={accepted ? 'text' : 'caution'}>
                {chip}
              </Text>
            </View>
          }
        />
        {event.waitlist > 0 ? (
          <Text variant="small" color="textMuted">{`${event.waitlist} on the waitlist`}</Text>
        ) : null}
        {on && accepted ? (
          <Text variant="small" weight="semibold" testID="manage-scanned">
            {`${event.attended} scanned in so far`}
          </Text>
        ) : null}
        {event.perk === 'double_punch' ? (
          <Text variant="small" color="pink">{`${Cafe} gives a double punch at this event.`}</Text>
        ) : accepted ? (
          whole ? (
            <Text variant="small" color="textMuted">{`${Cafe} has not set an event perk.`}</Text>
          ) : null
        ) : (
          <Text variant="small" color="textMuted">
            {`${Cafe} answers by ${shortDay(event.answerBy)}, ${clock(new Date(event.answerBy))}. No answer means no.`}
          </Text>
        )}
      </View>

      {event.change ? (
        <Notice icon={Clock} tone="caution" testID="manage-change-waiting">
          {`New time sent to ${event.verification ? cafe : event.change.cafe.name}: ${whenText(event.change, now)}. The old time stands until it says yes.`}
        </Notice>
      ) : null}

      {event.verification ? (
        <View style={styles.card} testID="manage-verify">
          <Text variant="small">
            You see the area only. Verify to see where your event is and to change its details.
          </Text>
          <Button label="Verify to see where" onPress={onVerify} testID="manage-verify-button" />
        </View>
      ) : null}

      <Text variant="small" color="textMuted" testID="manage-who">
        {whoText(event)}
      </Text>

      <View style={styles.tools}>
        <ToolRow
          first
          icon={Pencil}
          title="Change details"
          line={
            event.locked
              ? 'Places, walk-ins or description. Time and café are locked'
              : 'Time, café, places, walk-ins or description'
          }
          onPress={onChange}
          testID="manage-change"
        />
        {approval ? (
          <ToolRow
            first={false}
            icon={Users}
            title="Who wants to join"
            line={
              event.pending === 0
                ? 'Nobody is waiting'
                : `${event.pending} ${event.pending === 1 ? 'person is' : 'people are'} waiting for you`
            }
            onPress={onRequests}
            testID="manage-requests"
          />
        ) : null}
        {price !== null ? (
          <ToolRow
            first={false}
            icon={Banknote}
            title="Price"
            line={price}
            onPress={() => onPrice?.()}
            testID="manage-price"
          />
        ) : null}
        {payments !== null ? (
          <ToolRow
            first={false}
            icon={ReceiptText}
            title="Payments"
            line={payments}
            onPress={() => onPayments?.()}
            testID="manage-payments"
          />
        ) : null}
        {/* On the server an event is not shown or announced until the café says yes. */}
        {whole || accepted ? (
          <ToolRow
            first={false}
            icon={Megaphone}
            title="Announce it"
            line={pushes ? 'A push to members and followers' : 'An announcement on your page'}
            onPress={onAnnounce}
            testID="manage-announce"
          />
        ) : null}
        {whole ? (
          <ToolRow
            first={false}
            icon={QrIcon}
            title="Door QR"
            line="Opens your community page, ready to join"
            onPress={() => setQr(true)}
            testID="manage-qr"
          />
        ) : null}
        {whole || accepted ? (
          <ToolRow
            first={false}
            icon={CalendarDays}
            title="See the event page"
            line="What everyone else sees"
            onPress={onEventPage}
            testID="manage-page"
          />
        ) : null}
      </View>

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
          {`Put it by the door. It opens ${community} on Commotion, ready to join. It does not check anyone in: only a barista's scan does.`}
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

export const styles = StyleSheet.create({
  head: {
    gap: space[1],
  },
  card: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chip: {
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  tools: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  tool: {
    minHeight: tapTarget.regular,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  reason: {
    gap: space[2],
  },
  qr: {
    alignItems: 'center',
  },
});
