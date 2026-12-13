import { usePathname, useRouter, type Href } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '../lib/auth';
import { colors, space } from '../theme';
import { Body, Button, Card, Heading } from './ui';

// D45: the app opens without sign-in. Anything that needs an account asks at the first action
// that needs it, then comes back to where the person was.

/** The sign-in route, carrying where to go after signing in. */
export function signInHref(next?: string): Href {
  const target = next && next.startsWith('/') && !next.startsWith('/sign-in') ? next : undefined;
  return (target ? `/sign-in?next=${encodeURIComponent(target)}` : '/sign-in') as Href;
}

/**
 * Returns `requireSignIn(next?)`. Call it at the start of an action that needs an account:
 * it returns true when signed in, otherwise opens sign-in and returns false.
 *
 *   const requireSignIn = useRequireSignIn();
 *   onPress={() => { if (requireSignIn()) checkIn(); }}
 */
export function useRequireSignIn(): (next?: string) => boolean {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (next?: string) => {
      if (status === 'signedIn') return true;
      router.push(signInHref(next ?? pathname));
      return false;
    },
    [status, router, pathname],
  );
}

export type SignInGateProps = {
  children: ReactNode;
  /** Why this screen needs an account, in a few words. */
  title?: string;
  body?: string;
  /** Where to return after signing in. Defaults to the current screen. */
  next?: string;
};

/** Shows its children when signed in; otherwise a short card that leads to sign-in. */
export function SignInGate({
  children,
  title = 'Sign in to continue',
  body = 'Use your mobile number. We will send a 6-digit code by WhatsApp or SMS.',
  next,
}: SignInGateProps) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  if (status === 'signedIn') return <>{children}</>;
  if (status === 'loading') {
    return (
      <View style={styles.loading} testID="sign-in-gate-loading">
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  return (
    <Card style={styles.card} testID="sign-in-gate">
      <Heading level="section">{title}</Heading>
      <Body color="textMuted">{body}</Body>
      <Button label="Sign in" onPress={() => router.push(signInHref(next ?? pathname))} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[3],
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
  },
});
