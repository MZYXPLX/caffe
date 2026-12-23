// "By continuing you agree to the Terms and Privacy policy." (canvas 1a). The pages are not
// written yet, so both links are marked placeholders that say so. Before launch they open the
// real pages (MILESTONES "Before launch"). The review terms step says "By posting" instead (D110).
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { space, tapTarget } from '../theme';
import { Text } from './ui';

const PAGES = {
  terms: {
    link: 'Terms',
    note: 'Placeholder: the Terms are not written yet.',
  },
  privacy: {
    link: 'Privacy policy',
    note: 'Placeholder: the Privacy policy is not written yet.',
  },
} as const;

type Page = keyof typeof PAGES;

export function LegalLine({
  doing = 'continuing',
}: {
  doing?: 'continuing' | 'posting' | 'accepting';
}) {
  const [open, setOpen] = useState<Page | null>(null);

  const link = (page: Page, tail?: string) => (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={PAGES[page].link}
      onPress={() => setOpen(page)}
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
          {`By ${doing} you agree to the`}
        </Text>
        {link('terms')}
        <Text variant="label" color="textMuted">
          and
        </Text>
        {link('privacy', '.')}
      </View>
      {open ? (
        <Text
          variant="label"
          color="textMuted"
          accessibilityLiveRegion="polite"
          style={styles.note}
          testID="legal-note"
        >
          {PAGES[open].note}
        </Text>
      ) : null}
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
  },
  link: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
  },
  underline: {
    textDecorationLine: 'underline',
  },
  note: {
    textAlign: 'center',
  },
});
