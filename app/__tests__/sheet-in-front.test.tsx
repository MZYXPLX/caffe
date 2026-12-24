// A sheet is a window of its own, and an iPhone keeps it over a page that opens afterwards. It shows
// only while its own page is the one in front. Tests run as an iPhone.
import { act, screen } from '@testing-library/react-native';
import { router, Stack, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Platform, Text } from 'react-native';

import { AskSheet } from '../src/components/communities/parts';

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

describe('a sheet and the page it belongs to', () => {
  afterEach(() => jest.restoreAllMocks());

  it('goes when another page opens over it, and is there again on the way back', async () => {
    await renderRouter(pages, { initialUrl: '/' });
    expect(screen.getByTestId('sheet', hidden)).toBeTruthy();
    await act(async () => router.push('/other' as Href));
    expect(screen.getByText('Another page')).toBeOnTheScreen();
    expect(screen.queryByTestId('sheet', hidden)).toBeNull();
    await act(async () => router.back());
    expect(screen.getByTestId('sheet', hidden)).toBeTruthy();
  });

  it('is left to Android there, which takes it away by itself', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderRouter(pages, { initialUrl: '/' });
    await act(async () => router.push('/other' as Href));
    expect(screen.getByTestId('sheet', hidden)).toBeTruthy();
  });
});
