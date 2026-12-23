// What a friend's code did, scanned or opened as a link: one plain answer for each case. It never says
// why a code did not work beyond what the server tells, so nobody learns that they are blocked.
import { useRouter, type Href } from 'expo-router';
import {
  Ban,
  CircleAlert,
  Clock,
  ScanLine,
  UserCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { dataNow, friendsData, type AddFriendResult } from '../../data';
import { failedText } from '../../lib/connection';
import { FRIENDS_PATH, momentText, readFriendText } from '../../lib/friends';
import { haptics } from '../../lib/haptics';
import { space } from '../../theme';
import { MessageScreen, Middle } from '../people/parts';
import { Button } from '../ui';

export type AddOutcome =
  | AddFriendResult
  /** Read by mistake, so nothing was asked of the server. */
  | { status: 'check_in' | 'not_ours' }
  /** It did not get there. */
  | { status: 'failed' };

/** Adds whoever a scanned text or a link belongs to. */
export async function addByText(text: string): Promise<AddOutcome> {
  const read = readFriendText(text);
  if (read.kind !== 'friend') {
    return { status: read.kind === 'check_in' ? 'check_in' : 'not_ours' };
  }
  try {
    return (await friendsData().add(read.code)) ?? { status: 'failed' };
  } catch {
    return { status: 'failed' };
  }
}

/** Runs `addByText` once at a time, and keeps what came of it. */
export function useAddFriend(): {
  outcome: AddOutcome | null;
  busy: boolean;
  add: (text: string) => void;
  clear: () => void;
} {
  const [state, setState] = useState<{ busy: boolean; outcome: AddOutcome | null }>({
    busy: false,
    outcome: null,
  });
  const running = useRef(false);
  const showing = useRef(true);
  useEffect(() => {
    showing.current = true;
    return () => {
      showing.current = false;
    };
  }, []);
  const [actions] = useState(() => ({
    add: (text: string) => {
      if (running.current) return;
      running.current = true;
      setState({ busy: true, outcome: null });
      void addByText(text).then((outcome) => {
        running.current = false;
        if (showing.current) setState({ busy: false, outcome });
      });
    },
    clear: () => setState({ busy: false, outcome: null }),
  }));
  return { ...state, ...actions };
}

type Words = { icon: LucideIcon; title: string; line: string };

export function addWords(outcome: AddOutcome, now: Date): Words {
  switch (outcome.status) {
    case 'added':
      return {
        icon: UserCheck,
        title: `You and ${outcome.friend.name} are friends`,
        line: "You can open each other's page and share punches.",
      };
    case 'already':
      return {
        icon: UserCheck,
        title: `You and ${outcome.friend.name} are friends already`,
        line: 'Nothing changed.',
      };
    case 'wrong_code':
      return {
        icon: Clock,
        title: 'This code has run out',
        line: 'A friend code changes every few minutes. Ask your friend for the new one.',
      };
    case 'yourself':
      return {
        icon: UserRound,
        title: 'This is your own code',
        line: 'Your friend scans it with their phone, or you scan theirs.',
      };
    case 'you_blocked':
      return {
        icon: Ban,
        title: `You blocked ${outcome.person.name}`,
        line: 'To add them, unblock them first. Then scan their code again.',
      };
    case 'wait':
      return {
        icon: Clock,
        title: 'Too many codes that did not work',
        line: `You can scan again at ${momentText(outcome.tryAgainAt, now)}.`,
      };
    case 'day_limit':
      return outcome.whose === 'yours'
        ? {
            icon: Clock,
            title: 'You added 20 friends in a day',
            line: `That is the limit. You can add more at ${momentText(outcome.tryAgainAt, now)}.`,
          }
        : {
            icon: Clock,
            title: 'They added 20 friends in a day',
            line: `That is the limit. Scan their code again at ${momentText(outcome.tryAgainAt, now)}.`,
          };
    case 'check_in':
      return {
        icon: ScanLine,
        title: 'This is a check-in code',
        line: 'It is for the barista. Your friend code is in Profile, under Friends, My code.',
      };
    case 'not_ours':
      return {
        icon: CircleAlert,
        title: 'This is not a friend code',
        line: 'Ask your friend to open Profile, then Friends, then My code.',
      };
    case 'failed':
      return {
        icon: CircleAlert,
        title: 'Could not add your friend',
        line: failedText('Something went wrong on our side. Try again.'),
      };
  }
}

export function AddResult({
  outcome,
  top,
  onAgain,
  onRetry,
}: {
  outcome: AddOutcome;
  top: ReactNode;
  /** Back to the camera. */
  onAgain: () => void;
  /** The same code once more, after it did not get there. */
  onRetry: () => void;
}) {
  const router = useRouter();
  const [words] = useState(() => addWords(outcome, dataNow()));
  const { status } = outcome;
  const good = status === 'added' || status === 'already';
  useEffect(() => {
    if (status === 'added') haptics.success();
    else if (!good) haptics.warning();
    AccessibilityInfo.announceForAccessibility(`${words.title}. ${words.line}`);
  }, [status, good, words]);

  const toFriends = () => router.dismissTo(FRIENDS_PATH as Href);
  // Nothing new can be scanned until then.
  const waits = status === 'wait' || (outcome.status === 'day_limit' && outcome.whose === 'yours');
  return (
    <MessageScreen
      testID={`friend-${status}`}
      top={top}
      bottom={
        <View style={styles.actions}>
          {good ? (
            <>
              <Button label="See my friends" onPress={toFriends} testID="add-friends" />
              <Button
                variant="secondary"
                label={`Open ${outcome.friend.name}'s page`}
                onPress={() =>
                  router.push(`/person/${encodeURIComponent(outcome.friend.id)}` as Href)
                }
                testID="add-page"
              />
            </>
          ) : status === 'failed' ? (
            <Button label="Try again" onPress={onRetry} testID="add-retry" />
          ) : status === 'you_blocked' ? (
            <Button
              label="People you blocked"
              onPress={() => router.push('/profile/blocked' as Href)}
              testID="add-blocked"
            />
          ) : waits ? (
            <Button label="See my friends" onPress={toFriends} testID="add-friends" />
          ) : (
            <Button icon={ScanLine} label="Scan again" onPress={onAgain} testID="add-again" />
          )}
        </View>
      }
    >
      <Middle icon={words.icon} title={words.title}>
        {words.line}
      </Middle>
    </MessageScreen>
  );
}

export const styles = StyleSheet.create({
  actions: { gap: space[2] },
});
