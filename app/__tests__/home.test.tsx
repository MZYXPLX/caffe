import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../src/app/index';
import { colors } from '../src/theme/colors';

describe('Placeholder home screen', () => {
  it('shows the app name in the text colour', async () => {
    await render(<HomeScreen />);
    const title = screen.getByText('Caffe');
    expect(title).toHaveStyle({ color: colors.text });
  });
});
