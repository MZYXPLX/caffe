// One hangout: before the starter has said yes (21.6), once they have (21.9), your own (21.10), and for
// somebody the team has not checked. The button at the bottom has six states (21.7).
//
// The place is on this screen and nowhere else, and only when the server gave it with this answer.
import { Calendar, Clock, EyeOff, Flag, MapPin, MessageCircle, Users } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { HangoutPage, Loaded, MyVerification } from '../../data';
import { hangoutArea, hangoutWhen, placesText, waitingText } from '../../lib/hangouts';
import { borderWidth, colors, radii, space } from '../../theme';
import { InfoRow, SectionTitle } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { PeopleScreen, PeopleTop, RowsCard, TopIcon } from '../people/parts';
import { NoticeBox, SavedLine } from '../states';
import { Button, Heading, Icon, Text } from '../ui';
import { PersonRow } from './parts';

export type HangoutActions = {
  onBack: () => void;
  onReport: () => void;
  onPerson: (id: string) => void;
  onVerify: () => void;
  onAsk: () => void;
  onWithdraw: () => void;
  onLeave: () => void;
  onChat: () => void;
  onRoute: () => void;
  onRequests: () => void;
  onChange: () => void;
  onCancel: () => void;
};

export function HangoutView({
  loaded,
  page,
  now,
  check,
  one = false,
  busy,
  error,
  ...act
}: {
  loaded: Loaded<unknown>;
  page: HangoutPage;
  now: Date;
  /** How the person's own check stands; null while it is read. */
  check: MyVerification['state'] | null;
  /** Opened from Start a hangout: one at a time. */
  one?: boolean;
  busy: boolean;
  error: string | null;
} & HangoutActions) {
  const { mine, starter, guests, place, status, locked } = page;
  const yours = mine === 'starter';
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  // What may have changed since is not said from an old answer.
  const places = old || status !== 'coming' ? null : placesText(page);
  const counted =
    page.going === null || page.people === null || old
      ? null
      : `${page.going} of ${page.people} going${places && places !== 'Full' ? `, ${places}` : ''}`;
  const where = place
    ? place.kind === 'cafe'
      ? `${place.cafe.name}, ${hangoutArea(page)}`
      : `${place.name}, ${hangoutArea(page)}`
    : hangoutArea(page);
  const waiting = yours && status === 'coming' && !old ? (page.waiting ?? 0) : 0;
  const chat = page.chatId !== null && (page.going ?? 0) > 0;

  return (
    <PeopleScreen
      testID="hangout"
      gap={space[5]}
      top={
        <PeopleTop
          onBack={act.onBack}
          right={
            yours || locked ? undefined : (
              <TopIcon
                icon={Flag}
                label="Report this hangout"
                onPress={act.onReport}
                testID="hangout-report"
              />
            )
          }
        />
      }
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="hangout-error" /> : null}
          {old ? null : yours ? (
            <Yours page={page} waiting={waiting} chat={chat} busy={busy} {...act} />
          ) : (
            <State page={page} check={check} chat={chat} busy={busy} {...act} />
          )}
        </View>
      }
    >
      <SavedLine loaded={loaded} what="this hangout" />
      {one ? (
        <NoticeBox
          icon={Clock}
          strong="One at a time."
          text="This hangout of yours is still to come. You can start another one after it."
          testID="hangout-one"
        />
      ) : null}
      <View style={styles.head}>
        {page.womenOnly ? (
          <Text variant="small" weight="semibold" testID="hangout-women">
            Women only
          </Text>
        ) : null}
        <Heading level="headline" accessibilityRole="header">
          {page.title}
        </Heading>
      </View>

      <View style={styles.card}>
        <InfoRow icon={Calendar} text={hangoutWhen(page, now)} />
        <View testID={place ? 'hangout-place' : 'hangout-area'}>
          <InfoRow icon={MapPin} text={where} divider />
        </View>
        {counted ? <InfoRow icon={Users} text={counted} divider /> : null}
        {place?.kind === 'cafe' && status !== 'over' ? (
          <Button
            variant="secondary"
            size="compact"
            label="Route"
            accessibilityLabel={`Route to ${place.cafe.name} in Google Maps`}
            onPress={act.onRoute}
            style={styles.route}
            testID="hangout-route"
          />
        ) : null}
      </View>
      {!place && (status === 'coming' || status === 'on') && !locked ? (
        <View style={styles.hidden} accessible accessibilityRole="text" testID="hangout-hidden">
          <Icon icon={EyeOff} size="small" color="textMuted" />
          <Text variant="small" color="textMuted" style={styles.flex}>
            {starter
              ? `Only the area shows now. You see the place once ${starter.name} says yes.`
              : 'Only the area shows.'}
          </Text>
        </View>
      ) : null}

      {waiting > 0 ? (
        <View style={styles.waiting} testID="hangout-waiting">
          <Text weight="semibold">{waitingText(waiting)}</Text>
          <Button label="Answer requests" onPress={act.onRequests} testID="hangout-requests" />
        </View>
      ) : null}

      {starter && !yours ? (
        <View>
          <SectionTitle>Started by</SectionTitle>
          <RowsCard>
            <PersonRow person={starter} onPress={() => act.onPerson(starter.id)} />
          </RowsCard>
        </View>
      ) : null}
      {guests.length > 0 ? (
        <View testID="hangout-guests">
          <SectionTitle>{mine === 'going' ? 'Also going' : 'Going'}</SectionTitle>
          <RowsCard>
            {guests.map((person, i) => (
              <PersonRow
                key={person.id}
                person={person}
                divider={i > 0}
                onPress={() => act.onPerson(person.id)}
              />
            ))}
          </RowsCard>
        </View>
      ) : null}
    </PeopleScreen>
  );
}

type Foot = { page: HangoutPage; chat: boolean; busy: boolean } & HangoutActions;

/** Your own: answering comes first, then the chat (21.10). */
function Yours({ page, waiting, chat, busy, ...act }: Foot & { waiting: number }) {
  if (page.status === 'cancelled') return <Line text="Hangout cancelled" id="cancelled" />;
  const coming = page.status === 'coming';
  return (
    <>
      {page.status === 'over' ? <Line text="Hangout over" id="over" /> : null}
      {chat ? (
        <Button
          variant={waiting > 0 ? 'secondary' : 'primary'}
          icon={MessageCircle}
          label="Open chat"
          onPress={act.onChat}
          testID="hangout-chat"
        />
      ) : null}
      {waiting === 0 && page.status !== 'over' ? (
        <Button
          variant="secondary"
          size="compact"
          label="Requests and people going"
          onPress={act.onRequests}
          testID="hangout-people"
        />
      ) : null}
      {coming ? (
        <View style={styles.pair}>
          <Button
            variant="secondary"
            size="compact"
            label="Change"
            disabled={busy}
            onPress={act.onChange}
            style={styles.half}
            testID="hangout-change"
          />
          <Button
            variant="destructive"
            size="compact"
            label="Cancel"
            disabled={busy}
            onPress={act.onCancel}
            style={styles.half}
            testID="hangout-cancel"
          />
        </View>
      ) : null}
    </>
  );
}

/** The six states (21.7), and the way to be checked. */
function State({
  page,
  check,
  chat,
  busy,
  ...act
}: Foot & { check: MyVerification['state'] | null }) {
  const name = page.starter?.name;
  switch (page.button) {
    case 'verify':
      return check === 'waiting' ? (
        <Line
          text="Our team is checking your video"
          note="You can ask to join once you are verified."
          id="checking"
        />
      ) : (
        <>
          <Text variant="small" color="textMuted">
            Only people our team has checked can join a hangout, or see when it starts.
          </Text>
          <Button
            label="Verify it's you"
            disabled={busy}
            onPress={act.onVerify}
            testID="hangout-verify"
          />
        </>
      );
    case 'ask':
      return (
        <>
          <Text variant="small" color="textMuted">
            {`${name ?? 'The starter'} sees your first name, your photo and the communities you show.`}
          </Text>
          <Button label="Ask to join" disabled={busy} onPress={act.onAsk} testID="hangout-ask" />
        </>
      );
    case 'requestSent':
      return (
        <>
          <Line
            text="Request sent"
            note={`${name ?? 'The starter'} answers each person.`}
            id="sent"
          />
          <Button
            variant="secondary"
            size="compact"
            label="Withdraw"
            disabled={busy}
            onPress={act.onWithdraw}
            testID="hangout-withdraw"
          />
        </>
      );
    case 'youAreGoing':
      return (
        <>
          <Line text="You are going" id="going" />
          {chat ? (
            <Button
              icon={MessageCircle}
              label="Open chat"
              onPress={act.onChat}
              testID="hangout-chat"
            />
          ) : null}
          <Button
            variant="destructive"
            size="compact"
            label="Leave"
            disabled={busy}
            onPress={act.onLeave}
            testID="hangout-leave"
          />
        </>
      );
    case 'full':
      return <Line text="Full" note="It opens again when someone leaves." id="full" />;
    case 'cancelled':
      return <Line text="Hangout cancelled" id="cancelled" />;
    case 'over':
      return <Line text="Hangout over" id="over" />;
    default:
      // Declined, or taken out: no reason, and no button.
      return <Line text="There is no place for you in this hangout" id="declined" />;
  }
}

const Line = ({ text, note, id }: { text: string; note?: string; id: string }) => (
  <View accessible accessibilityLiveRegion="polite" testID={`hangout-is-${id}`}>
    <Text weight="semibold">{text}</Text>
    {note ? (
      <Text variant="small" color="textMuted">
        {note}
      </Text>
    ) : null}
  </View>
);

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: space[1] },
  card: { paddingHorizontal: space[4], borderRadius: radii.card, backgroundColor: colors.surface },
  route: { marginBottom: space[4] },
  hidden: { flexDirection: 'row', gap: space[2] },
  waiting: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.caution,
    backgroundColor: colors.surface,
  },
  bottom: { paddingTop: space[3], gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, minWidth: 0 },
});
