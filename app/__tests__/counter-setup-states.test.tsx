// Set up this phone, every problem (15.12): a wrong code stays in the field, a dead one leaves it.
// And what somebody who is signed in here is asked before the code goes anywhere.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, ScrollView } from 'react-native';

import CounterSetupScreen from '../src/app/counter-setup';
import { setUpProblemText, type SetUpProblem } from '../src/lib/counter';

const mockSetUp = jest.fn();
jest.mock('../src/lib/counterMode', () => ({ useCounter: () => ({ setUp: mockSetUp }) }));
let mockStatus = 'signedOut';
jest.mock('../src/lib/auth', () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  mockStatus = 'signedOut';
  mockSetUp.mockReset();
});

const typeCode = async () => {
  await fireEvent.changeText(screen.getByTestId('counter-setup-code'), 'K7P48QMX');
  await fireEvent.press(screen.getByTestId('counter-setup-button'));
};

it.each<[SetUpProblem, string]>([
  ['wrong', 'K7P4-8QMX'],
  ['network', 'K7P4-8QMX'],
  ['tooMany', ''],
  ['expired', ''],
])('after %s the field reads "%s"', async (problem, left) => {
  mockSetUp.mockResolvedValue({ ok: false, problem });
  await render(<CounterSetupScreen />);
  await typeCode();
  expect(await screen.findByText(setUpProblemText[problem])).toBeOnTheScreen();
  expect(screen.getByTestId('counter-setup-code').props.value).toBe(left);
});

it('asks whoever is signed in first, and going back leaves the code unused', async () => {
  mockStatus = 'signedIn';
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await render(<CounterSetupScreen />);
  await typeCode();
  expect(screen.getByText('This phone will show only the counter')).toBeOnTheScreen();
  expect(screen.getByText(/^You will be signed out on it/)).toBeOnTheScreen();
  expect(screen.getByText(/an owner of the café types their PIN on this phone/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByTestId('counter-setup-no'));
  expect(screen.getByTestId('counter-setup-code').props.value).toBe('K7P4-8QMX');
  // Android Back goes to the code as well, not off the page.
  await fireEvent.press(screen.getByTestId('counter-setup-button'));
  const [, goBack] = listen.mock.calls.filter(([event]) => event === 'hardwareBackPress').at(-1)!;
  await act(async () => {
    expect((goBack as () => boolean)()).toBe(true);
  });
  expect(screen.getByTestId('counter-setup-code')).toBeOnTheScreen();
  expect(mockSetUp).not.toHaveBeenCalled();
  listen.mockRestore();
});

it('sends the code once they agree, and is back at it when it is refused', async () => {
  mockStatus = 'signedIn';
  mockSetUp.mockResolvedValue({ ok: false, problem: 'wrong' });
  await render(<CounterSetupScreen />);
  await typeCode();
  await fireEvent.press(screen.getByTestId('counter-setup-yes'));
  expect(mockSetUp).toHaveBeenCalledWith('K7P48QMX');
  expect(await screen.findByText(setUpProblemText.wrong)).toBeOnTheScreen();
  expect(screen.queryByTestId('counter-setup-warning')).toBeNull();
});

it('waits until it knows whether somebody is signed in', async () => {
  mockStatus = 'loading';
  await render(<CounterSetupScreen />);
  await typeCode();
  expect(screen.getByTestId('counter-setup-button')).toBeDisabled();
  expect(mockSetUp).not.toHaveBeenCalled();
});

it('brings what is wrong with the code into view, over the button at the foot', async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
  mockSetUp.mockResolvedValue({ ok: false, problem: 'wrong' });
  await render(<CounterSetupScreen />);
  await typeCode();
  await screen.findByText(setUpProblemText.wrong);
  const page = screen.getByTestId('counter-setup');
  const scroll = page.queryAll((node) => node.type === 'RCTScrollView')[0]!;
  await fireEvent(scroll, 'layout', { nativeEvent: { layout: { height: 400 } } });
  await fireEvent(screen.getByTestId('counter-setup-field'), 'layout', {
    nativeEvent: { layout: { y: 380, height: 220 } },
  });
  // The field and the line under it end at 600 on the page, and 16 stay free under them.
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 216, animated: false });
  scrollTo.mockRestore();
});
