// Sign in from a community's invite link (6.8): the community's mark and name, and the two buttons.
// Signing in makes the person a member, then 12.5 welcomes them. Already signed in, the link joins
// and goes straight to the community. A link with no community behind it signs in plainly (6.9).
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { ProviderButtons } from '../../components/signIn/ProviderButtons';
import { useProviderSignIn } from '../../components/signIn/useProviderSignIn';
import { Body, CommunityMark, Heading } from '../../components/ui';
import { communitiesData, useInvite } from '../../data';
import { useAuth } from '../../lib/auth';
import { onwardOf } from '../../lib/signIn';
import type { Provider } from '../../lib/signInProblem';
import { colors, space } from '../../theme';

export default function SignInInviteScreen() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { status } = useAuth();
  const invited = useInvite(code);
  const trip = useMemo(() => ({ community: code }), [code]);
  const { pick, busy, error } = useProviderSignIn(trip);
  const joining = useRef(false);

  // Already signed in: join and open the community (6.8, odd cases).
  // Signing in here does the rest itself, once the sign-up is finished.
  const signedIn = status === 'signedIn' && !busy;
  const community = invited.status === 'ready' ? invited.data : undefined;
  useEffect(() => {
    if (!signedIn || !code || !community || joining.current) return;
    joining.current = true;
    communitiesData()
      .joinFromInvite(code)
      .then((joined) => {
        const id = joined.ok ? joined.communityId : community.id;
        router.replace(onwardOf({ community: id }) as unknown as Href);
      });
  }, [signedIn, code, community, router]);

  if (invited.status === 'loading' || status === 'loading' || (signedIn && community)) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (!community) return <Redirect href={(signedIn ? '/' : '/sign-in') as Href} />;

  const start = (provider: Provider) => {
    // From here on the sign-in joins by itself, also while the person is already signed in.
    joining.current = true;
    void pick(provider);
  };

  return (
    <FormScreen
      testID="sign-in-invite"
      street
      bottomSpace={space[4]}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="sign-in-error" /> : null}
          <ProviderButtons onPick={start} disabled={busy} />
          <LegalLine />
        </>
      }
    >
      <View style={styles.intro}>
        {/* The board puts the mark 92 from the top, a back button's height lower. */}
        <View style={styles.mark}>
          <CommunityMark name={community.name} size="page" />
        </View>
        <Heading>{`${community.name} invited you to Commotion`}</Heading>
        <Body color="textMuted">Sign in to join.</Body>
      </View>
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
  mark: {
    marginTop: 48 - space[2],
  },
});
