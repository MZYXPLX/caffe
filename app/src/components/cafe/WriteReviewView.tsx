// Write a review (board 8.11): overall stars, then coffee, atmosphere and service, up to 3 tags,
// up to 600 characters, and who can see it. Only overall stars are required. Writing again edits
// the review (one per person per café). Close asks first if anything was changed.
import { Check, Star, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  REVIEW_MAX_CHARS,
  REVIEW_MAX_TAGS,
  REVIEW_TAGS,
  type ReviewDraft,
  type ReviewInput,
  type ReviewParts,
} from '../../data';
import { hasCard } from '../../lib/cafe';
import { dayMonth } from '../../lib/dates';
import { haptics } from '../../lib/haptics';
import { borderWidth, colors, radii, screenGutter, space, tapTarget, typeScale } from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { cursor } from '../cursor';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Button, FilterChip, Heading, Icon, Text } from '../ui';
import { writeButton } from './ReviewsView';

/** What overall stars mean, in words, for the line under them and for screen readers. */
export const STAR_WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;

const PARTS: { key: keyof ReviewParts; label: string }[] = [
  { key: 'coffee', label: 'Coffee' },
  { key: 'atmosphere', label: 'Atmosphere' },
  { key: 'service', label: 'Service' },
];

export type WriteReviewViewProps = {
  draft: ReviewDraft;
  /** What was typed before and could not post: it starts from there. */
  kept?: ReviewInput | null;
  onClose: () => void;
  onPost: (input: ReviewInput) => void;
  posting?: boolean;
  /** Says what went wrong when posting failed. */
  error?: string | null;
};

function Stars({
  value,
  onChange,
  size,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  size: number;
  label: string;
}) {
  return (
    <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${n} of 5`}
          accessibilityState={{ selected: n <= value }}
          onPress={() => {
            haptics.light();
            onChange(n);
          }}
          style={styles.star}
          testID={`${label.toLowerCase()}-star-${n}`}
        >
          <Icon
            icon={Star}
            size={size === 32 ? 'tile' : 'regular'}
            color={n <= value ? 'text' : 'textMuted'}
            fill={n <= value ? 'text' : undefined}
          />
        </Pressable>
      ))}
    </View>
  );
}

/** Its bar: the café's name joins it once it is known. */
export function WriteTop({ title, onClose }: { title?: string; onClose: () => void }) {
  return (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={styles.topButton}
        testID="write-close"
      >
        <Icon icon={X} />
      </Pressable>
      {title ? (
        <Text
          weight="semibold"
          numberOfLines={2}
          style={styles.topTitle}
          accessibilityRole="header"
        >
          {title}
        </Text>
      ) : null}
      <View style={styles.topButton} />
    </View>
  );
}

export function WriteReviewView({
  draft,
  kept,
  onClose,
  onPost,
  posting,
  error,
}: WriteReviewViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const pad = { paddingHorizontal: gutter };
  const start = useMemo(
    () => draft.mine ?? { stars: 0, parts: {}, tags: [], text: '' },
    [draft.mine],
  );
  const [stars, setStars] = useState((kept ?? start).stars);
  const [parts, setParts] = useState<Partial<ReviewParts>>((kept ?? start).parts);
  const [tags, setTags] = useState<string[]>((kept ?? start).tags);
  const [text, setText] = useState((kept ?? start).text);
  const [asking, setAsking] = useState(false);
  const { cafe, access } = draft;

  const changed =
    stars !== start.stars ||
    text !== start.text ||
    tags.join() !== start.tags.join() ||
    JSON.stringify(parts) !== JSON.stringify(start.parts);

  const close = () => (changed && !asking ? setAsking(true) : onClose());

  const toggleTag = (tag: string) =>
    setTags((now) =>
      now.includes(tag)
        ? now.filter((t) => t !== tag)
        : now.length < REVIEW_MAX_TAGS
          ? [...now, tag]
          : now,
    );

  const header = <WriteTop title={`Review ${cafe.name}`} onClose={close} />;

  if (access.kind !== 'open') {
    const why =
      access.kind === 'staff'
        ? `Staff cannot review their own café.`
        : access.kind === 'signedOut'
          ? 'Sign in to review a café.'
          : hasCard(cafe)
            ? `Only people with a verified visit in the last 30 days can review. Get a punch at ${cafe.shortName}, then come back.`
            : `Only people who checked in at ${cafe.shortName} in the last 30 days can review it.`;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]} testID="write-review">
        <BlockTop />
        {header}
        <View style={[styles.locked, pad]}>
          <Heading level="section">
            {writeButton(access, false, hasCard(cafe))?.label ?? 'Reviews are not open here yet'}
          </Heading>
          <Text color="textMuted">{why}</Text>
        </View>
      </View>
    );
  }

  return (
    <AboveKeyboard style={styles.screen} testID="write-review">
      <ScreenScroll
        contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
        keyboardShouldPersistTaps="handled"
      >
        <BlockTop />
        {header}
        <View style={[styles.body, pad]}>
          <View style={styles.verified} accessible>
            <Icon icon={Check} size="small" />
            <Text variant="small">{`${hasCard(cafe) ? 'Verified visit' : 'Checked in'} on ${dayMonth(new Date(access.visitedAt))}`}</Text>
          </View>

          <View style={styles.group}>
            <Heading level="section">Overall</Heading>
            <Stars value={stars} onChange={setStars} size={32} label="Overall" />
            <Text variant="small" color="textMuted" tabular testID="overall-words">
              {stars
                ? `${stars} of 5 · ${STAR_WORDS[stars - 1]}`
                : 'Tap a star. Only this is needed.'}
            </Text>
          </View>

          <View style={styles.partRows}>
            {PARTS.map(({ key, label }) => (
              <View key={key} style={styles.partRow}>
                <Text style={styles.partLabel}>{label}</Text>
                <Stars
                  value={parts[key] ?? 0}
                  onChange={(n) => setParts((now) => ({ ...now, [key]: n }))}
                  size={22}
                  label={label}
                />
              </View>
            ))}
          </View>

          <View style={styles.group}>
            <Heading level="section">What stood out</Heading>
            <View style={styles.tags}>
              {REVIEW_TAGS.map((tag) => (
                <FilterChip
                  key={tag}
                  label={tag}
                  selected={tags.includes(tag)}
                  disabled={!tags.includes(tag) && tags.length >= REVIEW_MAX_TAGS}
                  onPress={() => toggleTag(tag)}
                  compact
                  outlined
                />
              ))}
            </View>
            <Text variant="label" color="textMuted">{`Up to ${REVIEW_MAX_TAGS}.`}</Text>
          </View>

          <View style={styles.group}>
            <Heading level="section">Your review</Heading>
            <TextInput
              {...cursor}
              value={text}
              onChangeText={(t) => setText(t.slice(0, REVIEW_MAX_CHARS))}
              maxLength={REVIEW_MAX_CHARS}
              multiline
              accessibilityLabel="Your review"
              placeholder={`What was it like at ${cafe.shortName}?`}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              testID="review-text"
            />
            <Text variant="label" color="textMuted" tabular style={styles.counter}>
              {`${text.length} of ${REVIEW_MAX_CHARS}`}
            </Text>
          </View>

          <Text variant="label" color="textMuted">
            {`Your name shows with your review. ${cafe.name} can reply, but cannot edit or remove it.`}
          </Text>
        </View>
      </ScreenScroll>

      <View style={[styles.action, pad]}>
        {asking ? (
          <View style={styles.ask} testID="write-discard">
            <Text weight="semibold">Leave without posting?</Text>
            <Text variant="small" color="textMuted">
              What you wrote here is not kept.
            </Text>
            <View style={styles.askButtons}>
              <Button
                variant="secondary"
                size="compact"
                label="Keep writing"
                onPress={() => setAsking(false)}
                style={styles.flex}
              />
              <Button
                variant="destructive"
                size="compact"
                icon={X}
                label="Leave"
                onPress={onClose}
                style={styles.flex}
              />
            </View>
          </View>
        ) : (
          <>
            {error ? (
              <Text variant="small" color="danger">
                {error}
              </Text>
            ) : null}
            <Button
              label={draft.mine ? 'Save review' : 'Post review'}
              disabled={stars === 0 || posting}
              onPress={() => onPost({ stars, parts, tags, text: text.trim() })}
              testID="review-post"
            />
          </>
        )}
      </View>
    </AboveKeyboard>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingBottom: space[8],
  },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  topButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
  },
  locked: {
    paddingTop: space[6],
    gap: space[2],
  },
  body: {
    paddingTop: space[4],
    gap: space[6],
  },
  verified: {
    padding: space[3],
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
  group: {
    gap: space[3],
  },
  stars: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  star: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partRows: {
    gap: space[1],
  },
  partRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  partLabel: {
    minWidth: 110,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space[2],
  },
  input: {
    minHeight: 140,
    padding: space[4],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
    color: colors.text,
    fontFamily: typeScale.body.fontFamily,
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    textAlignVertical: 'top',
    outlineWidth: 0,
  },
  counter: {
    alignSelf: 'flex-end',
  },
  action: {
    paddingVertical: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  ask: {
    gap: space[2],
  },
  askButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  flex: {
    flexGrow: 1,
  },
});
