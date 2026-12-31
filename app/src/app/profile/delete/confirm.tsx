// Delete account: confirm with a fresh sign-in (7.6). It proves it is the person, in case someone
// else has their phone open. Nothing happens by itself once they are signed in: Delete is pressed.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ReadState } from '../../../components/account/parts';
import { ErrorLine } from '../../../components/ErrorLine';
import { FormScreen } from '../../../components/FormScreen';
import { DeleteConfirmOutline } from '../../../components/outlines/account';
import { ProviderButtons } from '../../../components/signIn/ProviderButtons';
import { SignInGate } from '../../../components/SignInGate';
import { Body, Button, Heading, Icon, TextField } from '../../../components/ui';
import { accountData, useSignIns, type DeleteResult, type Proof } from '../../../data';
import { useAuth } from '../../../lib/auth';
import { useBackName } from '../../../lib/backName';
import { previewFailed } from '../../../lib/preview';
import { proofProvider } from '../../../lib/signInMethods';
import { problemText, providerName } from '../../../lib/signInProblem';
import { forgetOffer } from '../../../lib/verify/offered';

const NOT_YET = 'Your account cannot be deleted from the app yet. Nothing was deleted.';
const REFUSED: Record<Extract<DeleteResult, { ok: false }>['reason'], string> = {
  signIn: 'That sign-in is too old by now. Sign in once more, then delete.',
  newSignIn:
    'You added that sign-in less than a day ago. Use your older one, or try again tomorrow. Nothing was deleted.',
  blocked: 'Nothing was deleted. Message the Commotion team first.',
  unavailable: NOT_YET,
  wrong: NOT_YET,
  tooMany: NOT_YET,
};
const NO_SIGN_IN = 'That did not work. Nothing was deleted. Check your internet and try again.';
const FAILED =
  'Could not delete your account. Nothing was deleted. Check your connection and try again.';

export default function DeleteAccountConfirmScreen() {
  const router = useRouter();
  const backTo = useBackName('Settings');
  return (
    <FormScreen
      testID="delete-account-confirm"
      street
      fill
      backTo={backTo}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
    >
      <Heading accessibilityRole="header">Make sure it is you</Heading>
      <SignInGate
        title="Sign in to delete your account"
        next="/profile/delete"
        outline={<DeleteConfirmOutline />}
      >
        <Confirm />
      </SignInGate>
    </FormScreen>
  );
}

function Confirm() {
  const router = useRouter();
  const { userId } = useAuth();
  const { loaded, retry } = useSignIns();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<'signIn' | 'delete' | null>(null);
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const [error, setError] = useState<string | null>(previewFailed(preview) ? NO_SIGN_IN : null);
  const [password, setPassword] = useState('');
  const [openedAt] = useState(() => Date.now());

  if (loaded.status !== 'ready') {
    return (
      <ReadState
        status={loaded.status}
        outline={<DeleteConfirmOutline />}
        note="Nothing was deleted."
        onRetry={retry}
      />
    );
  }
  const signIns = loaded.data;
  const provider = signIns ? proofProvider(signIns.methods, openedAt) : null;
  const byPassword = signIns?.testLogin === true && provider === null;

  async function prove(proof: Proof) {
    setBusy('signIn');
    setError(null);
    const result = await accountData()
      .confirmDelete(proof)
      .catch(() => ({ ok: false as const, reason: 'failed' as const }));
    setBusy(null);
    if (result.ok) setConfirmed(true);
    else if (typeof proof === 'object' && result.reason === 'failed') {
      setError('That password is wrong. Nothing was deleted.');
    } else if (result.reason === 'network' || result.reason === 'failed') setError(NO_SIGN_IN);
    // They closed Google's or Apple's sheet: nothing is said.
    else if (result.reason !== 'cancelled') {
      setError(problemText(result.reason, provider ?? 'google'));
    }
  }

  async function onDelete() {
    setBusy('delete');
    setError(null);
    const result = await accountData()
      .deleteAccount()
      .catch(() => null);
    if (result?.ok) {
      if (userId) forgetOffer(userId).catch(() => {});
      // The account is gone and the phone signed out: nothing of it stays behind this screen.
      router.dismissTo('/explore' as Href);
      router.push({
        pathname: '/profile/delete/done',
        params: result.appleLeft ? { apple: 'left' } : {},
      } as unknown as Href);
      return;
    }
    setBusy(null);
    if (result?.reason === 'signIn' || result?.reason === 'newSignIn') setConfirmed(false);
    setError(result ? REFUSED[result.reason] : FAILED);
  }

  return (
    <>
      <Body color="textMuted">
        {provider
          ? `Sign in with ${providerName[provider]} once more, with the account you use here. Then you can delete.`
          : byPassword
            ? 'Type the password of this test account once more. Then you can delete.'
            : NOT_YET}
      </Body>
      {confirmed ? (
        <View style={styles.done} accessibilityLiveRegion="polite" testID="delete-confirmed">
          <Icon icon={Check} size="inline" />
          <Body>Thanks, it is you.</Body>
        </View>
      ) : provider ? (
        <ProviderButtons
          only={[provider]}
          disabled={busy !== null}
          onPick={(one) => void prove(one)}
        />
      ) : byPassword ? (
        <View style={styles.block}>
          <TextField
            testID="delete-password"
            label="Password"
            value={password}
            onChangeText={setPassword}
            multiline={false}
            secureTextEntry
            autoCapitalize="none"
          />
          <Button
            variant="secondary"
            label="Check"
            disabled={busy !== null || !password}
            onPress={() => void prove({ password })}
            testID="delete-password-check"
          />
        </View>
      ) : null}
      {error ? <ErrorLine text={error} testID="delete-error" /> : null}
      <View style={styles.room} />
      <View style={styles.block}>
        <Button
          variant="destructive"
          label={busy === 'delete' ? 'Deleting' : 'Delete my account'}
          onPress={() => void onDelete()}
          disabled={!confirmed || busy !== null}
          testID="delete-confirm"
        />
        <Button
          variant="secondary"
          size="compact"
          label="Keep my account"
          onPress={() => router.dismissTo('/profile' as Href)}
          disabled={busy === 'delete'}
          testID="delete-keep"
        />
      </View>
    </>
  );
}

export const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  // The two buttons stand at the bottom of the screen.
  room: {
    flexGrow: 1,
  },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
