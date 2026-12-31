// In place of a check-in or reward code, once the account has moved to another phone (CLAUDE.md,
// Account and notifications; 7.10). Nothing happens by itself: signing in again here makes this the
// account's phone, and stops the code on the other one.
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '../../lib/auth';
import { AND_REWARDS } from '../../lib/xpWords';
import { FormScreen } from '../FormScreen';
import { signInHref } from '../SignInGate';
import { Body, Button, Heading } from '../ui';

export type AnotherPhoneViewProps = {
  /** The code to come back to after signing in. */
  next: string;
  onClose: () => void;
};

export function AnotherPhoneView({ next, onClose }: AnotherPhoneViewProps) {
  const router = useRouter();
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  const signInAgain = async () => {
    setBusy(true);
    // Signing out forgets this phone's old secret even when the server does not answer.
    await signOut().catch(() => {});
    router.replace(signInHref(next));
  };

  return (
    <FormScreen
      testID="another-phone"
      footer={
        <>
          <Button
            label="Sign in again"
            onPress={() => void signInAgain()}
            disabled={busy}
            testID="another-phone-sign-in"
          />
          <Button
            variant="secondary"
            label="Not now"
            onPress={onClose}
            testID="another-phone-close"
          />
        </>
      }
    >
      <Heading accessibilityRole="header">Your account is now used on another phone</Heading>
      <Body color="textMuted">
        {`Your code works on one phone at a time. To use it here, sign in again. The code on the other phone then stops working. Your cards${AND_REWARDS} stay as they are.`}
      </Body>
    </FormScreen>
  );
}
