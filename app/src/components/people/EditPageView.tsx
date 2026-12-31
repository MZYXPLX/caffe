// Edit your page (7.23): the profile picture, two piles of photos, prompts, the area kept in Settings,
// communities, and who can see the page. Each change saves by itself. With no internet it waits, and a
// line says so.
import { ChevronRight, CloudOff, Plus } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  PAGE_LIMITS,
  type MyPage,
  type PageAudience,
  type PagePhoto,
  type PagePrompt,
  type PhotoPile,
  type PhotoPiles,
} from '../../data';
import type { PageUndo, PhotoUpload } from '../../lib/pageChanges';
import { borderWidth, colors, POLAROID_TILT, radii, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Radio } from '../organiser/parts';
import { Arrive, Heading, Icon, PressableScale, Text } from '../ui';
import { PeopleScreen, PeopleTop, RowsCard, useWideText } from './parts';
import { PhotoGrid } from './PhotoGrid';
import { FramePhoto, Polaroid } from './Polaroid';

export const UNDO_MS = 5000;
export const MOVE_PHOTOS =
  'Hold a photo and drag it to change the order, or to move it to the other pile. The first is on top.';
/** The profile picture's frame here. */
export const PICTURE = 84;

const AUDIENCES: { value: PageAudience; label: string; note?: string }[] = [
  { value: 'everyone', label: 'Everyone on Commotion' },
  {
    value: 'hangouts',
    label: 'Only people in your hangouts',
    note: 'People going to the same hangout, people who ask to join yours, and the starter of one you ask to join. Your friends can open it too.',
  },
];

export function EditPageView({
  page,
  pictureWaits,
  upload,
  waiting,
  undo,
  error,
  shownArea,
  onBack,
  onPicture,
  onAddPhoto,
  onRetryPhoto,
  onRemovePhoto,
  onArrange,
  onPrompt,
  onAddPrompt,
  onArea,
  onCommunity,
  onAudience,
  onUndo,
  onUndoOver,
}: {
  page: MyPage;
  /** A new picture waits for the team. The old one stays until then. */
  pictureWaits: boolean;
  upload: PhotoUpload | null;
  /** A change waits for the internet. */
  waiting: boolean;
  undo: PageUndo | null;
  error: string | null;
  /** "Gulberg, Lahore", as others read it; null while that is not known. */
  shownArea: string | null;
  onBack: () => void;
  /** Another profile picture: it needs a new video. */
  onPicture: () => void;
  onAddPhoto: (pile: PhotoPile) => void;
  onRetryPhoto: () => void;
  onRemovePhoto: (photo: PagePhoto) => void;
  onArrange: (piles: PhotoPiles) => void;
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

      <Section title="Profile picture">
        <ProfilePicture picture={page.picture} waits={pictureWaits} onChange={onPicture} />
      </Section>

      <Section title="Photos" count={`${page.photos.length} of ${PAGE_LIMITS.photos}`}>
        <PhotoGrid
          photos={page.photos}
          upload={upload}
          onAdd={onAddPhoto}
          onRemove={onRemovePhoto}
          onArrange={onArrange}
          onRetry={onRetryPhoto}
        />
        <Text variant="label" color="textMuted">
          {MOVE_PHOTOS}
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

      <Section title="Home area">
        <RowsCard>
          <Row
            over={shownArea ? 'Shown as' : 'Your neighbourhood'}
            text={shownArea ?? page.area ?? 'Not chosen yet'}
            side="Change in Settings"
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

/** The picture the team checked against a video, small and tilted, and the way to a new one. */
function ProfilePicture({
  picture,
  waits,
  onChange,
}: {
  picture: MyPage['picture'];
  waits: boolean;
  onChange: () => void;
}) {
  const [title, note] = waits
    ? ['Waiting for our team', picture ? 'The old one stays until the new one is approved.' : null]
    : picture
      ? ['Checked by video', 'A new picture needs a new short video.']
      : ['No picture yet', 'A short video checks that it is you.'];
  return (
    <View style={styles.picture}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={
          !picture ? 'No profile picture' : `Profile picture${picture.uri ? '' : ', placeholder'}`
        }
        style={styles.tilted}
      >
        <Polaroid turned width={PICTURE} dark={!picture}>
          {picture ? <FramePhoto photo={picture} small /> : null}
        </Polaroid>
      </View>
      <View style={styles.flex}>
        <Text>{title}</Text>
        {note ? (
          <Text variant="label" color="textMuted">
            {note}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={picture ? 'Change your profile picture' : 'Add your profile picture'}
          onPress={onChange}
          style={styles.change}
          testID="edit-picture"
        >
          <Text weight="semibold" style={styles.underline}>
            {picture || waits ? 'Change' : 'Add'}
          </Text>
        </Pressable>
      </View>
    </View>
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
  const under = useWideText();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[`${over}: ${text}`, side].filter(Boolean).join('. ')}
      onPress={onPress}
      style={[styles.row, divider ? styles.divider : null]}
      testID={testID}
    >
      {/* With large text the words on the right drop under the rest. */}
      <View style={under ? styles.rowUnder : styles.rowWords}>
        <View style={under ? null : styles.flex}>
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
  picture: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  tilted: { marginLeft: 2, transform: [{ rotate: POLAROID_TILT }] },
  change: { alignSelf: 'flex-start', minHeight: tapTarget.regular, justifyContent: 'center' },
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
    alignItems: 'center',
    columnGap: space[3],
  },
  rowUnder: { flex: 1, minWidth: 0, gap: space[1] },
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
