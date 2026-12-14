// S1 step 2: the five tabs, in the real router. Home is where the app opens.
import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import Explore from '../src/app/(tabs)/explore';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Wallet from '../src/app/(tabs)/wallet';
import { colors } from '../src/theme';

const app = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>Home screen</Text>,
  '(tabs)/explore': Explore,
  '(tabs)/communities': Communities,
  '(tabs)/wallet': Wallet,
  '(tabs)/leaderboard': Leaderboard,
};

const tab = (name: string) => screen.getByRole('tab', { name });
const titles = ['Explore', 'Communities', 'Wallet', 'Leaderboard'];

describe('tab bar', () => {
  it('opens on Home, with the five tabs in order', async () => {
    const view = await renderRouter(app, { initialUrl: '/' });
    expect(view.getPathname()).toBe('/');
    expect(screen.getByText('Home screen')).toBeOnTheScreen();
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual([
      'Home',
      ...titles,
    ]);
    expect(tab('Home')).toBeSelected();
  });

  it('marks the active tab in text white at 600, the others muted, with no burgundy', async () => {
    await renderRouter(app, { initialUrl: '/' });
    const label = (name: string) => screen.getByText(name, { includeHiddenElements: true });
    expect(label('Home')).toHaveStyle({
      color: colors.text,
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
      fontSize: 12,
    });
    expect(label('Wallet')).toHaveStyle({
      color: colors.textMuted,
      fontFamily: 'AtkinsonHyperlegibleNext_400Regular',
    });
    expect(JSON.stringify(screen.toJSON())).not.toContain(colors.action);
  });

  it('goes to each tab’s screen and back', async () => {
    const view = await renderRouter(app, { initialUrl: '/' });
    for (const title of titles) {
      await fireEvent.press(tab(title));
      expect(view.getPathname()).toBe(`/${title.toLowerCase()}`);
      // Explore is built; the others are placeholders with their name as the headline.
      if (title === 'Explore') expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
      else expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
      expect(tab(title)).toBeSelected();
      expect(tab('Home')).not.toBeSelected();
    }
    await fireEvent.press(tab('Home'));
    expect(view.getPathname()).toBe('/');
    expect(tab('Home')).toBeSelected();
  });
});
