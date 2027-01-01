import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { EventStreet, eventScene, eventStreetAt } from '../src/components/communities/EventStreet';
import { SceneFrame } from '../src/components/hangouts/SceneFrame';
import { Text } from '../src/components/ui';

const cafe = { id: 'c1', name: 'Fernhouse' };
const community = { id: 'm1', name: 'Margin Notes' };
const drawn = { includeHiddenElements: true } as const;

describe('an event on the street', () => {
  it('is drawn again a moment later: the first time may have been lost', async () => {
    jest.useFakeTimers();
    const skia = jest.requireMock('@shopify/react-native-skia');
    const { Canvas } = skia;
    const redraw = jest.fn();
    skia.Canvas = function Canvas({ ref }: { ref?: { current: unknown } }) {
      if (ref) ref.current = { redraw };
      return null;
    };
    await render(<EventStreet cafe={cafe} community={community} />);
    redraw.mockClear();
    await act(async () => jest.advanceTimersByTimeAsync(2000));
    expect(redraw).toHaveBeenCalled();
    skia.Canvas = Canvas;
    jest.useRealTimers();
  });

  it('has the café in its light with the mark over it, and is not read out', async () => {
    await render(<EventStreet cafe={cafe} community={community} />);
    expect(screen.getByTestId('ground-light', drawn)).toBeTruthy();
    expect(screen.getByLabelText('Margin Notes', drawn)).toBeTruthy();
    expect(screen.queryByLabelText('Margin Notes')).toBeNull();
    expect(screen.queryByLabelText(/Fernhouse/)).toBeNull();
  });

  it('is the same street for every café where the person may not know which it is', async () => {
    const trees: string[] = [];
    // What the caller has at hand changes nothing once the café is left out.
    for (const at of [
      { tone: 'white', closed: false },
      { tone: 'pink', closed: true },
    ] as const) {
      const view = await render(<EventStreet cafe={null} community={community} {...at} />);
      expect(screen.queryByTestId('ground-light', drawn)).toBeNull();
      expect(screen.getByLabelText('Margin Notes', drawn)).toBeTruthy();
      // How far it has faded in depends on how fast this machine is.
      trees.push(
        JSON.stringify(view.toJSON(), (key, value) =>
          key === 'jestAnimatedStyle' ? undefined : value,
        ),
      );
      await view.unmount();
    }
    expect(trees[0]).toBe(trees[1]);
  });

  it('has a faint mark until the café answers', async () => {
    const opacity = () =>
      StyleSheet.flatten(screen.getByTestId('event-street-mark', drawn).props.style).opacity;
    const view = await render(<EventStreet cafe={cafe} community={community} size="screen" dim />);
    expect(opacity()).toBe(0.5);
    await view.rerender(<EventStreet cafe={cafe} community={community} size="screen" />);
    expect(opacity()).toBeUndefined();
  });

  it('is as tall as the board on a screen as wide, and smaller on a narrow one', () => {
    expect(eventStreetAt(390, 'tab', true)).toEqual({ height: 392, words: 264 });
    expect(eventStreetAt(390, 'tab', false)).toEqual({ height: 424, words: 236 });
    expect(eventStreetAt(360, 'tab', true)).toEqual({ height: 362, words: 244 });
  });

  it('stands behind a whole screen, with its words under it', async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 44, right: 0, bottom: 20, left: 0 },
        }}
      >
        <SceneFrame
          scene={eventScene({ cafe, community, dim: true })}
          top={<View />}
          foot={<View />}
          testID="sent"
        >
          <Text>Sent to Fernhouse</Text>
        </SceneFrame>
      </SafeAreaProvider>,
    );
    expect(screen.getByText('Sent to Fernhouse')).toBeTruthy();
    expect(screen.getByTestId('sent-words')).toBeTruthy();
  });
});
