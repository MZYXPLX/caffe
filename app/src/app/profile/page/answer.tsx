// Write or change one answer (7.25), up to 80 characters. Saved, it goes back to the page it was
// opened from.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Input } from '../../../components/organiser/parts';
import { AnswerOutline } from '../../../components/outlines/people';
import { PeopleScreen, PeopleTop } from '../../../components/people/parts';
import { ErrorLine } from '../../../components/ErrorLine';
import { ReadFailed } from '../../../components/states';
import { Button, Text } from '../../../components/ui';
import { PAGE_LIMITS, peopleData, useMyPage, type MyPage } from '../../../data';
import { changePage, offerUndo, usePageChanges } from '../../../lib/pageChanges';
import { pageRefusal } from '../../../lib/pageRefusal';
import { space } from '../../../theme';

export default function AnswerScreen() {
  const router = useRouter();
  const { prompt: key, from = 'edit' } = useLocalSearchParams<{
    prompt: string;
    from?: 'edit' | 'page';
  }>();
  const loaded = useMyPage();
  const { page } = usePageChanges(loaded.status === 'ready' ? loaded.data : null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile/page' as Href));
  if (!page) {
    return (
      <PeopleScreen testID="answer" top={<PeopleTop title="Your answer" onBack={back} />}>
        {loaded.status === 'loading' ? <AnswerOutline /> : <ReadFailed needs="Your page needs" />}
      </PeopleScreen>
    );
  }
  return (
    <Answer
      page={page}
      promptKey={key}
      onBack={back}
      onDone={() =>
        router.dismissTo((from === 'page' ? '/profile/page' : '/profile/page/edit') as Href)
      }
    />
  );
}

function Answer({
  page,
  promptKey: key,
  onBack,
  onDone,
}: {
  page: MyPage;
  promptKey: string;
  onBack: () => void;
  onDone: () => void;
}) {
  // As it was when the screen opened: saving changes the page underneath.
  const [was] = useState(() => page.prompts.find((p) => p.key === key) ?? null);
  const prompt = was?.prompt ?? page.choices.find((c) => c.key === key)?.prompt ?? '';
  const [answer, setAnswer] = useState(was?.answer ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = answer.replace(/\s+/g, ' ').trim();

  const putAt = (now: MyPage, text: string, at: number): MyPage => ({
    ...now,
    prompts: now.prompts.some((p) => p.key === key)
      ? now.prompts.map((p) => (p.key === key ? { ...p, answer: text } : p))
      : [...now.prompts.slice(0, at), { key, prompt, answer: text }, ...now.prompts.slice(at)],
  });
  const save = async () => {
    setSaving(true);
    setError(null);
    const done = await changePage({
      apply: (now) => putAt(now, clean, now.prompts.length),
      write: () => peopleData().setPrompt(key, clean),
    });
    setSaving(false);
    if (done === 'waiting' || done.ok) onDone();
    else setError(pageRefusal(done.reason));
  };
  const remove = async () => {
    if (!was) return;
    setSaving(true);
    setError(null);
    const at = page.prompts.findIndex((p) => p.key === key);
    const done = await changePage({
      apply: (now) => ({ ...now, prompts: now.prompts.filter((p) => p.key !== key) }),
      write: () => peopleData().removePrompt(key),
    });
    setSaving(false);
    if (done !== 'waiting' && !done.ok) return setError(pageRefusal(done.reason));
    offerUndo({
      text: 'Prompt removed',
      change: {
        apply: (now) => putAt(now, was.answer, at),
        write: () => peopleData().setPrompt(key, was.answer),
      },
    });
    onDone();
  };

  return (
    <PeopleScreen
      testID="answer"
      top={<PeopleTop title="Your answer" onBack={onBack} />}
      bottom={
        <View style={styles.bottom}>
          <Button
            label={saving ? 'Saving' : 'Save'}
            disabled={saving || clean.length === 0}
            onPress={() => void save()}
            testID="answer-save"
          />
          {was ? (
            <Button
              variant="destructive"
              size="compact"
              label="Remove this prompt"
              disabled={saving}
              onPress={() => void remove()}
              testID="answer-remove"
            />
          ) : null}
        </View>
      }
    >
      <View style={styles.field}>
        <Text weight="semibold">{prompt}</Text>
        <Input
          value={answer}
          onChange={(text) => {
            setAnswer(text);
            setError(null);
          }}
          label={prompt}
          max={PAGE_LIMITS.answer}
          lines={2}
          invalid={error !== null}
          testID="answer-text"
        />
        <View style={styles.under}>
          <View style={styles.flex}>
            {error ? (
              <ErrorLine text={error} testID="answer-error" />
            ) : (
              <Text variant="label" color="textMuted">
                One line in your own words. No phone numbers or links.
              </Text>
            )}
          </View>
          <Text
            variant="label"
            color={answer.length >= PAGE_LIMITS.answer ? 'caution' : 'textMuted'}
            tabular
            accessibilityLabel={`${answer.length} of ${PAGE_LIMITS.answer} characters`}
            testID="answer-count"
          >
            {`${answer.length} of ${PAGE_LIMITS.answer}`}
          </Text>
        </View>
      </View>
    </PeopleScreen>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  field: { gap: space[2] },
  under: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  bottom: { gap: 10 },
});
