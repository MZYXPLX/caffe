// A print that lies at an angle is drawn into a bitmap as a whole and only then turned: without that its
// edges run in steps on both phones, which no test can see.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { Print } from '../src/components/friends/Print';
import { Polaroid } from '../src/components/people/Polaroid';

type Seen = { props: Record<string, unknown>; parent: Seen | null };
/** The nearest view round it that is drawn as one bitmap, and what its style says. */
function bitmapRound(words: string) {
  let view: Seen | null = screen.getByText(words) as unknown as Seen;
  while (view && !(view.props.shouldRasterizeIOS && view.props.renderToHardwareTextureAndroid)) {
    view = view.parent;
  }
  return view && (StyleSheet.flatten(view.props.style as object) as Record<string, unknown>);
}

it.each([
  [
    'a print in a pile',
    <Polaroid key="a" turned width={200}>
      <Text>photo</Text>
    </Polaroid>,
  ],
  [
    'a friend’s print',
    <Print key="b" turn="-2deg">
      <Text>photo</Text>
    </Print>,
  ],
])('%s is one bitmap with a clear rim', async (_, print) => {
  await render(print);
  const style = bitmapRound('photo');
  // The rim is as wide as it is taken back, so the print keeps its size. Nothing of it turns inside.
  expect(style).toMatchObject({ padding: 2, margin: -2 });
  expect(style).not.toHaveProperty('transform');
  expect(style).not.toHaveProperty('backgroundColor');
});

it('a straight print needs none', async () => {
  await render(
    <Polaroid width={200}>
      <Text>photo</Text>
    </Polaroid>,
  );
  expect(bitmapRound('photo')).toBeNull();
});
