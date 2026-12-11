import { render, screen } from '@testing-library/react-native';

import GalleryScreen from '../src/app/gallery';
import { getAppEnv } from '../src/lib/appEnv';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`redirect to ${href}`}</Text>;
  },
}));

const mockGetAppEnv = jest.mocked(getAppEnv);

function allText(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(allText);
  const { children } = node as { children?: unknown };
  return allText(children ?? null);
}

describe('Component gallery', () => {
  it('shows every M1a component group in dev', async () => {
    mockGetAppEnv.mockReturnValue('dev');
    await render(<GalleryScreen />);
    for (const title of [
      'Colour',
      'Type',
      'Icons',
      'Buttons',
      'Chips',
      'Card and inner box',
      'Text inputs',
    ]) {
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    }
    expect(screen.getAllByRole('button', { name: 'Check in at Grove' })).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Check in opens at 7:30 am' })).toBeDisabled();
  });

  it('follows the copy rules', async () => {
    mockGetAppEnv.mockReturnValue('staging');
    await render(<GalleryScreen />);
    const text = allText(screen.toJSON()).join('\n');
    expect(text).not.toMatch(/—|!|\bpoints?\b|\bclubs?\b/i);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('is not reachable in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await render(<GalleryScreen />);
    expect(screen.getByText('redirect to /')).toBeOnTheScreen();
    expect(screen.queryByText('Component gallery')).toBeNull();
  });
});
