// Set up this phone, every problem (15.12): a wrong code stays in the field, a dead one leaves it.
import { fireEvent, render, screen } from '@testing-library/react-native';

import CounterSetupScreen from '../src/app/counter-setup';
import { setUpProblemText, type SetUpProblem } from '../src/lib/counter';

const mockSetUp = jest.fn();
jest.mock('../src/lib/counterMode', () => ({ useCounter: () => ({ setUp: mockSetUp }) }));
jest.mock('../src/lib/auth', () => ({ useAuth: () => ({ status: 'signedOut' }) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

it.each<[SetUpProblem, string]>([
  ['wrong', 'K7P4-8QMX'],
  ['network', 'K7P4-8QMX'],
  ['tooMany', ''],
  ['expired', ''],
])('after %s the field reads "%s"', async (problem, left) => {
  mockSetUp.mockResolvedValue({ ok: false, problem });
  await render(<CounterSetupScreen />);
  await fireEvent.changeText(screen.getByTestId('counter-setup-code'), 'K7P48QMX');
  await fireEvent.press(screen.getByTestId('counter-setup-button'));
  expect(await screen.findByText(setUpProblemText[problem])).toBeOnTheScreen();
  expect(screen.getByTestId('counter-setup-code').props.value).toBe(left);
});
