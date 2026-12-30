// A hangout that is on now, for everybody but who started it: from outside (21.35), as a friend, who sees
// the café (21.36, 21.42), having asked (21.37), let in (21.38), and when it is over. The café is on this
// screen only when the server gave it with this answer.
import { Flag, Navigation } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import type { HangoutPage, HangoutPerson, Loaded, MyVerification } from '../../data';
import { untilText } from '../../lib/beingHere';
import { clock, shortDay } from '../../lib/dates';
import { routeLabel, routeSpokenLabel } from '../../lib/directions';
import { hangoutArea, placesText } from '../../lib/hangouts';
import { space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import type { SceneCafe } from '../home/HomeScene';
import { HangoutOnFooterOutline, HangoutOnOutline } from '../outlines/hangoutNow';
import { PeopleTop, TopIcon } from '../people/parts';
import { SavedLine } from '../states';
import { Button, Heading, StatusCard, Text, useLargeText } from '../ui';
import type { SceneBubble } from './now/HangoutScene';
import { chatCloses, whenText } from './onNow';
import { VERIFY_ONCE } from './parts';
import { SceneFrame } from './SceneFrame';

export type NowPageActions = {
  onBack: () => void;
  onReport: () => void;
  onPerson: (id: string) => void;
  onVerify: () => void;
  onAsk: () => void;
  onWithdraw: () => void;
  onLeave: () => void;
  onChat: () => void;
  onRoute: () => void;
};

export function NowPageView({
  loaded,
  page,
  cafe,
  tone,
  closed,
  walk,
  now,
  check,
  chatClosed = false,
  busy,
  error,
  ...act
}: {
  loaded: Loaded<unknown>;
  page: HangoutPage;
  /** Its building, once the map is read; null while the person may not know the café. */
  cafe: SceneCafe | null;
  tone: 'pink' | 'white';
  closed: boolean;
  walk: number | null;
  now: Date;
  /** How the person's own check stands; null while it is read. */
  check: MyVerification['state'] | null;
  /** Its chat can only be read now. */
  chatClosed?: boolean;
  busy: boolean;
  error: string | null;
} & NowPageActions) {
  const { mine, starter, locked, title, button } = page;
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  const over = page.status === 'over';
  const going = mine === 'going' && !over;
  const place = !over && page.place?.kind === 'cafe' ? page.place.cafe : null;
  const name = starter?.name ?? 'The starter';
  const headline = over
    ? 'This hangout is over'
    : going && place
      ? `${name} is at ${place.name}`
      : mine === 'asked'
        ? 'Request sent'
        : title;
  // A yes, or the end, comes while the page is open: an iPhone has no live region that says it.
  const said = useRef(headline);
  useEffect(() => {
    if (said.current === headline) return;
    said.current = headline;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(headline);
  }, [headline]);

  const people: SceneBubble[] =
    over || !starter ? [] : [{ name: starter.name, photo: starter.photo, look: 'here' }];
  if (mine === 'asked' && !over) people.push({ name: null, look: 'asking' });

  const top = (
    <PeopleTop
      close={!going}
      onBack={act.onBack}
      right={
        locked || mine === 'starter' ? undefined : (
          <TopIcon
            icon={Flag}
            label="Report this hangout"
            onPress={act.onReport}
            testID="hangout-report"
          />
        )
      }
    />
  );
  return (
    <SceneFrame
      testID="hangout"
      scene={{ cafe: place && cafe, tone, closed, people }}
      top={top}
      note={
        loaded.status === 'ready' && old ? (
          <SavedLine loaded={loaded} what="this hangout" />
        ) : undefined
      }
      foot={
        <>
          {error ? <ErrorLine text={error} testID="hangout-error" /> : null}
          {over ? (
            page.chatId ? (
              <Button label="Open chat" onPress={act.onChat} testID="hangout-chat" />
            ) : null
          ) : going ? (
            place && <In cafe={place.name} walk={walk} name={name} busy={busy} {...act} />
          ) : old ? null : (
            <Outside page={page} check={check} busy={busy} {...act} />
          )}
        </>
      }
    >
      {over ? (
        <Over title={headline} page={page} now={now} chatClosed={chatClosed} />
      ) : going && place ? (
        <Words
          small
          title={headline}
          when={`${title} · ${page.until ? untilText(page.until) : 'on now'}`}
          testID="hangout-place"
        >
          {`${name} said yes, so you can see the café now.`}
        </Words>
      ) : mine === 'asked' ? (
        <Words
          title={headline}
          when={`${title} · ${page.until ? untilText(page.until) : 'on now'}`}
          testID="hangout-is-sent"
        >
          {`We'll tell you when ${name} answers.`}
        </Words>
      ) : (
        <Words
          title={headline}
          when={`${whenText(page, now)} · ${place?.name ?? hangoutArea(page)}`}
          testID={place ? 'hangout-place' : 'hangout-area'}
        >
          {[
            [
              starter && `Started by ${starter.name}`,
              old ? null : placesText(page),
              page.womenOnly ? 'Women only' : null,
            ]
              .filter(Boolean)
              .join(' · '),
            place
              ? 'You see the café because you are friends.'
              : button === 'ask' && starter
                ? `You see the café once ${name} says yes.`
                : '',
            button === 'verify' && !old && check !== 'waiting' ? VERIFY_ONCE : '',
          ]}
        </Words>
      )}
    </SceneFrame>
  );
}

/** While it loads, opened from where it is known to be on now. */
export const NowPageOutline = ({ onBack }: Pick<NowPageActions, 'onBack'>) => (
  <SceneFrame
    testID="hangout"
    scene={{ cafe: null, tone: 'white', closed: false, people: [] }}
    top={<PeopleTop close onBack={onBack} />}
    foot={<HangoutOnFooterOutline />}
  >
    <HangoutOnOutline />
  </SceneFrame>
);

/** What it is, until when and where, and the small lines under them. */
function Words({
  title,
  when,
  small = false,
  children,
  testID,
}: {
  title: string;
  when: string;
  /** 21.38 has a longer first line, one size down. */
  small?: boolean;
  children: string | string[];
  testID: string;
}) {
  const lines = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <>
      <Heading
        level={small ? 'cafeName' : 'headline'}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={styles.middle}
      >
        {title}
      </Heading>
      <Text weight="semibold" tabular style={styles.middle} testID={testID}>
        {when}
      </Text>
      {lines.map((line) => (
        <Text key={line} variant="small" tabular style={styles.middle}>
          {line}
        </Text>
      ))}
    </>
  );
}

/** Its two hours are up, or who started it left the café: nobody is told which. The place is gone. */
function Over({
  title,
  page,
  now,
  chatClosed,
}: {
  title: string;
  page: HangoutPage;
  now: Date;
  chatClosed: boolean;
}) {
  const at = page.startsAt ? new Date(page.startsAt) : null;
  const closes = page.chatId && !chatClosed ? chatCloses(page.startsAt, now) : null;
  return (
    <Words title={title} when={page.title} testID="hangout-is-over">
      {[
        at ? `It was on ${shortDay(at)} at ${clock(at)}.` : '',
        closes ? `The chat stays open until ${closes}.` : '',
      ]}
    </Words>
  );
}

/** Let in (21.38): the way there, the chat, and giving the place back with one tap. */
function In({
  cafe,
  walk,
  name,
  busy,
  ...act
}: { cafe: string; walk: number | null; name: string; busy: boolean } & Pick<
  NowPageActions,
  'onRoute' | 'onChat' | 'onLeave'
>) {
  const large = useLargeText();
  return (
    <>
      <View style={large ? styles.stacked : styles.pair}>
        <Button
          icon={Navigation}
          label={routeLabel(walk)}
          accessibilityLabel={routeSpokenLabel(cafe, walk)}
          onPress={act.onRoute}
          style={large ? undefined : styles.half}
          testID="hangout-route"
        />
        <Button
          variant="secondary"
          label="Open chat"
          onPress={act.onChat}
          style={large ? undefined : styles.half}
          testID="hangout-chat"
        />
      </View>
      <Button
        variant="quiet"
        label="I can't make it"
        accessibilityLabel={`I can't make it. Tells ${name}`}
        disabled={busy}
        onPress={act.onLeave}
        testID="hangout-leave"
      />
    </>
  );
}

/** The one thing to do from outside, or why there is none, and the way to who started it. */
function Outside({
  page,
  check,
  busy,
  ...act
}: { page: HangoutPage; check: MyVerification['state'] | null; busy: boolean } & Pick<
  NowPageActions,
  'onVerify' | 'onAsk' | 'onWithdraw' | 'onPerson'
>) {
  const { starter, button, people } = page;
  if (button === 'requestSent') {
    return (
      <Button
        variant="quiet"
        label="Take it back"
        accessibilityLabel="Take my request back"
        disabled={busy}
        onPress={act.onWithdraw}
        testID="hangout-withdraw"
      />
    );
  }
  return (
    <>
      {button === 'verify' ? (
        check === 'waiting' ? (
          <StatusCard
            title="Our team is checking your video"
            note="You can ask to join once you are verified."
            testID="hangout-is-checking"
          />
        ) : (
          <Button
            label="Verify to join"
            disabled={busy}
            onPress={act.onVerify}
            testID="hangout-verify"
          />
        )
      ) : button === 'ask' ? (
        <Button label="Ask to join" disabled={busy} onPress={act.onAsk} testID="hangout-ask" />
      ) : button === 'full' ? (
        <StatusCard
          title="This hangout is full"
          note={`${people === null ? 'Every place is' : `All ${people} places are`} taken. If someone leaves, it opens again.`}
          testID="hangout-is-full"
        />
      ) : (
        // Declined, or taken out: no reason, and no button.
        <StatusCard
          title="There is no place for you in this hangout"
          testID="hangout-is-declined"
        />
      )}
      {starter ? <SeePage starter={starter} onPerson={act.onPerson} /> : null}
    </>
  );
}

const SeePage = ({
  starter: { id, name },
  onPerson,
}: {
  starter: HangoutPerson;
  onPerson: (id: string) => void;
}) => (
  <Button
    variant="quiet"
    label={`See ${name}'s page`}
    onPress={() => onPerson(id)}
    testID={`person-${id}`}
  />
);

export const styles = StyleSheet.create({
  middle: { textAlign: 'center' },
  /** As SceneFrame has its words. */
  words: { gap: 6, alignItems: 'center' },
  pair: { flexDirection: 'row', gap: 10 },
  stacked: { gap: 10 },
  half: { flex: 1, minWidth: 0, paddingHorizontal: space[2] },
});
