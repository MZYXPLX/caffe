// A canvas is asked to draw again a moment after it was given a drawing: Skia can lose what it is given first, and the streets were then missing for good (components/map/useSureToDraw.ts).
import type { CanvasRef } from '@shopify/react-native-skia';
import { act, render } from '@testing-library/react-native';
import { useImperativeHandle } from 'react';

import { useSureToDraw } from '../src/components/map/useSureToDraw';

const redraw = jest.fn();

function Drawing({ shows }: { shows: object }) {
  const canvas = useSureToDraw(shows);
  useImperativeHandle(canvas, () => ({ redraw }) as unknown as CanvasRef);
  return null;
}

it('asks again twice for each new drawing, and never for the same one', async () => {
  jest.useFakeTimers();
  const later = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
  const [one, other] = [{}, {}];
  const { rerender, unmount } = await render(<Drawing shows={one} />);
  // Not straight away: the phone may not have given the view its surface yet.
  await later(300);
  expect(redraw).not.toHaveBeenCalled();
  await later(1700);
  expect(redraw).toHaveBeenCalledTimes(2);
  await rerender(<Drawing shows={one} />);
  await later(2000);
  expect(redraw).toHaveBeenCalledTimes(2);
  await rerender(<Drawing shows={other} />);
  await later(2000);
  expect(redraw).toHaveBeenCalledTimes(4);
  // A canvas that has gone is not asked any more.
  await rerender(<Drawing shows={{}} />);
  await unmount();
  await later(2000);
  expect(redraw).toHaveBeenCalledTimes(4);
  jest.useRealTimers();
});
