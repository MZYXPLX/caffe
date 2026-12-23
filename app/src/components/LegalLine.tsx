// The line under a button that is the consent itself: signing in confirms 18 or over and the terms.
// Both links open the pages on Commotion's own site. The review terms step says "By posting"
// instead (D110).
import * as WebBrowser from 'expo-web-browser';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { space, tapTarget } from '../theme';
import { Text } from './ui';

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

/** Over the app, so the person comes straight back; else in the phone's browser. */
export const openLegal = (page: Page) =>
  WebBrowser.openBrowserAsync(PAGES[page].url)
    .catch(() => Linking.openURL(PAGES[page].url))
    .catch(() => {});

export function LegalLine({ doing = 'continuing' }: { doing?: keyof typeof WORDS }) {
  const link = (page: Page, tail?: string) => (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={PAGES[page].link}
      onPress={() => void openLegal(page)}
      hitSlop={{ left: 6, right: 6 }}
      style={styles.link}
      testID={`legal-${page}`}
    >
      <Text variant="label" style={styles.underline}>
        {PAGES[page].link}
      </Text>
      {tail ? (
        <Text variant="label" color="textMuted">
          {tail}
        </Text>
      ) : null}
    </Pressable>
  );

  return (
    <View>
      <View style={styles.row}>
        <Text variant="label" color="textMuted" style={styles.words}>
          {WORDS[doing]}
        </Text>
        {link('terms')}
        <Text variant="label" color="textMuted">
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
