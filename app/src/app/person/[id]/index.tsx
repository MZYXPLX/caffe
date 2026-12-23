// Somebody's page (7.12 to 7.19, 7.29, 7.30), opened from a hangout. `ask` is the request it was
// opened from (7.15): Accept and Decline then stay at the bottom.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { EllipsisVertical, Lock, UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MessageFriend } from '../../../components/chats/MessageButton';
import { ErrorLine } from '../../../components/ErrorLine';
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
  peopleData,
  useFriends,
  useJoinAsk,
  usePersonPage,
  type JoinAsk,
  type PeopleResult,
} from '../../../data';
import { failedText } from '../../../lib/connection';
import { borderWidth, colors, radii, space } from '../../../theme';

const NOT_SAVED = 'Could not save. Try again.';

export default function PersonScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    ask?: string;
    /** Boards: the tick's line, the menu or the grey shapes to draw. */
    show?: 'tick' | 'menu' | 'loading';
  }>();
  const { id, ask: askId, show } = params;
  const loaded = usePersonPage(id);
  const asked = useJoinAsk(askId);
  const friends = useFriends();
  const tick = useTickLine(show === 'tick');
  const [menu, setMenu] = useState<MenuStep>(show === 'menu' ? 'menu' : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));
  const top = <PeopleTop onBack={back} />;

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
  const page = loaded.data;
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
      <MessageScreen top={top} testID="person-page">
        <Middle
          icon={UserRound}
          title={
            page?.state === 'left' ? 'This person has left Commotion' : 'You cannot open this page'
          }
        />
      </MessageScreen>
    );
  }

  /** Hides or blocks, then goes back to where they were. */
  const leaveBy = async (write: () => Promise<PeopleResult>) => {
    setBusy(true);
    setError(null);
    const done = await write().catch(() => null);
    setBusy(false);
    if (!done?.ok) return setError(failedText(NOT_SAVED));
    setMenu(null);
    back();
  };
  const ask = asked.status === 'ready' ? asked.data : null;
  // Without the list there is no button: the friends screen says what is wrong.
  const isFriend = friends.status === 'ready' && (friends.data ?? []).some((f) => f.id === id);
  return (
    <>
      <PeopleScreen
        testID="person-page"
        onTouch={tick.onTouch}
        top={
          <PeopleTop
            onBack={back}
            right={
              <TopIcon
                icon={EllipsisVertical}
                label="More: report, hide or block this person"
                onPress={() => {
                  setError(null);
                  setMenu('menu');
                }}
                testID="person-more"
              />
            }
          />
        }
        bottom={
          ask ? (
            <AskBar ask={ask} onDone={back} />
          ) : isFriend ? (
            <MessageFriend friend={{ id, name: firstNameOf(page.name) }} />
          ) : undefined
        }
      >
        <PersonPageView
          page={page}
          tick={tick}
          onCommunity={(community) => router.push(`/communities/${community}` as Href)}
        />
      </PeopleScreen>
      <PersonMenu
        name={page.name}
        step={menu}
        busy={busy}
        error={error}
        onStep={(step) => {
          setError(null);
          setMenu(step);
        }}
        onReport={() => {
          setMenu(null);
          router.push(`/person/${encodeURIComponent(id)}/report` as Href);
        }}
        onHide={() => void leaveBy(() => peopleData().hide(id))}
        onBlock={() => void leaveBy(() => peopleData().block(id))}
      />
    </>
  );
}

/** Their note, with Accept and Decline (7.15). They stay while the page scrolls. */
function AskBar({ ask, onDone }: { ask: JoinAsk; onDone: () => void }) {
  const large = useLargeText();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answer = async (accept: boolean) => {
    setSending(true);
    setError(null);
    const done = await peopleData()
      .answerAsk(ask.id, accept)
      .catch(() => null);
    setSending(false);
    if (done?.ok) onDone();
    else setError(failedText(NOT_SAVED));
  };
  if (ask.withdrawn) {
    return (
      <View style={styles.bar} testID="ask-bar" accessibilityLiveRegion="polite">
        <Text>{`${ask.firstName} withdrew the request`}</Text>
      </View>
    );
  }
  return (
    <View style={styles.bar} testID="ask-bar">
      {ask.note ? (
        <Text variant="small" style={styles.note}>
          <Text variant="small" color="textMuted">
            {`Note from ${ask.firstName}: `}
          </Text>
          {ask.note}
        </Text>
      ) : null}
      {error ? <ErrorLine text={error} testID="ask-error" /> : null}
      <View style={large ? styles.stacked : styles.answers}>
        <Button
          label="Accept"
          disabled={ask.full || sending}
          accessibilityHint={ask.full ? 'Your hangout is full' : undefined}
          onPress={() => void answer(true)}
          style={large ? undefined : styles.half}
          testID="ask-accept"
        />
        <Button
          variant="secondary"
          label="Decline"
          disabled={sending}
          onPress={() => void answer(false)}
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
  note: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.surfaceInner,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  answers: { flexDirection: 'row', gap: 10 },
  stacked: { gap: 10 },
  half: { flex: 1, minWidth: 0 },
});
