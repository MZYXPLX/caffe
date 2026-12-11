import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../src/app/index';
import { getAppEnv } from '../src/lib/appEnv';
import { checkServer } from '../src/lib/supabase';
import { colors } from '../src/theme/colors';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ checkServer: jest.fn() }));

const mockGetAppEnv = jest.mocked(getAppEnv);
const mockCheckServer = jest.mocked(checkServer);

describe('Placeholder home screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAppEnv.mockReturnValue('dev');
    mockCheckServer.mockResolvedValue('reachable');
  });

  it('shows the app name in the text colour', async () => {
    await render(<HomeScreen />);
    const title = screen.getByText('Caffe');
    expect(title).toHaveStyle({ color: colors.text });
  });

  it('shows the environment and a reachable server in the muted colour', async () => {
    await render(<HomeScreen />);
    const line = await screen.findByText('dev · server reachable');
    expect(line).toHaveStyle({ color: colors.textMuted });
  });

  it('says when the server did not answer', async () => {
    mockGetAppEnv.mockReturnValue('staging');
    mockCheckServer.mockResolvedValue('unreachable');
    await render(<HomeScreen />);
    expect(await screen.findByText('staging · server not reachable')).toBeOnTheScreen();
  });

  it('shows nothing extra in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await render(<HomeScreen />);
    expect(screen.getByText('Caffe')).toBeOnTheScreen();
    expect(screen.queryByText(/server/)).toBeNull();
    expect(mockCheckServer).not.toHaveBeenCalled();
  });
});
