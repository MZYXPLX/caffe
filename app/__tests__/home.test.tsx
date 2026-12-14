import { fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '../src/app/index';
import { AuthProvider } from '../src/lib/auth';
import { getAppEnv } from '../src/lib/appEnv';
import { checkServer, type TypedSupabaseClient } from '../src/lib/supabase';
import { fakeSession, fakeSupabase } from '../testing/fakeSupabase';
import { colors } from '../src/theme/colors';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ checkServer: jest.fn() }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

function renderHome(client: TypedSupabaseClient | null = null) {
  return render(
    <AuthProvider client={client}>
      <HomeScreen />
    </AuthProvider>,
  );
}

const mockGetAppEnv = jest.mocked(getAppEnv);
const mockCheckServer = jest.mocked(checkServer);

describe('Placeholder home screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAppEnv.mockReturnValue('dev');
    mockCheckServer.mockResolvedValue('reachable');
  });

  it('shows the app name in the text colour', async () => {
    await renderHome();
    const title = screen.getByText('Caffe');
    expect(title).toHaveStyle({ color: colors.text });
  });

  it('shows the environment and a reachable server in the muted colour', async () => {
    await renderHome();
    const line = await screen.findByText('dev · server reachable');
    expect(line).toHaveStyle({ color: colors.textMuted });
  });

  it('says when the server did not answer', async () => {
    mockGetAppEnv.mockReturnValue('staging');
    mockCheckServer.mockResolvedValue('unreachable');
    await renderHome();
    expect(await screen.findByText('staging · server not reachable')).toBeOnTheScreen();
  });

  it('shows nothing extra in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await renderHome();
    expect(screen.getByText('Caffe')).toBeOnTheScreen();
    expect(screen.queryByText(/server/)).toBeNull();
    expect(mockCheckServer).not.toHaveBeenCalled();
  });

  it('opens the preview page from the status lines', async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId('env-status'));
    expect(mockPush).toHaveBeenCalledWith('/preview');
  });

  it('has no way to the preview page in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await renderHome();
    expect(screen.queryByTestId('env-status')).toBeNull();
  });

  it('offers sign-in when signed out (D45)', async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-sign-in'));
    expect(mockPush).toHaveBeenCalledWith('/sign-in');
  });

  it('shows the signed-in number and a Profile entry', async () => {
    const fake = fakeSupabase({ session: fakeSession() });
    await renderHome(fake.client);
    expect(await screen.findByTestId('home-phone')).toHaveTextContent('+92 300 0000001');
    await fireEvent.press(screen.getByTestId('home-profile'));
    expect(mockPush).toHaveBeenCalledWith('/profile');
  });
});
