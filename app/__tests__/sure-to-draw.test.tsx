// A canvas is asked to draw once more after its first time, and again for a new drawing: Skia can lose the first
// request, and the streets were then missing for good (components/map/useSureToDraw.ts).
import type { CanvasRef } from '@shopify/react-native-skia';
import { act, render, waitFor } from '@testing-library/react-native';
import { useImperativeHandle } from 'react';

import { useSureToDraw } from '../src/components/map/useSureToDraw';

const redraw = jest.fn();

function Drawing({ shows }: { shows: object }) {
  const canvas = useSureToDraw(shows);
  useImperativeHandle(canvas, () => ({ redraw }) as unknown as CanvasRef);
  return null;
}

it('draws once more for each new drawing, and never for the same one', async () => {
  const [one, other] = [{}, {}];
  const { rerender } = await render(<Drawing shows={one} />);
  await waitFor(() => expect(redraw).toHaveBeenCalledTimes(1));
  await rerender(<Drawing shows={one} />);
  await rerender(<Drawing shows={other} />);
  await waitFor(() => expect(redraw).toHaveBeenCalledTimes(2));
  await act(() => new Promise((done) => setTimeout(done, 100)));
  expect(redraw).toHaveBeenCalledTimes(2);
});
