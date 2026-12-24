// Edit the page (13.2): the mark, what the community is, About (400), the WhatsApp group link and
// up to 6 photos in an order of their own. The name is fixed: changing it goes through the Commotion
// team, as do the organisers. Changes show at once. Close asks first when something changed.
import { Image as ImageIcon, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { OrganiserView, PageInput } from '../../data';
import { borderWidth, circle, colors, radii, screenGutter, space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { Button, CommunityMark, Heading, Icon, Picture, Text, communityInitials } from '../ui';
import { MARK_HELP, MARK_MIN_PX, MARK_TOO_SMALL } from './copy';
import { Field, Input, LeaveSheet, OrganiserScreen } from './parts';

export const ABOUT_MAX = 400;
export const KIND_MAX = 40;
export const PHOTOS_MAX = 6;

/** What the phone's photo picker gives. */
export type PickedPicture = { uri: string; width: number; height: number };

/** What Save hands over: the pictures as they were picked. */
export type EditedPage = Omit<PageInput, 'mark'> & { mark?: PickedPicture | null };

/** A photo: one the community already has, or, with no path, one picked just now. */
type Photo = { key: string; path: string | null; uri: string | null };

/** Four photos to a row, as on the board, at any width. */
export function useTileSize() {
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - 2 * screenGutter(width) - 3 * space[2]) / 4);
  return { width: tile, height: tile };
}

export function EditPageView({
  view,
  organisers,
  saving,
  error,
  invented = false,
  aboutDraft = '',
  onClose,
  onSave,
  pickImage,
}: {
  view: OrganiserView;
  organisers: { name: string; role: 'organiser' | 'cohost' }[];
  saving: boolean;
  error: string | null;
  /** The simulated world: a button that adds an invented photo without the phone's picker. */
  invented?: boolean;
  /** What they wrote in their request (12.17), while the page has no About. */
  aboutDraft?: string;
  onClose: () => void;
  onSave: (input: EditedPage) => void;
  /** Opens the phone's photo picker; null when it was closed. */
  pickImage: (square: boolean) => Promise<PickedPicture | null>;
}) {
  const c = view.community;
  const tileSize = useTileSize();
  const [kind, setKind] = useState(c.kind);
  /** The photos that cannot be had: their tiles stay, with an icon. */
  const [gone, setGone] = useState<string[]>([]);
  const [about, setAbout] = useState(c.about || aboutDraft);
  const [whatsapp, setWhatsapp] = useState(c.whatsapp ?? '');
  const [photos, setPhotos] = useState<Photo[]>(() => c.photos.map((p) => ({ key: p.path, ...p })));
  // The page may be read again while it is open: what is sent back is what it was opened with.
  const [had] = useState(() => c.photos.map((p) => p.path));
  /** Left as it is until one is picked, or taken off with null. */
  const [mark, setMark] = useState<PickedPicture | null | undefined>(undefined);
  const [tooSmall, setTooSmall] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const hasMark = mark === undefined ? c.mark === true : mark !== null;
  const photosChanged = photos.map((p) => p.key).join() !== had.join();
  const at = photos.findIndex((p) => p.key === open);
  const changed =
    kind !== c.kind ||
    about !== c.about ||
    whatsapp.trim() !== (c.whatsapp ?? '') ||
    photosChanged ||
    mark !== undefined;
  const close = () => (changed ? setLeaving(true) : onClose());

  const add = (uri: string | null) => {
    const key = `new-${Date.now()}`;
    setPhotos((now) => [...now, { key, path: null, uri }].slice(0, PHOTOS_MAX));
  };
  const addPhoto = async () => {
    const picked = await pickImage(false);
    if (picked) add(picked.uri);
  };
  const pickMark = async () => {
    const picked = await pickImage(true);
    if (!picked) return;
    const small = Math.min(picked.width, picked.height) < MARK_MIN_PX;
    setTooSmall(small);
    if (!small) setMark(picked);
  };
  const move = (by: number) =>
    setPhotos((now) => {
      const next = [...now];
      const [photo] = next.splice(at, 1);
      next.splice(at + by, 0, photo!);
      return next;
    });

  return (
    <OrganiserScreen testID="edit-page" top={{ onBack: close, close: true, title: 'Edit page' }}>
      <View style={styles.markRow}>
        <CommunityMark
          id={mark === undefined ? c.id : undefined}
          name={c.name}
          size="page"
          source={mark ? { uri: mark.uri } : undefined}
        />
        <View style={styles.flex}>
          <Text weight="semibold">Your mark</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void pickMark()}
            style={styles.link}
            testID="edit-mark"
          >
            <Text variant="small" weight="semibold" style={styles.underline}>
              {hasMark ? 'Choose another mark' : 'Upload a mark'}
            </Text>
          </Pressable>
          {hasMark ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setMark(c.mark ? null : undefined)}
              style={styles.link}
              testID="edit-mark-remove"
            >
              <Text variant="small" weight="semibold" style={styles.underline}>
                Use your initials
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Text variant="label" color="textMuted" style={styles.tight}>
        {MARK_HELP}
      </Text>
      {tooSmall ? (
        <Text variant="small" color="danger" accessibilityRole="alert" testID="mark-too-small">
          {MARK_TOO_SMALL}
        </Text>
      ) : null}

      <Field label="Name" help="To change the name, message the Commotion team.">
        <Input value={c.name} label="Name, fixed" editable={false} testID="edit-name" />
      </Field>
      <Field label="What you are" help="Two or three words. It shows under your name.">
        <Input
          value={kind}
          onChange={setKind}
          label="What you are"
          max={KIND_MAX}
          testID="edit-kind"
        />
      </Field>
      <Field label="About" right={`${about.length} of ${ABOUT_MAX}`}>
        <Input
          value={about}
          onChange={setAbout}
          label="About"
          max={ABOUT_MAX}
          lines={5}
          testID="edit-about"
        />
      </Field>
      <Field
        label="WhatsApp group link"
        help="Optional. Anyone who opens your page can use it."
        error={
          error === 'whatsapp'
            ? 'This is not a WhatsApp group link. It starts with https://chat.whatsapp.com/'
            : null
        }
      >
        <Input
          value={whatsapp}
          onChange={setWhatsapp}
          label="WhatsApp group link"
          placeholder="https://chat.whatsapp.com/..."
          keyboard="url"
          testID="edit-whatsapp"
        />
      </Field>

      <Field
        label="Photos"
        right={`${photos.length} of ${PHOTOS_MAX}`}
        help="Your own photos only. Ask people before you post their picture. Tap one to move or remove it."
      >
        <View style={styles.photos}>
          {photos.map((p, i) => (
            <Pressable
              key={p.key}
              accessibilityRole="button"
              accessibilityLabel={`Photo ${i + 1} of ${photos.length}. Move or remove`}
              onPress={() => setOpen(p.key)}
              style={[styles.photo, tileSize]}
              testID={`edit-photo-${i}`}
            >
              {p.uri && !gone.includes(p.uri) ? (
                <Picture
                  uri={p.uri}
                  onGone={() => setGone((before) => [...before, p.uri!])}
                  style={styles.photoImage}
                />
              ) : (
                <Icon icon={ImageIcon} size="small" color="textMuted" />
              )}
            </Pressable>
          ))}
          {photos.length < PHOTOS_MAX ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a photo"
              onPress={() => void addPhoto()}
              style={[styles.photo, tileSize, styles.add]}
              testID="edit-photo-add"
            >
              <Icon icon={Plus} />
            </Pressable>
          ) : null}
        </View>
        {invented && photos.length < PHOTOS_MAX ? (
          <Button
            variant="quiet"
            size="compact"
            label="Add an invented photo"
            onPress={() => add(null)}
            testID="edit-photo-invented"
          />
        ) : null}
      </Field>

      <View style={styles.organisers}>
        <Heading level="section">Organisers</Heading>
        {organisers.map((o) => (
          <View key={o.name} style={styles.person}>
            <View style={styles.initials} importantForAccessibility="no-hide-descendants">
              <Text variant="label" weight="semibold">
                {communityInitials(o.name)}
              </Text>
            </View>
            <Text style={styles.flex}>{o.name === view.you ? `${o.name} (you)` : o.name}</Text>
          </View>
        ))}
        <Text variant="label" color="textMuted">
          Up to three. The Commotion team adds and removes organisers.
        </Text>
      </View>

      {error && error !== 'whatsapp' ? (
        <Text variant="small" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button
        label={saving ? 'Saving' : 'Save page'}
        disabled={saving || !changed}
        onPress={() =>
          onSave({
            kind: kind.trim(),
            about: about.trim(),
            whatsapp: whatsapp.trim() || null,
            ...(photosChanged
              ? { photos: photos.map(({ path, uri }) => ({ path, uri })), had }
              : {}),
            ...(mark === undefined ? {} : { mark }),
          })
        }
        testID="edit-save"
      />

      <AskSheet
        visible={at >= 0}
        title={`Photo ${at + 1} of ${photos.length}`}
        onClose={() => setOpen(null)}
        testID="photo-sheet"
      >
        <Text color="textMuted">Your page changes when you save.</Text>
        {at > 0 ? (
          <Button
            label="Move earlier"
            variant="secondary"
            onPress={() => move(-1)}
            testID="photo-earlier"
          />
        ) : null}
        {at < photos.length - 1 ? (
          <Button
            label="Move later"
            variant="secondary"
            onPress={() => move(1)}
            testID="photo-later"
          />
        ) : null}
        <Button
          label="Remove photo"
          variant="destructive"
          onPress={() => {
            setPhotos((now) => now.filter((p) => p.key !== open));
            setOpen(null);
          }}
          testID="photo-remove"
        />
        <Button
          label="Done"
          variant="secondary"
          onPress={() => setOpen(null)}
          testID="photo-done"
        />
      </AskSheet>
      <LeaveSheet
        visible={leaving}
        onKeep={() => setLeaving(false)}
        onLeave={() => {
          setLeaving(false);
          onClose();
        }}
      />
    </OrganiserScreen>
  );
}

const INITIALS = 40;

export const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  markRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  tight: {
    marginTop: -space[3],
  },
  link: {
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  underline: {
    textDecorationLine: 'underline',
  },
  photos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  photo: {
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderStyle: 'dashed',
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  add: {
    borderStyle: 'solid',
    backgroundColor: colors.bg,
  },
  organisers: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  // Grows with large text and stays round.
  initials: {
    minWidth: INITIALS,
    minHeight: INITIALS,
    padding: space[1],
    aspectRatio: 1,
    borderRadius: circle(INITIALS * 2),
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
