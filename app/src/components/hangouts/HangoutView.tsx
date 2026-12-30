// One hangout: before the starter has said yes (21.6), once they have (21.9), your own (21.10), and for
// somebody the team has not checked. The part at the bottom has six states (21.7).
//
// The place is on this screen and nowhere else, and only when the server gave it with this answer.
import {
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Flag,
  MapPin,
  MessageSquare,
  Navigation,
  Send,
  Users,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { HangoutPage, Loaded, MyVerification } from '../../data';
import { clock, shortDay } from '../../lib/dates';
import { PUSHES_WORK } from '../../lib/firstVersion';
import { hangoutArea, hangoutWhen, nameList, waitingText } from '../../lib/hangouts';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { PeopleScreen, PeopleTop, TopIcon } from '../people/parts';
import { NoticeBox, SavedLine } from '../states';
import {
  Button,
  Heading,
  Icon,
  NotYet,
  PressableScale,
  StatusBox,
  StatusCard,
  Text,
  useLargeText,
} from '../ui';
import { HangoutFact, peopleText, PersonRow, SectionHead, styles as parts, Tag } from './parts';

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
  waiting: asked = null,
  you,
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
  /** Your own: the first names of who waits. Null while they are read. */
  waiting?: string[] | null;
  /** The person who looks: their picture, in their own row among who is going. */
  you: ReactNode;
  /** Opened from Start a hangout: one at a time. */
  one?: boolean;
  busy: boolean;
  error: string | null;
} & HangoutActions) {
  const large = useLargeText();
  const { mine, starter, guests, place, status, locked, people, going, placesLeft } = page;
  const yours = mine === 'starter';
  const inIt = mine === 'going';
  const ahead = status === 'coming' || status === 'on';
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  // What may have changed since is not said from an old answer.
  const counted =
    old || !ahead || people === null
      ? null
      : yours || inIt
        ? going === null
          ? null
          : `${going} of ${people} going`
        : placesLeft === null
          ? null
          : placesLeft === 0
            ? 'No places left'
            : `${placesLeft} of ${people} places left`;
  const area = hangoutArea(page);
  const waiting = yours && status === 'coming' && !old ? (page.waiting ?? 0) : 0;
  const chat = page.chatId !== null && (going ?? 0) > 0;
  const here = guests.length + (inIt ? 1 + (starter ? 1 : 0) : 0);

  const foot = (
    <View style={styles.foot}>
      {error ? <ErrorLine text={error} testID="hangout-error" /> : null}
      {old ? null : yours ? (
        <Yours page={page} waiting={waiting} chat={chat} busy={busy} {...act} />
      ) : (
        <State page={page} check={check} busy={busy} {...act} />
      )}
    </View>
  );

  return (
    <PeopleScreen
      testID="hangout"
      gap={styles.page.gap}
      top={
        <PeopleTop
          onBack={act.onBack}
          right={
            yours ? (
              <View style={styles.yours}>
                <Tag>You started it</Tag>
              </View>
            ) : locked ? undefined : (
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
      // With large text it is the last thing on the page, or nothing else would have room (21.24).
      bottom={large ? undefined : foot}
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
      {page.womenOnly ? <Tag testID="hangout-women">Women only</Tag> : null}
      <View style={styles.head}>
        <Heading level="cafeName" accessibilityRole="header">
          {page.title}
        </Heading>
        <Text variant="small" color="textMuted" tabular>
          {people === null ? 'A hangout' : `A hangout · ${people} people at most`}
        </Text>
      </View>

      <View style={styles.card}>
        <HangoutFact icon={Calendar} text={hangoutWhen(page, now)} />
        {place ? (
          <HangoutFact icon={MapPin} {...whereOf(place, area, yours)} testID="hangout-place" />
        ) : (
          <HangoutFact
            icon={MapPin}
            text={area}
            note={ahead && !locked ? hiddenText(starter?.name) : null}
            testID="hangout-area"
          />
        )}
        {counted ? <HangoutFact icon={Users} text={counted} /> : null}
      </View>

      {inIt && ahead && !old && (chat || place?.kind === 'cafe') ? (
        <View style={styles.actions}>
          {chat ? (
            <Button
              icon={MessageSquare}
              label="Open chat"
              onPress={act.onChat}
              testID="hangout-chat"
            />
          ) : null}
          {place?.kind === 'cafe' ? (
            <Button
              variant="secondary"
              size="compact"
              icon={Navigation}
              label="Route"
              accessibilityLabel={`Route to ${place.cafe.name} in Google Maps`}
              onPress={act.onRoute}
              testID="hangout-route"
            />
          ) : null}
        </View>
      ) : null}

      {waiting > 0 ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityHint="Opens who wants to join"
          onPress={act.onRequests}
          style={[styles.card, styles.waiting]}
          testID="hangout-waiting"
        >
          <View style={styles.flex}>
            <Text weight="semibold">{waitingText(waiting)}</Text>
            {asked ? (
              <Text variant="small" color="textMuted">
                {nameList(asked)}
              </Text>
            ) : (
              <NotYet width={120} height={20} />
            )}
          </View>
          <Icon icon={ChevronRight} size="inline" color="textMuted" />
        </PressableScale>
      ) : null}

      {starter && !yours && !inIt ? (
        <View>
          <SectionHead title="Started by" />
          <View style={parts.people}>
            <PersonRow person={starter} onPress={() => act.onPerson(starter.id)} />
          </View>
        </View>
      ) : null}
      {here > 0 ? (
        <View testID="hangout-guests">
          <SectionHead title={yours ? 'Going' : 'Who is going'} right={peopleText(here)} />
          <View style={parts.people}>
            {inIt && starter ? (
              <PersonRow person={starter} started onPress={() => act.onPerson(starter.id)} />
            ) : null}
            {guests.map((person) => (
              <PersonRow key={person.id} person={person} onPress={() => act.onPerson(person.id)} />
            ))}
            {inIt ? (
              <View style={styles.you}>
                {you}
                <Text weight="semibold">You</Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {large ? foot : null}
    </PeopleScreen>
  );
}

/** What the check is, in one line (21.42). */
export const VERIFY_ONCE = 'Verify once, with a picture and a short video, to join.';

const hiddenText = (starter: string | undefined) =>
  starter ? `You see the exact place once ${starter} accepts you.` : 'Only the area shows.';

/** The place in words, and what there is to say about it: the address, or who else reads it. */
function whereOf(place: NonNullable<HangoutPage['place']>, area: string, yours: boolean) {
  if (yours) {
    const name = place.kind === 'cafe' ? place.cafe.name : place.name;
    return { text: `${name}, ${area}`, note: 'Only people you accept see the place.' };
  }
  if (place.kind === 'elsewhere') return { text: place.name, note: area };
  const { name, address } = place.cafe;
  return { text: name, note: [address, area].filter(Boolean).join(', ') };
}

type Foot = { page: HangoutPage; busy: boolean } & HangoutActions;

/** Your own: answering comes first, then the chat (21.10). */
function Yours({ page, waiting, chat, busy, ...act }: Foot & { waiting: number; chat: boolean }) {
  const large = useLargeText();
  if (page.status === 'cancelled') {
    return (
      <StatusCard
        title="Hangout cancelled"
        tone="danger"
        note="Nothing else is needed from you."
        testID="hangout-is-cancelled"
      />
    );
  }
  return (
    <>
      {page.status === 'over' ? <Over page={page} /> : null}
      {waiting > 0 ? (
        <Button
          label={waiting === 1 ? 'Answer 1 request' : `Answer ${waiting} requests`}
          onPress={act.onRequests}
          testID="hangout-requests"
        />
      ) : null}
      {chat ? (
        <Button
          variant={waiting > 0 ? 'secondary' : 'primary'}
          size={waiting > 0 ? 'compact' : 'regular'}
          icon={MessageSquare}
          label="Open chat"
          onPress={act.onChat}
          testID="hangout-chat"
        />
      ) : null}
      {page.status === 'coming' ? (
        <View style={large ? styles.actions : styles.pair}>
          <Button
            variant="secondary"
            size="compact"
            label="Change"
            disabled={busy}
            onPress={act.onChange}
            style={large ? undefined : styles.half}
            testID="hangout-change"
          />
          <Button
            variant="destructive"
            size="compact"
            label="Cancel"
            disabled={busy}
            onPress={act.onCancel}
            style={large ? undefined : styles.half}
            testID="hangout-cancel"
          />
        </View>
      ) : null}
    </>
  );
}

/** "It was on Fri 30 Oct at 8 pm." */
function Over({ page: { startsAt } }: { page: HangoutPage }) {
  const at = startsAt ? new Date(startsAt) : null;
  return (
    <StatusCard
      title="This hangout is over"
      note={at ? `It was on ${shortDay(at)} at ${clock(at)}.` : undefined}
      testID="hangout-is-over"
    />
  );
}

const Note = ({ children }: { children: string }) => (
  <Text variant="small" color="textMuted">
    {children}
  </Text>
);

/** The six states (21.7), and the way to be checked. */
function State({ page, check, busy, ...act }: Foot & { check: MyVerification['state'] | null }) {
  const name = page.starter?.name ?? 'The starter';
  switch (page.button) {
    case 'verify':
      return check === 'waiting' ? (
        <StatusCard
          title="Our team is checking your video"
          note="You can ask to join once you are verified."
          testID="hangout-is-checking"
        />
      ) : (
        <>
          <Note>{VERIFY_ONCE}</Note>
          <Button
            label="Verify to join"
            disabled={busy}
            onPress={act.onVerify}
            testID="hangout-verify"
          />
        </>
      );
    case 'ask':
      return (
        <>
          <Note>
            {`${name} answers each request. Phone numbers are never shared.`}
          </Note>
          <Button label="Ask to join" disabled={busy} onPress={act.onAsk} testID="hangout-ask" />
        </>
      );
    case 'requestSent':
      return (
        <>
          <StatusBox icon={Send} testID="hangout-is-sent">
            Request sent
          </StatusBox>
          <Note>
            {`${name} has not answered yet.${PUSHES_WORK ? ' You get a push either way.' : ''}`}
          </Note>
          <Button
            variant="secondary"
            size="compact"
            label="Take it back"
            accessibilityLabel="Take my request back"
            disabled={busy}
            onPress={act.onWithdraw}
            testID="hangout-withdraw"
          />
        </>
      );
    case 'youAreGoing':
      return (
        <>
          <StatusBox icon={Check} testID="hangout-is-going">
            You are going
          </StatusBox>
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
      return (
        <StatusCard
          title="This hangout is full"
          note={`${page.people === null ? 'Every place is' : `All ${page.people} places are`} taken. If someone leaves, it opens again.`}
          testID="hangout-is-full"
        />
      );
    case 'cancelled':
      return (
        <StatusCard
          title="Hangout cancelled"
          tone="danger"
          // Never by whom: the team can have ended it, and nobody is told that.
          note="Nothing else is needed from you."
          testID="hangout-is-cancelled"
        />
      );
    case 'over':
      return <Over page={page} />;
    default:
      // Declined, or taken out: no reason, and no button.
      return (
        <StatusCard
          title="There is no place for you in this hangout"
          testID="hangout-is-declined"
        />
      );
  }
}

export const styles = StyleSheet.create({
  page: { gap: space[5] },
  // At the top of the bar, not in its middle (21.10).
  yours: { alignSelf: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 6 },
  card: {
    padding: space[4],
    gap: 14,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderWidth: borderWidth.hairline,
    borderColor: colors.caution,
  },
  actions: { gap: 10 },
  you: {
    minHeight: tapTarget.regular,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  foot: { gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, minWidth: 0 },
});
