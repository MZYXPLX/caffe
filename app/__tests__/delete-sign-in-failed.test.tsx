// Delete account: the sign-in did not work (7.33). Nothing is deleted and Delete stays off.
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import DeleteAccountConfirmScreen from '../src/app/profile/delete/confirm';

const mockConfirm = jest.fn();
jest.mock('../src/data', () => ({
  accountData: () => ({ confirmDelete: mockConfirm }),
  useSignIns: () => ({ loaded: { status: 'ready', data: { methods: [] } }, retry: jest.fn() }),
}));
jest.mock('../src/lib/signInMethods', () => ({ proofProvider: () => 'google' }));
jest.mock('../src/lib/auth', () => ({ useAuth: () => ({ userId: 'me' }) }));
jest.mock('../src/components/SignInGate', () => ({
  SignInGate: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('../src/components/signIn/ProviderButtons', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ProviderButtons: ({ onPick }: { onPick: (one: string) => void }) => (
      <Text onPress={() => onPick('google')}>Continue with Google</Text>
    ),
  };
});
// These screens stand alone here, with no page under them (ways-back.test.tsx has the real router).
jest.mock('../src/lib/backName', () => ({ useBackName: (otherwise: string) => otherwise }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const LINE = 'That did not work. Nothing was deleted. Check your internet and try again.';

it.each(['network', 'failed'])('after %s says so and leaves Delete off', async (reason) => {
  mockConfirm.mockResolvedValue({ ok: false, reason });
  await render(<DeleteAccountConfirmScreen />);
  await fireEvent.press(screen.getByText('Continue with Google'));
  expect(await screen.findByText(LINE)).toBeOnTheScreen();
  expect(screen.getByTestId('delete-confirm')).toBeDisabled();
});

it('says nothing when the sheet was closed', async () => {
  mockConfirm.mockResolvedValue({ ok: false, reason: 'cancelled' });
  await render(<DeleteAccountConfirmScreen />);
  await fireEvent.press(screen.getByText('Continue with Google'));
  expect(screen.queryByTestId('delete-error')).toBeNull();
  expect(screen.getByTestId('delete-confirm')).toBeDisabled();
});
