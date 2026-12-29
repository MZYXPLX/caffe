// A one-time link from the Commotion team, https://thecommotion.app/l/<code>: what it does, then one
// button to accept. Signed out, the person signs in first and comes back here.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { FooterOutline } from '../../components/outlines/parts';
import { RoleLinkOutline } from '../../components/outlines/signIn';
import { signInHref } from '../../components/SignInGate';
import { Body, Button, Card, Heading } from '../../components/ui';
import {
  linkCodeIn,
  roleLinksData,
  type LinkProblem,
  type LinkRole,
  type RoleLinkAnswer,
  type RoleOffer,
} from '../../data';
import { useAuth } from '../../lib/auth';
import { dayMonth } from '../../lib/dates';
import { PUNCHES_OR_XP } from '../../lib/xpWords';
import { space } from '../../theme';

const TITLES: Record<LinkRole, (place: string) => string> = {
  owner: (place) => `Become an owner of ${place}`,
  barista: (place) => `Join the staff at ${place}`,
  organiser: (place) => `Become an organiser of ${place}`,
  'co-host': (place) => `Become a co-host of ${place}`,
  team: () => 'Join the Commotion team',
};
const DOES: Record<LinkRole, string> = {
  owner: `You see the café\u2019s numbers, answer its event requests and reviews, and set up its counter phone. You no longer earn ${PUNCHES_OR_XP} there, and cannot review it.`,
  barista: `You are on the staff list. You no longer earn ${PUNCHES_OR_XP} there, and cannot review it.`,
  organiser: 'You edit the community\u2019s page, propose events and post announcements.',
  'co-host': 'You help run the community: its page, its events and its announcements.',
  team: 'You can open the team\u2019s admin pages with this account.',
};
const DONE: Record<LinkRole, (place: string) => string> = {
  owner: (place) => `You are an owner of ${place}`,
  barista: (place) => `You are on the staff at ${place}`,
  organiser: (place) => `You are an organiser of ${place}`,
  'co-host': (place) => `You are a co-host of ${place}`,
  team: () => 'You are on the Commotion team',
};

const PROBLEMS: Record<LinkProblem, string> = {
  wrong: 'This code is not right. Check it, or ask the Commotion team for a new link.',
  used: 'This link has been used already. Each one works once. Ask the Commotion team for a new one.',
  withdrawn: 'The Commotion team took this link back. Ask them for a new one.',
  expired: 'This link has run out. Ask the Commotion team for a new one.',
  already: 'You have this role already. The link still works for somebody else.',
  full: 'This community has three organisers and co-hosts already, which is the most it can have.',
  nameTaken:
    'Somebody at this café already has that name in the staff list. Ask the Commotion team.',
  staffGone: 'The place in the staff list this link was for is gone. Ask the Commotion team.',
  testLogin: 'A test account cannot have this role.',
  signedOut: 'Sign in again to open this link.',
  network: 'Could not reach Commotion. Check your connection and try again.',
  failed: 'Something went wrong. Try again.',
};
const AGAIN: LinkProblem[] = ['network', 'failed', 'signedOut'];

/** Where the new role is used, if the app has a place for it. */
function placeHref({ role, place }: RoleOffer): { label: string; href: Href } | null {
  if (role === 'owner' && place.id) {
    return { label: 'Open Manage café', href: `/owner/${place.id}` as Href };
  }
  if (place.kind === 'community' && place.id) {
    return { label: 'Open your community', href: `/organiser/${place.id}` as Href };
  }
  return null;
}

export default function RoleLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = linkCodeIn(params.code ?? '');
  const { status, userId } = useAuth();
  const [answer, setAnswer] = useState<RoleLinkAnswer | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [refused, setRefused] = useState<LinkProblem | null>(null);
  const [done, setDone] = useState<RoleOffer | null>(null);

  const look = useCallback(
    () =>
      roleLinksData()
        .look(code)
        .catch((): RoleLinkAnswer => ({ ok: false, problem: 'network' })),
    [code],
  );
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void look().then((got) => active && setAnswer(got));
    return () => {
      active = false;
    };
  }, [userId, look]);

  if (status === 'signedOut') return <Redirect href={signInHref(`/l/${code}`, 'link')} />;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));

  async function accept() {
    setAccepting(true);
    setRefused(null);
    const got = await roleLinksData()
      .accept(code)
      .catch((): RoleLinkAnswer => ({ ok: false, problem: 'network' }));
    setAccepting(false);
    if (got.ok) setDone(got.offer);
    else setRefused(got.problem);
  }

  if (!answer) {
    return (
      <FormScreen
        testID="link-loading"
        onBack={close}
        footer={
          <>
            <FooterOutline name="your link" words={52} />
            <Button variant="secondary" label="Not now" onPress={close} />
          </>
        }
      >
        <RoleLinkOutline />
      </FormScreen>
    );
  }

  if (done) {
    const place = placeHref(done);
    const toExplore = () => router.dismissTo('/explore' as Href);
    return (
      <FormScreen
        testID="link-done"
        footer={
          <>
            {place ? (
              <Button
                label={place.label}
                onPress={() => {
                  toExplore();
                  router.push(place.href);
                }}
                testID="link-open"
              />
            ) : null}
            <Button
              variant={place ? 'secondary' : 'primary'}
              label="Go to Home"
              onPress={toExplore}
              testID="link-home"
            />
          </>
        }
      >
        <View style={styles.top} />
        <Heading accessibilityRole="header">{DONE[done.role](done.place.name)}</Heading>
        <Body color="textMuted">{DOES[done.role]}</Body>
      </FormScreen>
    );
  }

  if (!answer.ok) {
    const again = AGAIN.includes(answer.problem);
    return (
      <FormScreen
        testID="link-problem"
        onBack={close}
        footer={
          <>
            <Button
              label={again ? 'Try again' : 'Type another code'}
              onPress={() => {
                if (!again) return router.replace('/l' as Href);
                setAnswer(null);
                void look().then(setAnswer);
              }}
              testID="link-again"
            />
            <Button variant="secondary" label="Close" onPress={close} testID="link-close" />
          </>
        }
      >
        <Heading accessibilityRole="header">This link did not open</Heading>
        <Body color="textMuted">{PROBLEMS[answer.problem]}</Body>
      </FormScreen>
    );
  }

  const { offer } = answer;
  return (
    <FormScreen
      testID="link-offer"
      onBack={close}
      footer={
        <>
          {refused ? <ErrorLine text={PROBLEMS[refused]} testID="link-error" /> : null}
          <Button
            label={accepting ? 'One moment' : 'Accept'}
            onPress={() => void accept()}
            disabled={accepting}
            testID="link-accept"
          />
          <Button
            variant="secondary"
            label="Not now"
            onPress={close}
            disabled={accepting}
            testID="link-close"
          />
        </>
      }
    >
      <Heading accessibilityRole="header">{TITLES[offer.role](offer.place.name)}</Heading>
      <Body color="textMuted">{DOES[offer.role]}</Body>
      <Card bordered style={styles.card}>
        {offer.role === 'team' ? null : <Body small>{`Your name there: ${offer.name}`}</Body>}
        <Body small color="textMuted">
          {`Works once, until ${dayMonth(new Date(offer.expiresAt))}.`}
        </Body>
      </Card>
    </FormScreen>
  );
}

export const styles = StyleSheet.create({
  top: {
    height: space[10],
  },
  card: {
    gap: space[2],
  },
});
