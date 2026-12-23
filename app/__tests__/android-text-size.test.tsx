// Android 14 grows large text less than small text: Lora's line must still have room for g and y.
import { render } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet } from 'react-native';

import { Heading } from '../src/components/ui';
import { drawnSize, sizeFor } from '../src/lib/androidTextSize';

const before = { os: Platform.OS, version: Platform.Version };

function phone(version: number, fontScale: number) {
  Platform.OS = 'android';
  Object.defineProperty(Platform, 'Version', { configurable: true, get: () => version });
  const window = { width: 360, height: 640, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

afterEach(() => {
  Platform.OS = before.os;
  Object.defineProperty(Platform, 'Version', { configurable: true, get: () => before.version });
});

test('sizes are drawn by the tables from Android 14 on, and in proportion before', () => {
  phone(34, 2);
  expect(drawnSize(20, 2)).toBe(34);
  expect(drawnSize(16, 2)).toBe(28);
  expect(sizeFor(34, 2)).toBe(20);
  expect(drawnSize(20, 1)).toBe(20);
  phone(33, 2);
  expect(drawnSize(20, 2)).toBe(40);
  expect(sizeFor(40, 2)).toBe(20);
});

test.each([
  [33, 1],
  [33, 2],
  [34, 1],
  [34, 1.3],
  [34, 1.5],
  [34, 2],
])('on Android %i at %f a heading keeps the room below its line', async (version, scale) => {
  phone(version, scale);
  for (const level of ['headline', 'cafeName', 'section'] as const) {
    const view = await render(<Heading level={level}>Opening</Heading>);
    const style = StyleSheet.flatten(view.getByText('Opening').props.style);
    const line = drawnSize(style.lineHeight, scale) / drawnSize(style.fontSize, scale);
    expect(line).toBeGreaterThanOrEqual(1.39);
    expect(style.marginBottom).toBeLessThan(0);
  }
});
