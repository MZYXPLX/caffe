// Somebody's page (7.12 to 7.19, 7.29, 7.30). `hangout` is the one it was opened from: a report then
// goes by it, and hiding or blocking says what happens to it. With `ask`, it was opened from their
// request to join (7.15): Accept and Decline stay at the bottom.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { EllipsisVertical, Lock, UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MessageFriend } from '../../../components/chats/MessageButton';
import { ErrorLine } from '../../../components/ErrorLine';
import { useHangoutAct } from '../../../components/hangouts/useHangoutAct';
import { useHidePerson } from '../../../components/hangouts/useHidePerson';
import { PersonOutline } from '../../../components/outlines/people';
import {
  firstNameOf,
  MessageScreen,
  Middle,
  PeopleScreen,
  PeopleTop,
  TopIcon,
} from '../../../components/people/parts';
import { PersonMenu, type MenuStep } from '../../../components/people/PersonMenu';
import {
  PersonPageView,
  PrivatePhoto,
  useTickLine,
} from '../../../components/people/PersonPageView';
import { ReadFailed } from '../../../components/states';
import { Button, Icon, Text, useLargeText } from '../../../components/ui';
import {
  hangoutsData,
  joinAskOf,
  peopleData,
  useFriends,
  useHangoutPage,
  useHangoutRequests,
  usePersonPage,
  type JoinAsk,
} from '../../../data';
import { failedText } from '../../../lib/connection';
import { ENOUGH_FOR_TODAY } from '../../../lib/dayLimit';
import { NOT_WAITING } from '../../../lib/hangouts';
import { colors, radii, space } from '../../../theme';

const NOT_SAVED = 'Could not save. Try again.';

export default function PersonScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    hangout?: string;
    ask?: string;
    /** Boards: the tick's line, the menu or the grey shapes to draw. */
    show?: 'tick' | 'menu' | 'loading';
  }>();
  const { id, hangout, ask: asks, show } = params;
  const loaded = usePersonPage(id);
  const requests = useHangoutRequests(asks ? hangout : null);
  const met = useHangoutPage(hangout);
  const friends = useFriends();
  const tick = useTickLine(show === 'tick');
  const [menu, setMenu] = useState<MenuStep>(show === 'menu' ? 'menu' : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));
  const top = <PeopleTop onBack={back} />;
  const page = loaded.status === 'ready' ? loaded.data : null;
  const name = page?.state === 'open' ? page.name : '';
  const hiding = useHidePerson({
    personId: id,
    name: firstNameOf(name),
    hangoutId: hangout,
    onDone: back,
  });

  if (loaded.status === 'loading' || show === 'loading') {
    return (
      <PeopleScreen top={top} testID="person-page">
        <PersonOutline />
      </PeopleScreen>
    );
  }
  if (loaded.status === 'error') {
    return (
      <PeopleScreen top={top} testID="person-page">
        <ReadFailed plain needs="A person page needs" />
      </PeopleScreen>
    );
  }

  if (page?.state === 'private') {
    return (
      <PeopleScreen top={top} testID="person-page">
        <PrivatePhoto name={page.name} initials={page.initials} />
        <View style={styles.private} accessible testID="page-private">
          <Icon icon={Lock} size="inline" />
          <View style={styles.half}>
            <Text weight="semibold">This page is private</Text>
            <Text variant="small" color="textMuted">
              {`${firstNameOf(page.name)} shows it only to people in the same hangout.`}
            </Text>
          </View>
        </View>
      </PeopleScreen>
    );
  }
  if (page?.state !== 'open') {
    return (
      <>
        <MessageScreen top={top} testID="person-page">
          <Middle
            icon={UserRound}
            title={
              page?.state === 'left'
                ? 'This person has left Commotion'
                : 'You cannot open this page'
            }
          />
        </MessageScreen>
        {/* Once somebody is hidden their page is gone, and this may still have to be asked. */}
        {hiding.sheet}
      </>
    );
  }

  const more = (
    <TopIcon
      icon={EllipsisVertical}
      label="More: report, hide or block this person"
      onPress={() => {
        setError(null);
        setMenu('menu');
      }}
      testID="person-more"
    />
  );
  const block = async () => {
    setBusy(true);
    setError(null);
    const done = await peopleData()
      .block(id)
      .catch(() => null);
    setBusy(false);
    if (!done?.ok) {
      return setError(done?.reason === 'day' ? ENOUGH_FOR_TODAY : failedText(NOT_SAVED));
    }
    setMenu(null);
    back();
  };
  const menus = (
    <>
      <PersonMenu
        name={name}
        step={menu}
        busy={busy || hiding.hiding}
        error={error ?? hiding.error}
        hangout={met.status === 'ready' ? met.data : null}
        onStep={(step) => {
          setError(null);
          setMenu(step);
        }}
        onReport={() => {
          setMenu(null);
          const from = hangout ? `?hangout=${encodeURIComponent(hangout)}` : '';
          router.push(`/person/${encodeURIComponent(id)}/report${from}` as Href);
        }}
        onHide={() => void hiding.hide().then((done) => done && setMenu(null))}
        onBlock={() => void block()}
      />
      {hiding.sheet}
    </>
  );
  const joinAsk = joinAskOf(requests.status === 'ready' ? requests.data : null, id);
  const askBar = joinAsk ? (
    <AskBar ask={joinAsk} personId={id} name={firstNameOf(page.name)} onDone={back} />
  ) : undefined;
  // Without the list there is no button: the friends screen says what is wrong.
  const isFriend = friends.status === 'ready' && (friends.data ?? []).some((f) => f.id === id);
  return (
    <>
      <PeopleScreen
        testID="person-page"
        onTouch={tick.onTouch}
        top={<PeopleTop onBack={back} right={more} />}
        bottom={
          askBar ??
          (isFriend ? <MessageFriend friend={{ id, name: firstNameOf(page.name) }} /> : undefined)
        }
      >
        <PersonPageView
          page={page}
          tick={tick}
          onCommunity={(community) => router.push(`/communities/${community}` as Href)}
        />
      </PeopleScreen>
      {menus}
    </>
  );
}

/** Accept and Decline (7.15). They stay while the page scrolls. */
function AskBar({
  ask,
  personId,
  name,
  onDone,
}: {
  ask: JoinAsk;
  personId: string;
  name: string;
  onDone: () => void;
}) {
  const large = useLargeText();
  const { act, busy, error, setError } = useHangoutAct();
  if (ask.state === 'gone') {
    return (
      <View style={styles.bar} testID="ask-bar" accessibilityLiveRegion="polite">
        <Text>{`${name} is not waiting for an answer any more`}</Text>
      </View>
    );
  }
  const answer = (accept: boolean) =>
    void act(
      () => hangoutsData().answer(ask.hangoutId, personId, accept),
      onDone,
      ({ reason }) => {
        if (reason !== 'not_found') return false;
        setError(NOT_WAITING);
        return true;
      },
    );
  return (
    <View style={styles.bar} testID="ask-bar">
      <Text variant="small" color="textMuted">
        {ask.full
          ? 'Your hangout is full. You can still answer no.'
          : `${name} asks to join your hangout, and sees the place once you accept.`}
      </Text>
      {error ? <ErrorLine text={error} testID="ask-error" /> : null}
      <View style={large ? styles.stacked : styles.answers}>
        <Button
          label="Accept"
          disabled={ask.full || busy}
          accessibilityHint={ask.full ? 'Your hangout is full' : undefined}
          onPress={() => answer(true)}
          style={large ? undefined : styles.half}
          testID="ask-accept"
        />
        <Button
          variant="secondary"
          label="Decline"
          disabled={busy}
          onPress={() => answer(false)}
          style={large ? undefined : styles.half}
          testID="ask-decline"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  private: {
    padding: space[4],
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  bar: { paddingTop: 14, gap: space[3] },
  answers: { flexDirection: 'row', gap: 10 },
  stacked: { gap: 10 },
  half: { flex: 1, minWidth: 0 },
});
