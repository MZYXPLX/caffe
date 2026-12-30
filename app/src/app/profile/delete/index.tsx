// Delete account: what goes (7.5). A plain list with the person's own numbers and a tick that they
// understand; Delete stays off until then. The only owner of a café, or the only organiser of a
// community, talks to the Commotion team first.
import { useRouter, type Href } from 'expo-router';
import { Check, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ReadState } from '../../../components/account/parts';
import { ErrorLine } from '../../../components/ErrorLine';
import { FormScreen } from '../../../components/FormScreen';
import { DeleteAccountOutline } from '../../../components/outlines/account';
import { SignInGate } from '../../../components/SignInGate';
import { Body, Button, Card, EmptyState, Heading, Icon, Text } from '../../../components/ui';
import { useAccountLosses, useFriends, type AccountLosses } from '../../../data';
import { useAuth } from '../../../lib/auth';
import { useBackName } from '../../../lib/backName';
import { LEADERBOARD_SHOWN, useFirstVersion } from '../../../lib/firstVersion';
import { PHONE_CODES } from '../../../lib/phoneCodes';
import { colors, space } from '../../../theme';

const some = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** The list on 7.5, with only what the person has. */
export function lossLines(losses: AccountLosses, friends = false): string[] {
  const { cards, punches, rewards, xp, ranked, communities, reviews, events } = losses;
  const place = `your place in ${some(communities, 'community', 'communities')}`;
  return [
    cards > 0
      ? `${some(cards, 'punch card', 'punch cards')}, with ${some(punches, 'punch', 'punches')}`
      : null,
    rewards.count > 0
      ? `${some(rewards.count, 'reward', 'rewards')} ready${rewards.cafe ? ` at ${rewards.cafe}` : ''}`
      : null,
    LEADERBOARD_SHOWN && xp > 0
      ? `${xp.toLocaleString('en-GB')} XP${ranked ? ' and your season rank' : ''}`
      : null,
    friends ? 'Your friends, and your chats with them' : null,
    reviews > 0
      ? `Your ${reviews === 1 ? 'review' : 'reviews'}${communities > 0 ? `, and ${place}` : ''}`
      : communities > 0
        ? `${place.charAt(0).toUpperCase()}${place.slice(1)}`
        : null,
    events > 0
      ? `Your ${events === 1 ? 'place' : 'places'} at ${some(events, 'event', 'events')}, offered to the waitlist`
      : null,
    'Your name and photo',
  ].filter((line): line is string => line !== null);
}

export default function DeleteAccountScreen() {
  const router = useRouter();
  const backTo = useBackName('Settings');
  return (
    <FormScreen
      testID="delete-account"
      street
      backTo={backTo}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
    >
      <Heading accessibilityRole="header">Delete your account</Heading>
      <SignInGate
        title="Sign in to delete your account"
        next="/profile/delete"
        outline={<DeleteAccountOutline />}
      >
        <WhatGoes />
      </SignInGate>
    </FormScreen>
  );
}

function WhatGoes() {
  const router = useRouter();
  const { phone, sendCode, codeSentAt } = useAuth();
  // Help (7.10) is not open in the first version.
  const help = !useFirstVersion();
  const { loaded, retry } = useAccountLosses();
  const friends = useFriends();
  const [understood, setUnderstood] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loaded.status !== 'ready') {
    return (
      <ReadState
        status={loaded.status}
        outline={<DeleteAccountOutline />}
        note="Nothing was deleted."
        onRetry={retry}
      />
    );
  }
  const keep = () => router.dismissTo('/profile' as Href);
  const losses = loaded.data;
  if (!losses) {
    return (
      <>
        <EmptyState
          icon={Trash2}
          title="Not ready yet"
          body="Your account cannot be deleted from the app yet. Nothing was deleted."
          testID="delete-unavailable"
        />
        <Button variant="secondary" label="Keep my account" onPress={keep} testID="delete-keep" />
      </>
    );
  }

  async function onDelete() {
    if (!PHONE_CODES || !phone) {
      router.push('/profile/delete/confirm' as Href);
      return;
    }
    setSending(true);
    setError(null);
    // A code from the last minute still works: no second one is sent.
    let sentAt = codeSentAt(phone);
    if (sentAt === null) {
      const sent = await sendCode(phone);
      if (!sent.ok) {
        setSending(false);
        setError(sent.message);
        return;
      }
      sentAt = Date.now();
    }
    setSending(false);
    router.push({
      pathname: '/profile/delete/code',
      params: { sentAt: String(sentAt) },
    } as unknown as Href);
  }

  const blocked = losses.blockedBy;
  return (
    <>
      <Body small>
        Your account is hidden at once, and erased for good after 30 days. Until then the Commotion
        team can bring it back.
      </Body>
      <Body small>
        Café totals still count your visits, without your name. If your account was banned, we keep
        a scrambled sign-in id so that the same sign-in cannot come back.
      </Body>
      <Card bordered style={styles.card}>
        <Heading level="section">You lose</Heading>
        {lossLines(losses, friends.status === 'ready' && !!friends.data?.length).map((line) => (
          <View key={line} style={styles.line}>
            <Icon icon={X} size="inline" color="danger" />
            <Text style={styles.flex}>{line}</Text>
          </View>
        ))}
      </Card>
      {blocked ? (
        <View style={styles.actions} testID="delete-blocked">
          <Body>
            {blocked.kind === 'cafe'
              ? `You are the only owner of ${blocked.name}. Message the Commotion team first, so somebody else can look after it.`
              : `You are the only organiser of ${blocked.name}. Message the Commotion team first, so somebody else can run it.`}
          </Body>
          {help ? (
            <Button
              variant="secondary"
              label="How to reach us"
              onPress={() => router.push('/profile/help' as Href)}
              testID="delete-help"
            />
          ) : null}
        </View>
      ) : (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: understood }}
          accessibilityLabel="I understand that my rewards and punches are gone for good."
          onPress={() => setUnderstood((was) => !was)}
          style={styles.tick}
          testID="delete-understood"
        >
          <View style={[styles.box, understood ? styles.boxOn : null]}>
            {understood ? <Icon icon={Check} size="small" color="bg" /> : null}
          </View>
          <Text style={styles.flex}>
            I understand that my rewards and punches are gone for good.
          </Text>
        </Pressable>
      )}
      <View style={styles.actions}>
        {error ? <ErrorLine text={error} testID="delete-error" /> : null}
        <Button
          variant="destructive"
          label={sending ? 'Sending the code' : 'Delete my account'}
          disabled={!understood || sending || blocked !== null}
          onPress={() => void onDelete()}
          testID="delete-next"
        />
        <Button
          variant="secondary"
          size="compact"
          label="Keep my account"
          onPress={keep}
          testID="delete-keep"
        />
      </View>
    </>
  );
}

const BOX = 26;

export const styles = StyleSheet.create({
  card: {
    gap: space[3],
  },
  line: {
    flexDirection: 'row',
    gap: space[3],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  tick: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: {
    borderColor: colors.text,
    backgroundColor: colors.text,
  },
  actions: {
    gap: 10,
  },
});
