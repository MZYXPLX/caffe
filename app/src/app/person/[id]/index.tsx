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
  BETWEEN_BUTTONS,
  BottomBar,
  firstNameOf,
  MessageScreen,
  Middle,
  PeopleScreen,
  PeopleTop,
  StandsBox,
  TopIcon,
  useBarHeight,
} from '../../../components/people/parts';
import { PersonMenu, type MenuStep } from '../../../components/people/PersonMenu';
import {
  PersonPageView,
  PrivatePage,
  useTickLine,
} from '../../../components/people/PersonPageView';
import { SignInGate } from '../../../components/SignInGate';
import { ReadFailed } from '../../../components/states';
import { Button, Text, useLargeText } from '../../../components/ui';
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
import { useAuth } from '../../../lib/auth';
import { failedText } from '../../../lib/connection';
import { ENOUGH_FOR_TODAY } from '../../../lib/dayLimit';
import { NOT_WAITING, personPath } from '../../../lib/hangouts';
import { space } from '../../../theme';

const NOT_SAVED = 'Could not save. Try again.';
const FULL = 'Your hangout is full. You can still answer no.';

/** Everybody signed in can open one, verified or not. From a push, it can be opened signed out. */
export default function PersonScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { id, hangout, ask } = useLocalSearchParams<{
    id: string;
    hangout?: string;
    ask?: string;
  }>();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));
  if (status === 'signedIn') return <Person onBack={back} />;
  return (
    <PeopleScreen
      top={<PeopleTop onBack={back} />}
      testID="person-page"
      streets={status === 'signedOut'}
      gap={space[2]}
    >
      <SignInGate
        title="Sign in to see this page"
        next={personPath(id, hangout, Boolean(ask))}
        outline={<PersonOutline />}
      >
        {null}
      </SignInGate>
    </PeopleScreen>
  );
}

function Person({ onBack: back }: { onBack: () => void }) {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    hangout?: string;
    ask?: string;
    /** Boards: the tick's line, the menu, an opened photo or the grey shapes to draw. */
    show?: 'tick' | 'menu' | 'loading' | 'photo';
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

  const joinAsk = joinAskOf(requests.status === 'ready' ? requests.data : null, id);
  // Without the list there is no button: the friends screen says what is wrong.
  const isFriend = friends.status === 'ready' && (friends.data ?? []).some((f) => f.id === id);
  // The same before the request is read and after the answer, so that the photo does not change its height.
  const askHeight = useBarHeight(
    useLargeText() ? 2 : 1,
    joinAsk?.state !== 'gone' && joinAsk?.full ? FULL : '',
  );
  const messageHeight = useBarHeight(1);
  const stays = asks ? askHeight : isFriend ? messageHeight : 0;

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
      <PeopleScreen top={top} testID="person-page" streets={false} gap={space[2]}>
        <PersonOutline stays={stays} />
      </PeopleScreen>
    );
  }
  if (loaded.status === 'error') {
    return (
      <MessageScreen top={top} testID="person-page">
        <ReadFailed plain needs="A person page needs" />
      </MessageScreen>
    );
  }

  if (page?.state === 'private') {
    return (
      <PeopleScreen top={top} testID="person-page" streets={false} gap={space[2]}>
        <PrivatePage name={page.name} initials={page.initials}>
          <StandsBox
            icon={Lock}
            title="This page is private"
            text={`${firstNameOf(page.name)} shows it only to people in the same hangout.`}
            testID="page-private"
          />
        </PrivatePage>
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
  const report = (photo?: string) =>
    router.push({
      pathname: '/person/[id]/report',
      params: { id, ...(hangout ? { hangout } : null), ...(photo ? { photo } : null) },
    } as unknown as Href);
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
          report();
        }}
        onHide={() => void hiding.hide().then((done) => done && setMenu(null))}
        onBlock={() => void block()}
      />
      {hiding.sheet}
    </>
  );
  const askBar = joinAsk ? (
    <AskBar ask={joinAsk} personId={id} name={firstNameOf(page.name)} onDone={back} />
  ) : undefined;
  return (
    <>
      <PeopleScreen
        testID="person-page"
        streets={false}
        gap={space[2]}
        onTouch={tick.onTouch}
        // Nobody reports, hides or blocks themselves.
        top={<PeopleTop onBack={back} right={page.you ? undefined : more} />}
        bottom={
          askBar ??
          (isFriend ? <MessageFriend friend={{ id, name: firstNameOf(page.name) }} /> : undefined)
        }
      >
        <PersonPageView
          page={page}
          tick={tick}
          onCommunity={(community) => router.push(`/communities/${community}` as Href)}
          onReport={page.you ? undefined : report}
          stays={stays}
          photoOpen={show === 'photo'}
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
      <BottomBar testID="ask-bar">
        <Text>{`${name} withdrew the request`}</Text>
      </BottomBar>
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
    <BottomBar testID="ask-bar">
      {ask.full ? (
        <Text variant="small" color="textMuted">
          {FULL}
        </Text>
      ) : null}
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
    </BottomBar>
  );
}

const styles = StyleSheet.create({
  answers: { flexDirection: 'row', gap: BETWEEN_BUTTONS },
  stacked: { gap: BETWEEN_BUTTONS },
  half: { flex: 1, minWidth: 0 },
});
