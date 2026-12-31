// The notification for a café that has a punch card now (7.8, its row on 7.9): whoever asked for the card
// reads it, and a tap opens the café.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import NotificationsScreen from '../src/app/notifications';
import { AuthProvider } from '../src/lib/auth';
import { colors } from '../src/theme';
import { openBoard } from '../testing/world';

const mockRouter = { navigate: jest.fn(), canGoBack: () => true, back: jest.fn() };
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

it('shows the café, not in pink, what it says and opens it', async () => {
  await openBoard('7.8 Notifications, a café has a punch card now');
  await render(
    <AuthProvider>
      <NotificationsScreen />
    </AuthProvider>,
  );
  await act(async () => {});
  const row = screen.getByRole('button', { name: /Juniper now has a punch card/ });
  expect(screen.getByText('8 punches = 1 free drink')).toBeOnTheScreen();
  const drawn = JSON.stringify(row, (key, value) =>
    ['parent', '_fiber', 'unstable_fiber', 'return'].includes(key) ? undefined : value,
  );
  // The café's building in place of the icon. Its sign is pink only where the person holds a card.
  expect(
    within(row).queryByTestId('notification-icon', { includeHiddenElements: true }),
  ).toBeNull();
  expect(drawn).not.toContain(colors.pink);
  await fireEvent.press(row);
  expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore/cafe/juniper');
});
