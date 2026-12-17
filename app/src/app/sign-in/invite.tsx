// Sign in from a community's invite link (6.8): the community's mark and name, one number field and
// Send code. The right code makes the person a member, then 12.5 welcomes them. Already signed in,
// the link joins and goes straight to the community. A link with no community behind it signs in
// plainly (6.9).
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { ResendWait } from '../../components/ResendWait';
import { Body, Button, CommunityMark, Heading, PhoneField } from '../../components/ui';
import { communitiesData, useCommunityInvite } from '../../data';
import { useAuth } from '../../lib/auth';
import { onwardOf } from '../../lib/signIn';
import { useSendCode } from '../../lib/useSendCode';
import { colors, space } from '../../theme';

export default function SignInInviteScreen() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { status } = useAuth();
  const invited = useCommunityInvite(code);
  const form = useSendCode({ community: code });
  const joining = useRef(false);

  // Already signed in: join and open the community (6.8, odd cases).
  const signedIn = status === 'signedIn';
  const community = invited.status === 'ready' ? invited.data?.community : undefined;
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
  if (!community) return <Redirect href={'/sign-in' as Href} />;

  return (
    <FormScreen
      testID="sign-in-invite"
      street
      footer={
        <>
          <Button
            label={form.sending ? 'Sending code' : 'Send code'}
            onPress={form.submit}
            disabled={form.sending || form.waiting}
            testID="send-code"
          />
          {form.waiting ? <ResendWait seconds={form.left} /> : null}
        </>
      }
    >
      <View style={styles.intro}>
        {/* The board puts the mark 92 from the top, a back button's height lower. */}
        <View style={styles.mark}>
          <CommunityMark name={community.name} size="page" />
        </View>
        <Heading>{`${community.name} invited you to Commotion`}</Heading>
        <Body color="textMuted">Sign in with your mobile number to join.</Body>
      </View>
      <PhoneField
        testID="phone-input"
        value={form.value}
        onChangeText={form.change}
        helper="10 digits, starting with 3. The +92 is added for you. We will send a 6-digit code by WhatsApp or SMS."
        error={form.error}
        autoFocus={!form.tooSoon}
        returnKeyType="send"
        onSubmitEditing={form.submit}
      />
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
