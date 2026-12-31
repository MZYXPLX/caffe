// The line under a button that is the consent itself: signing in confirms 18 or over and the terms.
// Both links open the pages on Commotion's own site. The review terms step says "By posting"
// instead (D110).
import * as WebBrowser from 'expo-web-browser';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { COMING_MS, openedOnce } from '../lib/overTheApp';
import { space, tapTarget, typeScale } from '../theme';
import { Text } from './ui';
import { useLargeText, useTextScale } from './ui/textScale';

const PAGES = {
  terms: {
    link: 'Terms',
    url: 'https://thecommotion.app/terms',
  },
  privacy: {
    link: 'Privacy policy',
    url: 'https://thecommotion.app/privacy',
  },
} as const;

type Page = keyof typeof PAGES;

const WORDS = {
  continuing: 'By continuing you confirm that you are 18 or over and agree to the',
  accepting: 'By accepting you confirm that you are 18 or over and agree to the',
  posting: 'By posting you agree to the',
} as const;
/** On its own, so the links follow it on one line as on 6.9. */
const LEAD = 'agree to the';

/** Over the app, so the person comes straight back; else in the phone's browser. */
export const openLegal = openedOnce(
  async (page: Page) => {
    await WebBrowser.openBrowserAsync(PAGES[page].url)
      .catch(() => Linking.openURL(PAGES[page].url))
      .catch(() => {});
  },
  undefined,
  COMING_MS,
);

export function LegalLine({ doing = 'continuing' }: { doing?: keyof typeof WORDS }) {
  // Under the sign-in buttons it is small text set as one paragraph (6.9): the links keep their
  // height to tap, over the lines around them.
  const signingIn = doing === 'continuing';
  const variant = signingIn ? 'small' : 'label';
  // Large words need every line whole.
  const large = useLargeText();
  const split = signingIn && !large;
  const line = typeScale.small.lineHeight * useTextScale();
  const over = signingIn ? Math.max(0, (tapTarget.regular - line) / 2) : 0;
  const link = (page: Page, tail?: string) => (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={PAGES[page].link}
      onPress={() => void openLegal(page)}
      hitSlop={{ left: 6, right: 6 }}
      style={[styles.link, { marginVertical: -over }]}
      testID={`legal-${page}`}
    >
      <Text variant={variant} style={styles.underline}>
        {PAGES[page].link}
      </Text>
      {tail ? (
        <Text variant={variant} color="textMuted">
          {tail}
        </Text>
      ) : null}
    </Pressable>
  );

  return (
    <View>
      <View style={styles.row}>
        <Text
          variant={variant}
          color="textMuted"
          accessibilityLabel={WORDS[doing]}
          style={styles.words}
        >
          {split ? WORDS[doing].slice(0, -LEAD.length).trim() : WORDS[doing]}
        </Text>
        {split ? (
          <Text variant={variant} color="textMuted" aria-hidden>
            {LEAD}
          </Text>
        ) : null}
        {link('terms')}
        <Text variant={variant} color="textMuted">
          and
        </Text>
        {link('privacy', '.')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: space[1],
  },
  words: {
    flexShrink: 1,
    textAlign: 'center',
  },
  link: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
  },
  underline: {
    textDecorationLine: 'underline',
  },
});
