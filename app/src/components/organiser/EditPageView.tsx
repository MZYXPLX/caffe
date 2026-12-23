// Edit the page (13.2): the mark, what the community is, About (400), the WhatsApp group link and
// up to 6 photos. The name is fixed: changing it goes through the Commotion team, as do the
// organisers. Changes show at once. Close asks first when something changed.
import { Image as ImageIcon, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { OrganiserView, PageInput } from '../../data';
import { borderWidth, circle, colors, radii, screenGutter, space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { Button, CommunityMark, Heading, Icon, Text, communityInitials } from '../ui';
import { Field, Input, LeaveSheet, OrganiserScreen } from './parts';

export const ABOUT_MAX = 400;
export const KIND_MAX = 40;
export const PHOTOS_MAX = 6;

/** A photo: one the community already has (a marked placeholder), or one picked just now. */
type Photo = { key: string; uri: string | null };

/** Four photos to a row. */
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
  uploads = true,
  aboutDraft = '',
  onClose,
  onSave,
  pickImage,
}: {
  view: OrganiserView;
  organisers: { name: string; role: 'organiser' | 'cohost' }[];
  saving: boolean;
  error: string | null;
  /** False leaves out the mark and the photos: real data has nowhere to keep them yet. */
  uploads?: boolean;
  /** What they wrote in their request (12.17), while the page has no About. */
  aboutDraft?: string;
  onClose: () => void;
  onSave: (input: PageInput) => void;
  /** Opens the phone's photo picker; the picked photo's address, or null. */
  pickImage: (square: boolean) => Promise<string | null>;
}) {
  const c = view.community;
  const { width } = useWindowDimensions();
  // Four to a row, as on the board, at any width.
  const tile = Math.floor((width - 2 * screenGutter(width) - 3 * space[2]) / 4);
  const tileSize = { width: tile, height: tile };
  const [kind, setKind] = useState(c.kind);
  const [about, setAbout] = useState(c.about || aboutDraft);
  const [whatsapp, setWhatsapp] = useState(c.whatsapp ?? '');
  const [photos, setPhotos] = useState<Photo[]>(() =>
    Array.from({ length: c.photos }, (_, i) => ({ key: `had-${i}`, uri: null })),
  );
  const [mark, setMark] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const changed =
    kind !== c.kind ||
    about !== c.about ||
    whatsapp.trim() !== (c.whatsapp ?? '') ||
    photos.length !== c.photos ||
    photos.some((p) => p.uri !== null) ||
    mark !== null;
  const close = () => (changed ? setLeaving(true) : onClose());

  const addPhoto = async () => {
    const uri = await pickImage(false);
    if (uri)
      setPhotos((now) => [...now, { key: `new-${now.length}-${uri}`, uri }].slice(0, PHOTOS_MAX));
  };
  const pickMark = async () => {
    const uri = await pickImage(true);
    if (uri) setMark(uri);
  };

  return (
    <OrganiserScreen testID="edit-page" top={{ onBack: close, close: true, title: 'Edit page' }}>
      {uploads ? (
        <>
          <View style={styles.markRow}>
            <CommunityMark name={c.name} size="page" source={mark ? { uri: mark } : undefined} />
            <View style={styles.flex}>
              <Text weight="semibold">Your mark</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={mark ? 'Choose another mark' : 'Upload a mark'}
                onPress={() => void pickMark()}
                style={styles.link}
                testID="edit-mark"
              >
                <Text variant="small" weight="semibold" style={styles.underline}>
                  {mark ? 'Choose another mark' : 'Upload a mark'}
                </Text>
              </Pressable>
            </View>
          </View>
          <Text variant="label" color="textMuted" style={styles.tight}>
            Square, at least 512 px, plain background. Until then people see your initials.
          </Text>
        </>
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

      {uploads ? (
        <Field
          label="Photos"
          right={`${photos.length} of ${PHOTOS_MAX}`}
          help="Your own photos only. Ask people before you post their picture."
        >
          <View style={styles.photos}>
            {photos.map((p, i) => (
              <Pressable
                key={p.key}
                accessibilityRole="button"
                accessibilityLabel={`Photo ${i + 1}. Remove`}
                onPress={() => setRemoving(p.key)}
                style={[styles.photo, tileSize]}
                testID={`edit-photo-${i}`}
              >
                {p.uri ? (
                  <Image
                    source={{ uri: p.uri }}
                    style={styles.photoImage}
                    accessibilityIgnoresInvertColors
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
        </Field>
      ) : null}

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
        label="Save page"
        disabled={saving || !changed}
        onPress={() =>
          onSave({
            kind: kind.trim(),
            about: about.trim(),
            whatsapp: whatsapp.trim() || null,
            ...(uploads ? { photos: photos.length, mark: mark !== null } : {}),
          })
        }
        testID="edit-save"
      />

      <AskSheet
        visible={removing !== null}
        title="Remove this photo?"
        onClose={() => setRemoving(null)}
        testID="photo-sheet"
      >
        <Text color="textMuted">It comes off your page when you save.</Text>
        <Button
          label="Remove photo"
          variant="destructive"
          onPress={() => {
            setPhotos((now) => now.filter((p) => p.key !== removing));
            setRemoving(null);
          }}
          testID="photo-remove"
        />
        <Button label="Keep it" variant="secondary" onPress={() => setRemoving(null)} />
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
