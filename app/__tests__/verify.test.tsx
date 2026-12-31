// "Verify it's you" through the real router on the simulated world, with the drawn camera.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, useRouter, type Href } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import { renderRouter } from 'expo-router/testing-library';
import { Pressable, Text } from 'react-native';

import VerifyScreen from '../src/app/verify';
import { VerifyOffer } from '../src/components/verify/VerifyOffer';
import { AYESHA } from '../src/data/invented';
import { answerVerification, currentWorld, setMyVerification } from '../src/data/sim';
import { useVerifyGate } from '../src/lib/verify/gate';
import { openBoard } from '../testing/world';

let mockStatus = 'signedIn';
let mockUser: string | null = 'ayesha';
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/counterMode', () => ({ useCounterMode: () => 'off' }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: mockStatus, userId: mockUser, phone: '923000000000' }),
  useAuthIfAny: () => null,
}));

jest.setTimeout(30_000);

const joined = jest.fn();
function EventScreen() {
  const verify = useVerifyGate();
  const router = useRouter();
  return (
    <>
      <Pressable testID="join" onPress={() => void verify.run(joined)}>
        <Text>Join</Text>
      </Pressable>
      <Pressable testID="sign-in" onPress={() => router.push('/sign-in' as Href)}>
        <Text>Event screen</Text>
      </Pressable>
    </>
  );
}
function SignIn() {
  const router = useRouter();
  return (
    <Pressable testID="signed-in" onPress={() => router.dismissTo('/' as Href)}>
      <Text>Sign-in screen</Text>
    </Pressable>
  );
}
const app = {
  _layout: () => (
    <>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
      <VerifyOffer />
    </>
  ),
  index: EventScreen,
  'sign-in': SignIn,
  verify: VerifyScreen,
};

/** In small steps: the drawn face turns when the screen has drawn what it is asked. */
async function settle(ms = 300) {
  for (let left = ms; left > 0; left -= 100) {
    await act(async () => jest.advanceTimersByTimeAsync(Math.min(100, left)));
  }
}
async function show(label: string, ms = 600) {
  const { pathname, params } = await openBoard(label);
  await renderRouter(app, { initialUrl: `${pathname}?${new URLSearchParams(params)}` });
  await settle(ms);
}
async function tap(testID: string, ms = 300) {
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle(ms);
}
const part = () => currentWorld()!.verification;
const ayesha = () => part().people[AYESHA.id]!;

beforeEach(() => {
  mockStatus = 'signedIn';
  mockUser = 'ayesha';
  joined.mockClear();
});

it('goes from the offer to a sent video, and shows the reviewer\u2019s answer', async () => {
  await show('V1 The offer');
  expect(screen.getByText("Verify it's you")).toBeOnTheScreen();
  expect(
    screen.getByText(
      "Take a quick video so people know you're real. It's private, seen only by our verification team, and deleted after the check.",
    ),
  ).toBeOnTheScreen();
  await tap('verify-start');
  await tap('verify-take-picture');
  await tap('verify-use-picture');
  expect(screen.getByTestId('verify-woman-next')).toBeDisabled();
  await tap('verify-woman-yes');
  await tap('verify-woman-next');
  await tap('verify-record');
  expect(screen.getByText('Look straight at the phone')).toBeOnTheScreen();
  const { turns } = ayesha().open!;
  await settle(1500);
  expect(screen.getByText(`Turn your head to your ${turns[1]}`)).toBeOnTheScreen();
  expect(screen.getByTestId(`verify-arrow-${turns[1]}`)).toBeOnTheScreen();
  await settle(8000);
  expect(screen.getByTestId('verify-look')).toBeOnTheScreen();
  await tap('verify-send', 3000);
  expect(screen.getByTestId('verify-waiting')).toBeOnTheScreen();
  expect(screen.getByText(/^We check every day from 12 to 10 pm\./)).toBeOnTheScreen();
  expect(ayesha()).toMatchObject({ state: 'waiting', saysWoman: true });
  expect(part().counts).toEqual({ seen: 1, started: 1, finished: 1, not_now: 0 });

  await act(async () => void (await answerVerification(false)));
  await settle();
  expect(screen.getByText(/^The turns do not match what was asked\./)).toBeOnTheScreen();
  expect(currentWorld()!.inbox.pushes.at(-1)).toMatchObject({ link: '/verify' });
});

it('shows how far a video came that closed the app, once, before anything else', async () => {
  new File(Paths.document, 'verification-steps.txt').writeSync('0.0 s  Recording ended');
  await show('V1 The offer');
  expect(screen.getByText('0.0 s  Recording ended')).toBeTruthy();
  expect(screen.queryByTestId('verify-offer')).toBeNull();
  await tap('verify-report-done');
  expect(screen.getByTestId('verify-offer')).toBeTruthy();
  expect(new File(Paths.document, 'verification-steps.txt').exists).toBe(false);
});

it('counts one showing however often its first screen comes back', async () => {
  await show('V1 The offer');
  await tap('verify-start');
  await tap('top-back');
  await tap('verify-not-now');
  expect(part().counts).toEqual({ seen: 1, started: 0, finished: 0, not_now: 1 });
});

it('has a way on when something goes wrong', async () => {
  await show('V7 The video, no face or poor light', 2500);
  expect(screen.getByText(/^We cannot see your face\./)).toBeOnTheScreen();
  await show('V8 The video, two faces', 2500);
  expect(screen.getByText(/^We see two faces\./)).toBeOnTheScreen();
  await show('V10 The video, a call comes in', 4000);
  expect(screen.getByText('The recording stopped')).toBeOnTheScreen();
  await tap('verify-again');
  expect(screen.getByTestId('verify-record')).toBeEnabled();
  await show('V11 The video, camera not allowed');
  expect(screen.getByTestId('verify-settings')).toBeOnTheScreen();
  await show('V12 The video, camera does not answer');
  expect(screen.getByText('The camera does not answer')).toBeOnTheScreen();
});

it('offers the timer when a turn is not seen, with new turns', async () => {
  await show('V9 The video, the time runs out', 10_000);
  expect(screen.getByText('The time ran out')).toBeOnTheScreen();
  await tap('verify-timer');
  await tap('verify-record');
  expect(part().counts.started).toBe(2);
  await settle(13_500);
  expect(screen.getByTestId('verify-look')).toBeOnTheScreen();
});

it('sends again after the connection broke, on the same try', async () => {
  await show('V15 Sending, the connection breaks', 2500);
  expect(screen.getByText('Your video was not sent')).toBeOnTheScreen();
  await tap('verify-send-again', 2500);
  expect(screen.getByTestId('verify-waiting')).toBeOnTheScreen();
  expect(part().counts).toMatchObject({ started: 1, finished: 1 });
});

it.each([
  ['V16 Waiting', 'verify-waiting'],
  ['V17 Verified', 'verify-approved'],
  ['V18 Declined, with the reason', 'verify-try-again'],
  ['V19 Declined, and the last try for today', 'verify-done'],
  ['V20 Too many tries', 'verify-limit'],
  ['V21 Suspended', 'verify-suspended'],
  ['V22 Change the picture', 'verify-change'],
  ['V23 New picture waiting', 'verify-waiting'],
  ['V24 New picture declined', 'verify-declined'],
  ['V25 No internet', 'verify-failed'],
])('%s', async (label, testID) => {
  await show(label);
  expect(screen.getByTestId(testID)).toBeOnTheScreen();
});

it('keeps the person verified while a new picture waits', async () => {
  await show('V23 New picture waiting');
  expect(
    screen.getByText(/You stay verified, and your old picture stays until the new one is approved/),
  ).toBeOnTheScreen();
});

describe('the gate', () => {
  const open = async () => {
    await renderRouter(app, { initialUrl: '/' });
    await settle();
  };
  it('lets a verified person through, and nobody else', async () => {
    await openBoard('V17 Verified');
    await open();
    await tap('join');
    expect(joined).toHaveBeenCalledTimes(1);

    await act(async () => setMyVerification({}));
    await tap('join');
    expect(screen.getByTestId('verify-offer')).toBeOnTheScreen();
    await tap('verify-not-now');
    expect(screen.getByText('Event screen')).toBeOnTheScreen();
    expect(joined).toHaveBeenCalledTimes(1);
  });

  it('goes on with what they were doing once they are verified', async () => {
    await openBoard('V1 The offer');
    await open();
    await tap('join');
    await act(async () => setMyVerification({ state: 'approved', verified: true }));
    await settle();
    await tap('verify-done');
    expect(joined).toHaveBeenCalledTimes(1);
  });
});

it('offers itself once after signing in, over what the person came to', async () => {
  await openBoard('V1 The offer');
  mockStatus = 'signedOut';
  mockUser = null;
  await renderRouter(app, { initialUrl: '/' });
  await settle();
  await tap('sign-in');
  mockStatus = 'signedIn';
  mockUser = 'ayesha';
  await tap('signed-in');
  await settle();
  expect(screen.getByTestId('verify-offer')).toBeOnTheScreen();
  await tap('verify-not-now');
  expect(screen.getByText('Event screen')).toBeOnTheScreen();
  expect(screen.queryByTestId('verify-offer')).toBeNull();
});
