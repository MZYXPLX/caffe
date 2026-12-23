// Pick a prompt (7.24). One that is on the page already is marked Answered and opens its answer.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { PromptsOutline } from '../../../components/outlines/people';
import { PeopleScreen, PeopleTop, RowsCard } from '../../../components/people/parts';
import { ReadFailed } from '../../../components/states';
import { Heading, Icon, PressableScale, Text } from '../../../components/ui';
import { PAGE_LIMITS, useMyPage } from '../../../data';
import { usePageChanges } from '../../../lib/pageChanges';
import { borderWidth, colors, space } from '../../../theme';

export default function PickPromptScreen() {
  const router = useRouter();
  const { from = 'edit' } = useLocalSearchParams<{ from?: 'edit' | 'page' }>();
  const loaded = useMyPage();
  const { page } = usePageChanges(loaded.status === 'ready' ? loaded.data : null);
  const full = page !== null && page.prompts.length >= PAGE_LIMITS.prompts;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile/page' as Href));
  return (
    <PeopleScreen testID="pick-prompt" top={<PeopleTop close onBack={back} />}>
      <View style={styles.head}>
        <Heading>Pick a prompt</Heading>
        <Text color="textMuted">
          Pick one and answer it in your own words. Up to three show on your page.
        </Text>
      </View>
      {page ? (
        <RowsCard>
          {page.choices.map(({ key, prompt }, i) => {
            const answered = page.prompts.some((p) => p.key === key);
            const closed = full && !answered;
            return (
              <PressableScale
                key={key}
                accessibilityRole="button"
                accessibilityLabel={answered ? `${prompt}. Answered` : prompt}
                accessibilityState={{ disabled: closed }}
                disabled={closed}
                onPress={() =>
                  router.push(`/profile/page/answer?prompt=${key}&from=${from}` as Href)
                }
                style={[styles.row, i > 0 ? styles.divider : null]}
                testID={`prompt-${key}`}
              >
                <Text color={answered || closed ? 'textMuted' : 'text'} style={styles.flex}>
                  {prompt}
                </Text>
                {answered ? (
                  <Text variant="label" color="textMuted">
                    Answered
                  </Text>
                ) : (
                  <Icon icon={ChevronRight} size="inline" color="textMuted" />
                )}
              </PressableScale>
            );
          })}
        </RowsCard>
      ) : loaded.status === 'loading' ? (
        <PromptsOutline />
      ) : (
        <ReadFailed needs="Your page needs" />
      )}
    </PeopleScreen>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: space[2] },
  row: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
