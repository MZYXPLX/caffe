// What moves goes on from where it is when a finger catches it, and comes and goes as the motion board says.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { getAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TopBanner } from '../src/components/TopBanner';
import { Stepper } from '../src/components/ui';
import { dragTo, stretchFrom } from '../src/lib/map/scroll';
import { underFinger } from '../src/lib/motion';

let mockReduced = false;
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));

beforeEach(() => {
  jest.useFakeTimers();
  mockReduced = false;
});
afterEach(() => jest.useRealTimers());
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

type Look = { opacity: number; transform: { translateY: number }[] };
/** The animated style of the view round this one. */
const lookRound = (view: unknown) =>
  (getAnimatedStyle as unknown as (view: unknown) => Look)((view as { parent: unknown }).parent);

/**
 * A phone runs animations on a thread of their own, and what they call at the end has to be a worklet. The
 * tests have one thread and would let it pass: a banner that left emptied the whole app.
 */
jest.mock('../src/lib/motion', () => {
  const real = jest.requireActual('../src/lib/motion');
  const { isWorkletFunction } = jest.requireActual('react-native-worklets');
  return {
    ...real,
    timeTo: (...given: unknown[]) => {
      if (given[4] && !isWorkletFunction(given[4]))
        throw new Error('The end of this animation cannot be called on a phone: it is no worklet');
      return real.timeTo(...given);
    },
  };
});

describe('a sheet under the finger', () => {
  const ends = { low: -400, high: 0 };
  const at = (from: number, moved: number, share = 0.3) =>
    underFinger({ from, moved }, ends, share);

  it('goes one to one between its ends, and a share of the way past them', () => {
    expect(at(0, -120)).toBe(-120);
    expect(at(-400, -100)).toBe(-430);
    expect(at(0, 100)).toBe(30);
    // With less motion it stops there.
    expect(at(0, 100, 0)).toBe(0);
  });

  it('does not jump when it is caught on its way in or out', () => {
    for (const from of [310, 40, -200, -404]) expect(at(from, 0)).toBe(from);
    // Coming up, it follows the finger up at once, and only a share of the way down.
    expect(at(310, -100)).toBe(210);
    expect(at(310, 100)).toBe(340);
  });
});

it('the map stretches from where it is caught', () => {
  for (const pos of [-0.2, 0, 1.4, 6, 6.3]) {
    for (const dy of [-10, 10]) {
      expect(dragTo(stretchFrom(pos, dy, 6), dy, 6, false)).toBeCloseTo(pos);
    }
  }
});

describe('a banner', () => {
  const gone = jest.fn();
  const show = () =>
    render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 47, bottom: 34, left: 0, right: 0 },
        }}
      >
        <TopBanner
          testID="banner"
          stays={6000}
          onGone={gone}
          title="Hi"
          text="There"
          hint=""
          onPress={() => {}}
        />
      </SafeAreaProvider>,
    );
  beforeEach(() => gone.mockClear());
  const place = () => {
    const look = lookRound(screen.getByTestId('banner'));
    return { y: look.transform[0]!.translateY, opacity: look.opacity };
  };

  it('slides in from above, stays its time and leaves the way it came', async () => {
    await show();
    expect(place().y).toBeLessThan(-200);
    await pass(1000);
    expect(place()).toEqual({ y: 0, opacity: 1 });
    await pass(4860);
    expect(place().y).toBeLessThan(0);
    expect(gone).not.toHaveBeenCalled();
    await pass(300);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('goes when it is pushed up, and stays while a finger holds it', async () => {
    await show();
    await pass(1000);
    const pan = createGestureController('banner-pan');
    await act(async () => {
      pan.begin({ translationY: 0 });
      pan.activate({ translationY: 0 });
      pan.update({ translationY: -10 });
    });
    await pass(20_000);
    expect(place().y).toBeCloseTo(-10);
    expect(gone).not.toHaveBeenCalled();
    await act(async () => {
      pan.update({ translationY: -40 });
      pan.end({ translationY: -40, velocityY: -100 });
    });
    await pass(400);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('only fades with less motion', async () => {
    mockReduced = true;
    await show();
    await pass(60);
    expect(place().y).toBe(0);
    await pass(200);
    expect(place()).toEqual({ y: 0, opacity: 1 });
  });
});

describe('the number of a stepper', () => {
  // The number that leaves is hidden from a screen reader.
  const place = (words: string) =>
    lookRound(screen.getByText(words, { includeHiddenElements: true }));

  it('comes from below as it goes up, in a form', async () => {
    const view = await render(<Stepper plain value={4} onChange={() => {}} testID="n" />);
    await fireEvent.press(screen.getByTestId('n-more'));
    await view.rerender(<Stepper plain value={5} onChange={() => {}} testID="n" />);
    // Never in full before it has come: not in the frame that brings it either.
    expect(place('5').opacity).toBe(0);
    expect(place('4').opacity).toBe(1);
    expect(place('4').transform[0]!.translateY).toBeCloseTo(0);
    await pass(32);
    expect(place('5').opacity).toBeLessThan(1);
    expect(place('5').transform[0]!.translateY).toBeGreaterThan(0);
    await pass(200);
    expect(place('5')).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] });
  });

  it('is simply there when the screen puts it there itself', async () => {
    const view = await render(<Stepper plain value={4} onChange={() => {}} testID="n" />);
    await view.rerender(<Stepper plain value={7} onChange={() => {}} testID="n" />);
    expect(place('7')).toMatchObject({ opacity: 1 });
    expect(screen.queryByText('4', { includeHiddenElements: true })).toBeNull();
  });

  it('changes in place in staff mode', async () => {
    const view = await render(<Stepper value={4} onChange={() => {}} testID="n" />);
    await fireEvent.press(screen.getByTestId('n-more'));
    await view.rerender(<Stepper value={5} onChange={() => {}} testID="n" />);
    expect(place('5')).toMatchObject({ opacity: 1 });
    expect(screen.queryByText('4', { includeHiddenElements: true })).toBeNull();
  });
});
