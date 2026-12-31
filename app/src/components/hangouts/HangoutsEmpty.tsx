// The Hangouts tab with nothing open (21.2): an empty street with the person's own bubble on it, and what a
// hangout is. The street goes on behind the button, down to the tabs. Where the words need more room the bubble
// goes up; with the largest text the page scrolls, under a button that then stands on bg, with a line over it.
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, screenGutter, space } from '../../theme';
import { ScreenScroll } from '../ScreenScroll';
import { Heading, Text } from '../ui';
import { useTextScale } from '../ui/textScale';
import { HangoutScene } from './now/HangoutScene';

/** The board, 390 wide: the first line of the words, how far over it the bubble points, and its height. */
const BOARD = { words: 430, point: 116, bubble: 88 } as const;
/** What the parts take at normal text, until they are measured. */
const USUAL = { page: 760, head: 120, words: 126, foot: 84 };
/** A screen as tall as the board has room for it as it is drawn, so it need not wait to be measured. */
const BOARD_HEIGHT = 800;

const YOU = [{ name: null, look: 'asking' }] as const;

export function HangoutsEmpty({ head, foot }: { head: ReactNode; foot: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const gutter = { paddingHorizontal: screenGutter(width) };
  const [size, setSize] = useState(USUAL);
  const [measured, setMeasured] = useState<Partial<typeof USUAL>>({});
  const measure = (part: keyof typeof USUAL) => (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setSize((was) => (was[part] === next ? was : { ...was, [part]: next }));
    setMeasured((was) => (was[part] === next ? was : { ...was, [part]: next }));
  };
  const scale = width / 390;
  const under = Math.round(BOARD.point * scale);
  const least = size.head + space[2] + Math.round(BOARD.bubble * Math.min(1, scale)) + under;
  const from = Math.max(
    least,
    Math.min(Math.round(BOARD.words * scale), size.page - size.foot - size.words - space[4]),
  );
  const fits = from + size.words + space[4] <= size.page - size.foot;
  const roomy = useTextScale() <= 1 && height >= BOARD_HEIGHT;
  const known = measured.page && measured.head && measured.words && measured.foot;
  return (
    <View style={styles.screen}>
      <ScreenScroll
        contentContainerStyle={[styles.content, { paddingBottom: size.foot + space[4] }]}
        onLayout={measure('page')}
        testID="hangouts"
      >
        {known || roomy ? <HangoutScene cafe={null} people={YOU} ground={from - under} /> : null}
        <View style={[styles.head, { paddingTop: insets.top }]} onLayout={measure('head')}>
          {head}
        </View>
        <View
          style={[styles.words, gutter, { marginTop: from - size.head }]}
          onLayout={measure('words')}
          accessibilityLiveRegion="polite"
          testID="hangouts-none"
        >
          <Heading accessibilityRole="header" style={styles.middle}>
            {'No hangouts\nright now'}
          </Heading>
          <Text variant="small" style={styles.middle}>
            {'Plan one, like coffee on Sunday.\nPeople ask to join, and you choose who comes.'}
          </Text>
        </View>
      </ScreenScroll>
      <View
        style={[styles.foot, gutter, fits ? null : styles.solid]}
        onLayout={measure('foot')}
        testID="hangouts-foot"
      >
        {foot}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1 },
  head: { paddingBottom: space[1], backgroundColor: colors.bg },
  words: { gap: 6 },
  middle: { textAlign: 'center' },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space[2],
    paddingBottom: space[5],
    gap: space[2],
  },
  solid: {
    marginTop: -borderWidth.hairline,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
});
