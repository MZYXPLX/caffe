// Sign in from a community's invite link (6.8): the community's mark and name, and the two buttons.
// Signing in makes the person a member, then 12.5 welcomes them. Already signed in, the link joins
// and goes straight to the community. An invite that no longer works says so, signed in or not.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { ProviderButtons } from '../../components/signIn/ProviderButtons';
import { useProviderSignIn } from '../../components/signIn/useProviderSignIn';
import { Body, Button, CommunityMark, Heading } from '../../components/ui';
import { communitiesData, useInvite } from '../../data';
import { useAuth } from '../../lib/auth';
import { onwardOf } from '../../lib/signIn';
import type { Provider } from '../../lib/signInProblem';
import { colors, space } from '../../theme';

export default function SignInInviteScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { status } = useAuth();
  const [tries, setTries] = useState(0);
  if (!code) return <Redirect href={(status === 'signedIn' ? '/explore' : '/sign-in') as Href} />;
  return <Invite key={`${code} ${tries}`} code={code} onRetry={() => setTries(tries + 1)} />;
}

function Invite({ code, onRetry }: { code: string; onRetry: () => void }) {
  const router = useRouter();
  const { status } = useAuth();
  const invited = useInvite(code);
  const trip = useMemo(() => ({ community: code }), [code]);
  const { pick, busy, error } = useProviderSignIn(trip);
  const joining = useRef(false);
  const [unanswered, setUnanswered] = useState(false);

  // Already signed in: join and open the community (6.8, odd cases).
  // Signing in here does the rest itself, once the sign-up is finished.
  const signedIn = status === 'signedIn' && !busy;
  const community = invited.status === 'ready' ? invited.data : undefined;
  useEffect(() => {
    if (!signedIn || !community || joining.current) return;
    joining.current = true;
    communitiesData()
      .joinFromInvite(code)
      .then((joined) => {
        const id = joined.ok ? joined.communityId : community.id;
        router.replace(onwardOf({ community: id }) as unknown as Href);
      })
      .catch(() => setUnanswered(true));
  }, [signedIn, code, community, router]);

  if (unanswered || invited.status === 'error') return <NotOpened again={onRetry} />;
  if (invited.status === 'loading' || status === 'loading' || (signedIn && community)) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (!community) return <NotOpened />;

  const start = (provider: Provider) => {
    // From here on the sign-in joins by itself, also while the person is already signed in.
    joining.current = true;
    void pick(provider);
  };

  return (
    <FormScreen
      testID="sign-in-invite"
      street
      footer={
        <View style={styles.ways}>
          <ProviderButtons onPick={start} disabled={busy} />
          {error ? <ErrorLine text={error} testID="sign-in-error" /> : null}
          <LegalLine />
        </View>
      }
    >
      <View style={styles.intro}>
        {/* The board puts the mark 92 from the top, a back button's height lower. */}
        <View style={styles.mark}>
          <CommunityMark id={community.id} name={community.name} size="page" />
        </View>
        <Heading>{`${community.name} invited you to Commotion`}</Heading>
        <Body color="textMuted">Sign in to join.</Body>
      </View>
    </FormScreen>
  );
}

/** The invite does not work any more, or (with `again`) nothing answered. */
function NotOpened({ again }: { again?: () => void }) {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));
  return (
    <FormScreen
      testID="invite-problem"
      onBack={close}
      footer={
        <>
          {again ? (
            <Button label="Try again" onPress={again} testID="invite-again" />
          ) : (
            <Button
              label="See communities"
              onPress={() => router.replace('/communities' as Href)}
              testID="invite-communities"
            />
          )}
          <Button variant="secondary" label="Close" onPress={close} testID="invite-close" />
        </>
      }
    >
      <Heading accessibilityRole="header">This invite did not open</Heading>
      <Body color="textMuted">
        {again
          ? 'Could not reach Commotion. Check your connection and try again.'
          : 'It does not work any more. Ask the person who sent it for a new one, or find the community yourself.'}
      </Body>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  intro: {
    gap: space[4],
  },
  /** As on 6.9: the buttons, what went wrong, and the line, apart. */
  ways: {
    gap: space[6],
  },
  mark: {
    marginTop: 48 - space[2],
  },
});
