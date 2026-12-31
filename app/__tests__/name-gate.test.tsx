// What sign-in left open is asked at the next start, also when the server answers late (D117).
import { act, render, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { NameGate } from '../src/components/NameGate';
import { forgetConnectionForTests, setWorldConnection } from '../src/lib/connection';
import { mySignUp, type SignUp } from '../src/lib/signUp';

const mockRouter = { push: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/',
}));
const mockAuth = { status: 'signedIn', userId: 'a', banned: false, client: {}, simulated: false };
jest.mock('../src/lib/auth', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/lib/counterMode', () => ({ useCounterMode: () => 'off' }));
jest.mock('../src/lib/profile', () => ({
  useProfile: () => ({ state: { status: 'ready', profile: { display_name: 'Example' } } }),
}));
jest.mock('../src/lib/signUp', () => ({ mySignUp: jest.fn() }));

const ask = jest.mocked(mySignUp);
const owes: SignUp = { terms: '2026-12-23', name: 'Example', finished: false, testLogin: false };

/** The app's own listeners for coming to the front. */
let front: ((state: string) => void)[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  forgetConnectionForTests();
  front = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    front.push(listener as (state: string) => void);
    return { remove: () => (front = front.filter((l) => l !== listener)) } as never;
  });
  ask.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(owes);
});

const unanswered = async () => {
  await render(<NameGate />);
  await waitFor(() => expect(front).toHaveLength(1));
  // Without an answer the app goes on as it is.
  expect(mockRouter.push).not.toHaveBeenCalled();
};
const asked = () => waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/sign-in/terms'));

describe('the terms when the server did not answer at the start', () => {
  it('asks again when the app comes back to the front', async () => {
    await unanswered();
    await act(async () => front.forEach((listener) => listener('active')));
    await asked();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks again when the connection returns', async () => {
    await unanswered();
    await act(async () => {
      setWorldConnection(false);
      setWorldConnection(true);
    });
    await asked();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
