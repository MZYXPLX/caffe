// "Verify it's you": the picture and the short live video our team checks once, before a person joins
// or starts an event or a hangout. Not on the design sheet: its boards are V1 to V28 on /preview.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { VerifyOutline } from '../components/outlines/verify';
import { PeopleScreen, PeopleTop } from '../components/people/parts';
import { SignInGate } from '../components/SignInGate';
import { VerifyFlow, type Step } from '../components/verify/VerifyFlow';
import { getAppEnv } from '../lib/appEnv';
import { useAuth } from '../lib/auth';

export default function VerifyScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { why, step, go, at } = useLocalSearchParams<{
    why?: string;
    /** Boards only. */
    step?: Step;
    go?: string;
    at?: string;
  }>();
  if (status !== 'signedIn') {
    return (
      <PeopleScreen
        top={
          <PeopleTop
            close
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
          />
        }
      >
        <SignInGate
          title="Sign in to verify it's you"
          next="/verify"
          outline={<VerifyOutline />}
        >
          {null}
        </SignInGate>
      </PeopleScreen>
    );
  }
  const board = step && getAppEnv() !== 'prod' ? { step, go: go === 'yes' } : undefined;
  return <VerifyFlow key={at} why={why} board={board} />;
}
