// Add another sign-in (Profile): with Google and Apple both on the account, either one gets the
// person in. One can be added and none taken away.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { Group, ReadState } from '../../components/account/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { SignInsOutline } from '../../components/outlines/account';
import { ProviderButtons } from '../../components/signIn/ProviderButtons';
import { SignInRows } from '../../components/signIn/SignInRows';
import { SignInGate } from '../../components/SignInGate';
import { Body, Heading } from '../../components/ui';
import { accountData, useSignIns } from '../../data';
import { useBackName } from '../../lib/backName';
import { missingProviders } from '../../lib/signInMethods';
import { problemText, providerName, type Provider } from '../../lib/signInProblem';
import { AND_REWARDS } from '../../lib/xpWords';

export default function SignInsScreen() {
  const router = useRouter();
  const backTo = useBackName('Settings');
  return (
    <FormScreen
      testID="sign-ins"
      backTo={backTo}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
    >
      <Heading accessibilityRole="header">Add another sign-in</Heading>
      <SignInGate title="Sign in first" next="/profile/sign-ins" outline={<SignInsOutline />}>
        <Methods />
      </SignInGate>
    </FormScreen>
  );
}

function Methods() {
  const { loaded, retry } = useSignIns();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Provider | null>(null);

  if (loaded.status !== 'ready') {
    return <ReadState status={loaded.status} outline={<SignInsOutline />} onRetry={retry} />;
  }
  if (!loaded.data) return <Body color="textMuted">This cannot be changed from the app yet.</Body>;
  const { methods } = loaded.data;
  const missing = missingProviders(methods);

  async function add(provider: Provider) {
    setBusy(true);
    setError(null);
    const result = await accountData().addSignIn(provider);
    if (result.ok) {
      setAdded(provider);
      retry();
    } else setError(problemText(result.reason, provider));
    setBusy(false);
  }

  return (
    <>
      <Body color="textMuted">
        {missing.length > 0
          ? `Connect the other one too. Then either of them opens this account, with the same cards${AND_REWARDS}.`
          : 'Both are connected. Either of them opens this account.'}
      </Body>
      {methods.length > 0 ? (
        <Group title="Connected">
          <SignInRows methods={methods} />
        </Group>
      ) : null}
      {added ? (
        <Body accessibilityLiveRegion="polite" testID="sign-in-added">
          {`${providerName[added]} is connected.`}
        </Body>
      ) : null}
      {error ? <ErrorLine text={error} testID="sign-in-error" /> : null}
      {missing.length > 0 ? (
        <ProviderButtons only={missing} disabled={busy} onPick={(provider) => void add(provider)} />
      ) : null}
    </>
  );
}
