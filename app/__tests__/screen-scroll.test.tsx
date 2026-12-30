// The strip of bg behind the phone's clock on every screen that scrolls (small screens sweep, PR
// 207): where it stands as the page moves, and that no screen scrolls there without it.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { createRef, type ComponentRef } from 'react';
import { Platform, StyleSheet, Text, type ScrollView } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';

import { ScreenScroll } from '../src/components/ScreenScroll';
import { colors } from '../src/theme';

// An iPhone with a Dynamic Island.
let mockTop = 59;
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: mockTop, bottom: 34, left: 0, right: 0 }),
}));

beforeEach(() => {
  mockTop = 59;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const show = (headerHeight?: number) =>
  render(
    <ScreenScroll testID="page" headerHeight={headerHeight}>
      <Text>Words</Text>
    </ScreenScroll>,
  );

async function scrollTo(y: number) {
  await fireEvent.scroll(screen.getByTestId('page'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });
  jest.advanceTimersByTime(50);
}

// Its types leave out the view it reads.
const styleNow = getAnimatedStyle as unknown as (view: unknown) => {
  transform: { translateY: number }[];
};

/** How much of the space behind the clock the strip covers, from its bottom up. */
function covered() {
  const { transform } = styleNow(screen.getByTestId('clock-strip-fill'));
  return mockTop - transform[0]!.translateY;
}

describe('a page that got shorter', () => {
  const page = createRef<ComponentRef<typeof ScrollView>>();
  const open = async (os: 'android' | 'ios') => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(
      <ScreenScroll ref={page} testID="page">
        <Text>Words</Text>
      </ScreenScroll>,
    );
    await fireEvent(screen.getByTestId('page'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 500 } },
    });
    await scrollTo(900);
    // React Native's own stand-in for it is one for all pages.
    const back = jest.mocked(page.current!.scrollTo);
    back.mockClear();
    return back;
  };
  const holds = (height: number) =>
    fireEvent(screen.getByTestId('page'), 'contentSizeChange', 360, height);
  afterEach(() => jest.restoreAllMocks());

  it('goes back to its end, and to its top when all of it fits', async () => {
    const back = await open('android');
    await holds(1200);
    expect(back).toHaveBeenLastCalledWith({ y: 700, animated: false });
    await holds(300);
    expect(back).toHaveBeenLastCalledWith({ y: 0, animated: false });
  });

  it('stays where it is while there is more under it', async () => {
    const back = await open('android');
    await holds(1500);
    expect(back).not.toHaveBeenCalled();
  });

  it('is left to the iPhone, which does it by itself', async () => {
    const back = await open('ios');
    await holds(300);
    expect(back).not.toHaveBeenCalled();
  });
});

describe('the strip behind the clock', () => {
  it('is as tall as the top inset, in bg, and lets touches through', async () => {
    await show();
    const strip = screen.getByTestId('clock-strip');
    expect(strip).toHaveStyle({ position: 'absolute', top: 0, height: 59, overflow: 'hidden' });
    expect(strip.props.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(screen.getByTestId('clock-strip-fill').props.style)).toMatchObject({
      backgroundColor: colors.bg,
    });
  });

  it('covers what has slid behind the clock, and nothing at the top of the page', async () => {
    await show();
    expect(covered()).toBe(0);
    await scrollTo(20);
    expect(covered()).toBe(20);
    await scrollTo(400);
    expect(covered()).toBe(59);
    // Pulled down past the top, as an iPhone lets it.
    await scrollTo(-80);
    expect(covered()).toBe(0);
  });

  it('leaves a picture at the top alone until the page has moved past it', async () => {
    await show(290);
    expect(covered()).toBe(0);
    await scrollTo(290 - 59);
    expect(covered()).toBe(0);
    await scrollTo(290 - 30);
    expect(covered()).toBe(29);
    await scrollTo(290);
    expect(covered()).toBe(59);
  });

  it('is not there where the "Sample data" band already stands behind the clock', async () => {
    mockTop = 0;
    await show();
    expect(screen.queryByTestId('clock-strip')).toBeNull();
  });
});

it('no screen pads a plain scroll view by the top inset', () => {
  const src = join(__dirname, '..', 'src');
  const plain = (readdirSync(src, { recursive: true }) as string[])
    .filter((file) => file.endsWith('.tsx'))
    .filter((file) =>
      readFileSync(join(src, file), 'utf8')
        .split(/<(?:Animated\.)?(?:ScrollView|FlatList|SectionList)\b/)
        .slice(1)
        // The opening tag: up to the first `>` that is not an arrow.
        .some((rest) => rest.split(/(?<!=)>/)[0]!.includes('insets.top')),
    );
  expect(plain).toEqual([]);
});
