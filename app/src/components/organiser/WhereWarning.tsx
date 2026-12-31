// Before an organiser's words go out: do they say where the event is? A warning and never a refusal:
// "Send anyway" is always there. It says what people who are not verified would see of it.
import { useState, type ReactNode } from 'react';

import { communitiesData } from '../../data';
import { AskSheet } from '../communities/parts';
import { Button, Text } from '../ui';

type Where = { cafeId?: string; eventId?: string };
export type Words = { title?: string; description?: string; message?: string };

/** What the sheet says, by which of the words name the café. */
export function whereText(named: (keyof Words)[], community: string): string[] {
  const lines: string[] = [];
  if (named.includes('title')) {
    lines.push(
      `Your title says where the event is. People our team has not checked do not see that, so they read "An event by ${community}" in its place.`,
    );
  }
  if (named.includes('description')) {
    lines.push(
      'Your description says where the event is. People our team has not checked cannot read it. Anyone you send the same words to can.',
    );
  }
  if (named.includes('message')) {
    lines.push(
      'Your announcement says where an event is. People our team has not checked cannot read it: they see that there is one, and that they have to verify.',
    );
  }
  return lines;
}

/**
 * `check(words, where, send)` sends at once when nothing names the café, or when that cannot be asked;
 * else it opens `sheet` and sends on "Send anyway".
 */
export function useWhereWarning(
  communityId: string,
  community: string,
): { check: (words: Words, where: Where, send: () => void) => Promise<void>; sheet: ReactNode } {
  const [asked, setAsked] = useState<{ named: (keyof Words)[]; send: () => void } | null>(null);

  async function check(words: Words, where: Where, send: () => void) {
    const parts = (Object.keys(words) as (keyof Words)[]).filter((part) => words[part]?.trim());
    const found = await Promise.all(
      parts.map((part) =>
        communitiesData()
          .textWarnings(communityId, words[part]!, where)
          .catch(() => []),
      ),
    );
    const named = parts.filter((_, i) => found[i]!.length > 0);
    if (named.length === 0) return send();
    setAsked({ named, send });
  }

  const close = () => setAsked(null);
  return {
    check,
    sheet: (
      <AskSheet
        visible={asked !== null}
        title="This says where it is"
        onClose={close}
        testID="where-warning"
      >
        {whereText(asked?.named ?? [], community).map((line) => (
          <Text key={line}>{line}</Text>
        ))}
        <Button label="Change it" onPress={close} testID="where-change" />
        <Button
          variant="secondary"
          label="Send anyway"
          onPress={() => {
            close();
            asked?.send();
          }}
          testID="where-send"
        />
      </AskSheet>
    ),
  };
}
