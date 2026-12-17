// N6a: both ways in, end to end on the simulated world. From a community's link (6.8): the number,
// the code, a member at once, the name (6.10), then the community (12.5). From the counter (6.1):
// the punch waiting, the code, the name, then the new card (6.7).
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import SignInCodeScreen from '../src/app/sign-in/code';
import SignInPhoneScreen from '../src/app/sign-in/index';
import SignInInviteScreen from '../src/app/sign-in/invite';
import SignInNameScreen from '../src/app/sign-in/name';
import { MARGIN_NOTES } from '../src/data/invented';
import {
  currentWorld,
  loadWorld,
  nextBanner,
  resetWorld,
  sessionAccount,
  simSignOut,
} from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { HIRA_INVITE } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/sign-in',
    useLocalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: unknown }) => (
      <Text testID="redirect">{JSON.stringify(href)}</Text>
    ),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const secureStoreReset = (SecureStore as unknown as { __reset: () => void }).__reset;

beforeEach(async () => {
  jest.clearAllMocks();
  secureStoreReset();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  mockParams = {};
  await resetWorld();
  await simSignOut();
});

const withAuth = (element: React.ReactElement) => render(<AuthProvider>{element}</AuthProvider>);
const lastPush = () => mockRouter.push.mock.calls.at(-1)?.[0];

/** Types the number, sends the code, and opens the code screen with what Send code passed on. */
async function sendCodeTo(local: string) {
  await fireEvent.changeText(await screen.findByTestId('phone-input'), local);
  await fireEvent.press(screen.getByTestId('send-code'));
  await waitFor(() => expect(lastPush()).toMatchObject({ pathname: '/sign-in/code' }));
  return lastPush().params as Record<string, string>;
}

/** The code from the simulated WhatsApp message, typed in; returns where it went on to. */
async function typeTheCode(params: Record<string, string>) {
  const code = /^\d{6}/.exec(nextBanner(currentWorld()!)!.text)![0];
  await screen.unmount();
  mockParams = params;
  await withAuth(<SignInCodeScreen />);
  await fireEvent.changeText(await screen.findByTestId('code-input'), code);
  await waitFor(() => expect(lastPush()).toMatchObject({ pathname: '/sign-in/name' }));
  return lastPush().params as Record<string, string>;
}

describe('6.8 from a community invite link', () => {
  it('shows the community, then makes the person a member as soon as the code is right', async () => {
    mockParams = { code: MARGIN_NOTES };
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByText('Margin Notes invited you to Commotion')).toBeOnTheScreen();
    expect(screen.getByText('Sign in with your mobile number to join.')).toBeOnTheScreen();

    const codeParams = await sendCodeTo('321 7654321');
    expect(codeParams).toMatchObject({ phone: '+923217654321', community: MARGIN_NOTES });

    const nameParams = await typeTheCode(codeParams);
    const me = sessionAccount(currentWorld()!)!;
    expect(me.phone).toBe('+923217654321');
    expect(
      currentWorld()!.communities.memberships.some(
        (m) => m.userId === me.id && m.communityId === MARGIN_NOTES && m.kind === 'member',
      ),
    ).toBe(true);
    expect(nameParams).toEqual({ community: MARGIN_NOTES });

    // A new number has no name: 6.10 asks, then opens the community with its welcome (12.5).
    await screen.unmount();
    mockParams = nameParams;
    await withAuth(<SignInNameScreen />);
    const field = await screen.findByTestId('name-input');
    expect(screen.getByTestId('name-continue')).toBeDisabled();
    await fireEvent.changeText(field, '  Sana   Iqbal ');
    await fireEvent.press(screen.getByTestId('name-continue'));
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/communities/[id]',
        params: { id: MARGIN_NOTES, welcome: '1' },
      }),
    );
    expect(sessionAccount(currentWorld()!)!.name).toBe('Sana Iqbal');
  });

  it('already signed in: joins and goes straight to the community', async () => {
    await resetWorld();
    await loadWorld();
    mockParams = { code: MARGIN_NOTES };
    await withAuth(<SignInInviteScreen />);
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/communities/[id]',
        params: { id: MARGIN_NOTES, welcome: '1' },
      }),
    );
  });

  it('a link with no community behind it signs in plainly', async () => {
    mockParams = { code: 'no-such-link' };
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByTestId('redirect')).toHaveTextContent('"/sign-in"');
  });
});

describe('6.1 from the counter, with a punch waiting', () => {
  it('signs in with the number the barista added, then opens the new card', async () => {
    const invite = currentWorld()!.loyalty.invites.find((i) => i.id === HIRA_INVITE)!;
    mockParams = { invite: HIRA_INVITE };
    await withAuth(<SignInPhoneScreen />);
    expect(await screen.findByText(/Use the number you gave at Grove Coffee/)).toBeOnTheScreen();
    const codeParams = await sendCodeTo(invite.phone.replace('+92', ''));
    const nameParams = await typeTheCode(codeParams);
    expect(nameParams).toEqual({ invite: HIRA_INVITE });

    // Hira gave her name at the counter, so 6.10 is not asked again: on to the card (6.7).
    await screen.unmount();
    mockParams = nameParams;
    await withAuth(<SignInNameScreen />);
    expect(await screen.findByTestId('redirect')).toHaveTextContent(
      JSON.stringify({ pathname: '/sign-in/welcome', params: { invite: HIRA_INVITE } }),
    );
    expect(screen.queryByTestId('name-input')).toBeNull();
    expect(sessionAccount(currentWorld()!)!.phone).toBe(invite.phone);
  });
});
