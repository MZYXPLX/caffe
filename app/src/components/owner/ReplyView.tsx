// Reply to a review (14.5): the review, the café's reply up to 300 characters, and whose name
// shows (the café's, never the owner's). One reply per review: editing it opens here with the
// reply in place, and it can be taken down. Close asks first if something was typed.
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { REPLY_MAX_CHARS, type OwnerReview } from '../../data';
import { colors, space } from '../../theme';
import { cursor } from '../cursor';
import { Button, Card, Text } from '../ui';
import { OwnerBar, OwnerPage, ownerStyles, ReviewHead } from './parts';

export type ReplyViewProps = {
  review: OwnerReview;
  cafeName: string;
  /** What the box starts with: the reply already given, or a draft. */
  start: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onPost: (text: string) => void;
  onDelete: () => void;
};

export function ReplyView({
  review,
  cafeName,
  start,
  busy,
  error,
  onClose,
  onPost,
  onDelete,
}: ReplyViewProps) {
  const [text, setText] = useState(start);
  const [asking, setAsking] = useState(false);
  const typed = text.trim();
  const changed = typed !== (review.reply ?? '').trim();
  const close = () => (changed && typed.length > 0 ? setAsking(true) : onClose());

  const action = asking ? (
    <>
      <Text variant="small">Leave without posting? What you typed is not kept.</Text>
      <Button label="Keep writing" onPress={() => setAsking(false)} testID="reply-keep" />
      <Button label="Leave" variant="secondary" onPress={onClose} testID="reply-leave" />
    </>
  ) : (
    <>
      {error ? (
        <Text variant="small" color="danger">
          {error}
        </Text>
      ) : null}
      <Button
        label={review.reply ? 'Save reply' : 'Post reply'}
        disabled={busy || typed.length === 0 || !changed}
        onPress={() => onPost(typed)}
        testID="reply-post"
      />
      {review.reply ? (
        <Button
          label="Delete reply"
          variant="destructive"
          icon={Trash2}
          disabled={busy}
          onPress={onDelete}
          testID="reply-delete"
        />
      ) : null}
    </>
  );

  return (
    <OwnerPage
      top={<OwnerBar label={review.reply ? 'Edit reply' : 'Reply'} close onBack={close} />}
      action={action}
      testID="owner-reply"
    >
      <Card bordered style={styles.review}>
        <ReviewHead
          initials={review.initials}
          name={review.name}
          visitedAt={review.visitedAt}
          stars={review.stars}
        />
        {review.text ? <Text>{review.text}</Text> : null}
      </Card>
      <View style={styles.group}>
        <View style={styles.labelRow}>
          <Text variant="small" weight="semibold">
            Your reply
          </Text>
          <Text variant="label" color="textMuted" tabular>
            {`${text.length} of ${REPLY_MAX_CHARS}`}
          </Text>
        </View>
        <TextInput
          {...cursor}
          value={text}
          onChangeText={setText}
          maxLength={REPLY_MAX_CHARS}
          multiline
          accessibilityLabel={`Your reply to ${review.name}, up to ${REPLY_MAX_CHARS} characters`}
          placeholder="Thank them, or say what you changed"
          placeholderTextColor={colors.textMuted}
          style={[ownerStyles.input, styles.input]}
          testID="reply-text"
        />
        <Text variant="label" color="textMuted">
          {`Everyone can read this. It shows as ${cafeName}, not your name.`}
        </Text>
      </View>
    </OwnerPage>
  );
}

export const styles = StyleSheet.create({
  review: {
    marginTop: space[2],
    gap: space[4],
  },
  group: {
    gap: space[2],
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  input: {
    minHeight: 144,
  },
});
