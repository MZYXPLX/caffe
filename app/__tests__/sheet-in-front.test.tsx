// A sheet is a window of its own, so a page that opens afterwards can end up under it. It shows only
// while its own page is the one in front. The tallest one, a list of times, stays clear of the island.
import { act, screen } from '@testing-library/react-native';
import { router, Stack, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Dimensions, StyleSheet, Text } from 'react-native';

import { AskSheet } from '../src/components/communities/parts';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));

const noop = () => {};
const pages = {
  _layout: () => <Stack />,
  index: () => (
    <AskSheet visible title="Leave this hangout?" onClose={noop} testID="sheet">
      <Text>You are out of the chat.</Text>
    </AskSheet>
  ),
  other: () => <Text>Another page</Text>,
};
const hidden = { includeHiddenElements: true };

it('takes a sheet away when another page opens over its own, and brings it back with it', async () => {
  await renderRouter(pages, { initialUrl: '/' });
  expect(screen.getByTestId('sheet', hidden)).toBeTruthy();
  await act(async () => router.push('/other' as Href));
  expect(screen.getByText('Another page')).toBeOnTheScreen();
  expect(screen.queryByTestId('sheet', hidden)).toBeNull();
  await act(async () => router.back());
  expect(screen.getByTestId('sheet', hidden)).toBeTruthy();
});

it('leaves room for the island above and the home bar below', async () => {
  await renderRouter(pages, { initialUrl: '/' });
  const { maxHeight, marginBottom } = StyleSheet.flatten(
    screen.getByTestId('sheet', hidden).props.style,
  ) as { maxHeight: number; marginBottom: number };
  expect(marginBottom).toBe(34 + 16);
  expect(Dimensions.get('window').height - marginBottom - maxHeight).toBe(59 + 16);
});
