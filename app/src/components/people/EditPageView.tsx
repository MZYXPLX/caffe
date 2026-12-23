// Edit your page (7.23): photos, prompts, the neighbourhood kept in Profile, communities, and who
// can see the page. Each change saves by itself. With no internet it waits, and a line says so.
import { ChevronRight, CloudOff, Plus } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  PAGE_LIMITS,
  type MyPage,
  type PageAudience,
  type PagePhoto,
  type PagePrompt,
} from '../../data';
import type { PageUndo, PhotoUpload } from '../../lib/pageChanges';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Radio } from '../organiser/parts';
import { Arrive, Heading, Icon, PressableScale, Text } from '../ui';
import { PeopleScreen, PeopleTop, RowsCard } from './parts';
import { PhotoGrid } from './PhotoGrid';

export const UNDO_MS = 5000;

const AUDIENCES: { value: PageAudience; label: string; note?: string }[] = [
  { value: 'everyone', label: 'Everyone on Commotion' },
  {
    value: 'hangouts',
    label: 'Only people in your hangouts',
    note: 'People going to the same hangout, people who ask to join yours, and the starter of one you ask to join.',
  },
];

export function EditPageView({
  page,
  upload,
  waiting,
  undo,
  error,
  onBack,
  onAddPhoto,
  onRetryPhoto,
  onRemovePhoto,
  onOrder,
  onPrompt,
  onAddPrompt,
  onArea,
  onCommunity,
  onAudience,
  onUndo,
  onUndoOver,
}: {
  page: MyPage;
  upload: PhotoUpload | null;
  /** A change waits for the internet. */
  waiting: boolean;
  undo: PageUndo | null;
  error: string | null;
  onBack: () => void;
  onAddPhoto: () => void;
  onRetryPhoto: () => void;
  onRemovePhoto: (photo: PagePhoto, at: number) => void;
  onOrder: (ids: string[]) => void;
  onPrompt: (prompt: PagePrompt) => void;
  onAddPrompt: () => void;
  onArea: () => void;
  onCommunity: (id: string) => void;
  onAudience: (audience: PageAudience) => void;
  onUndo: () => void;
  onUndoOver: () => void;
}) {
  const shown = page.communities.some((c) => c.shown);
  return (
    <PeopleScreen
      testID="edit-page"
      gap={space[6]}
      top={<PeopleTop title="Edit your page" onBack={onBack} />}
      bottom={undo ? <UndoBar text={undo.text} onUndo={onUndo} onOver={onUndoOver} /> : undefined}
    >
      {waiting ? (
        <View style={styles.waiting} accessible accessibilityLiveRegion="polite" testID="not-saved">
          <Icon icon={CloudOff} size="inline" />
          <Text variant="small" weight="semibold" style={styles.flex}>
            Not saved yet
          </Text>
        </View>
      ) : null}
      {error ? <ErrorLine text={error} testID="edit-error" /> : null}

      <Section title="Photos" count={`${page.photos.length} of ${PAGE_LIMITS.photos}`}>
        <PhotoGrid
          photos={page.photos}
          upload={upload}
          onAdd={onAddPhoto}
          onRemove={onRemovePhoto}
          onOrder={onOrder}
          onRetry={onRetryPhoto}
        />
        <Text variant="label" color="textMuted">
          Hold a photo and drag it to change the order. The first is your main photo.
        </Text>
      </Section>

      <Section title="Prompts" count={`${page.prompts.length} of ${PAGE_LIMITS.prompts}`}>
        <RowsCard>
          {page.prompts.map((prompt, i) => (
            <Row
              key={prompt.key}
              over={prompt.prompt}
              text={prompt.answer}
              divider={i > 0}
              onPress={() => onPrompt(prompt)}
              testID={`edit-prompt-${prompt.key}`}
            />
          ))}
          {page.prompts.length < PAGE_LIMITS.prompts ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Add a prompt"
              onPress={onAddPrompt}
              style={[styles.addRow, page.prompts.length ? styles.divider : null]}
              testID="prompt-add"
            >
              <Icon icon={Plus} size="inline" />
              <Text weight="semibold" style={styles.flex}>
                Add a prompt
              </Text>
            </PressableScale>
          ) : null}
        </RowsCard>
      </Section>

      <Section title="Home neighbourhood">
        <RowsCard>
          <Row
            over="Shown as"
            text={page.area ?? 'Not chosen yet'}
            side="Change in Profile"
            onPress={onArea}
            testID="edit-area"
          />
        </RowsCard>
      </Section>

      <Section title="Communities">
        {page.communities.length > 0 ? (
          <RowsCard>
            {page.communities.map((c, i) => (
              <Row
                key={c.id}
                over={c.name}
                text={c.shown ? 'Your name shows' : 'Your name is hidden'}
                side="Settings"
                divider={i > 0}
                onPress={() => onCommunity(c.id)}
                testID={`edit-community-${c.id}`}
              />
            ))}
          </RowsCard>
        ) : null}
        {shown ? null : (
          <Text variant="small" testID="no-community-shown">
            No community shows your name yet
          </Text>
        )}
        <Text variant="label" color="textMuted">
          A community shows on your page only while your name shows in it.
        </Text>
      </Section>

      <Section title="Who can see your page">
        <RowsCard
          accessibilityRole="radiogroup"
          accessibilityLabel="Who can see your page"
          style={styles.radios}
        >
          {AUDIENCES.map(({ value, label, note }, i) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: page.audience === value }}
              accessibilityLabel={note ? `${label}. ${note}` : label}
              onPress={() => onAudience(value)}
              style={[styles.radio, i > 0 ? styles.divider : null]}
              testID={`audience-${value}`}
            >
              <View style={styles.flex}>
                <Text>{label}</Text>
                {note ? (
                  <Text variant="label" color="textMuted">
                    {note}
                  </Text>
                ) : null}
              </View>
              <Radio on={page.audience === value} />
            </Pressable>
          ))}
        </RowsCard>
      </Section>
    </PeopleScreen>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Heading level="section" style={styles.shrink}>
          {title}
        </Heading>
        {count ? (
          <Text variant="label" color="textMuted" tabular>
            {count}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Row({
  over,
  text,
  side,
  divider = false,
  onPress,
  testID,
}: {
  over: string;
  text: string;
  side?: string;
  divider?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[`${over}: ${text}`, side].filter(Boolean).join('. ')}
      onPress={onPress}
      style={[styles.row, divider ? styles.divider : null]}
      testID={testID}
    >
      {/* With large text the words on the right drop under the rest. */}
      <View style={styles.rowWords}>
        <View style={styles.rowMain}>
          <Text variant="label" color="textMuted">
            {over}
          </Text>
          <Text>{text}</Text>
        </View>
        {side ? (
          <Text variant="label" color="textMuted">
            {side}
          </Text>
        ) : null}
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

function UndoBar({
  text,
  onUndo,
  onOver,
}: {
  text: string;
  onUndo: () => void;
  onOver: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onOver, UNDO_MS);
    return () => clearTimeout(timer);
    // Counts from when the bar comes, whatever is drawn again around it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <Arrive>
      <View style={styles.undo} accessibilityLiveRegion="polite" testID="undo-bar">
        <Text variant="small" weight="semibold" style={styles.flex}>
          {text}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Undo. ${text}`}
          onPress={onUndo}
          style={styles.undoButton}
          testID="undo"
        >
          <Text weight="semibold" style={styles.underline}>
            Undo
          </Text>
        </Pressable>
      </View>
    </Arrive>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  waiting: {
    paddingVertical: space[3],
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  section: { gap: space[3] },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space[3],
  },
  row: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[3],
  },
  rowMain: { flexGrow: 1, flexShrink: 1, flexBasis: '55%' },
  addRow: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  radios: { paddingVertical: 0 },
  radio: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  undo: {
    marginTop: space[2],
    paddingLeft: space[4],
    paddingRight: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  undoButton: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  underline: { textDecorationLine: 'underline' },
});
