// Pieces the community and event screens share (page 12): the top row, section titles, the
// photo placeholders, the Report link and the sheet that asks one thing (12.10, 12.14).
import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft, Flag, Image as ImageIcon, Share as ShareIcon, X } from 'lucide-react-native';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CommunityPhoto } from '../../data';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { useFieldInView, useKeyboardOnShow } from '../fieldInView';
import { PageModal } from '../PageModal';
import { SampleDataBandInModal, useSpaceAbove } from '../SampleDataFrame';
import { ReadFailed } from '../states';
import { Body, Button, Heading, Icon, PartsText, Picture, PressableScale, Text } from '../ui';

/** Back or Close on the left, a title, and Share on the right. */
export function ScreenTop({
  onBack,
  close = false,
  backLabel,
  title,
  onShare,
}: {
  onBack: () => void;
  close?: boolean;
  /** Words beside the arrow, where Back always leads to one place (13.1). */
  backLabel?: string;
  title?: string;
  onShare?: () => void;
}) {
  return (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel ?? (close ? 'Close' : 'Back')}
        onPress={onBack}
        style={backLabel ? styles.topWords : styles.topButton}
        testID="top-back"
      >
        <Icon icon={close ? X : ChevronLeft} />
        {backLabel ? (
          <Text variant="small" weight="semibold" style={styles.shrink}>
            {backLabel}
          </Text>
        ) : null}
      </Pressable>
      {title ? (
        <Text weight="semibold" accessibilityRole="header" style={styles.flex} numberOfLines={2}>
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      {onShare ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          onPress={onShare}
          style={styles.topButton}
          testID="top-share"
        >
          <Icon icon={ShareIcon} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <Heading level="section" style={styles.section}>
      {children}
    </Heading>
  );
}

/** A plain line with an icon that does something: Report this community. */
export function LinkLine({
  icon = Flag,
  label,
  onPress,
  centred = false,
  testID,
}: {
  icon?: LucideIcon;
  label: string;
  onPress: () => void;
  centred?: boolean;
  testID?: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.link, centred ? styles.centred : null]}
      testID={testID}
    >
      <Icon icon={icon} size="small" color="textMuted" />
      <Text variant="small" color="textMuted">
        {label}
      </Text>
    </PressableScale>
  );
}

/** An icon and a line of an event's card: when, where, how many. */
export function InfoRow({
  icon,
  text,
  divider = false,
}: {
  icon: LucideIcon;
  text: string;
  divider?: boolean;
}) {
  return (
    <View style={[styles.infoRow, divider ? styles.divider : null]}>
      <Icon icon={icon} size="small" />
      <PartsText beside={70} tabular style={styles.flex}>
        {text}
      </PartsText>
    </View>
  );
}

/** Loading, could not load, or not there: Back and one line. */
export function PageMessage({
  status,
  outline,
  missing,
  title,
  close,
  onBack,
  onSignIn,
  signInText = 'Sign in to see this page.',
  testID,
}: {
  status: 'loading' | 'error' | 'ready';
  /** The page's own, from components/outlines, with its own gutters. */
  outline: ReactNode;
  missing: string;
  /** What the page's bar says and how it closes, so the bar stays as it is when the page comes. */
  title?: string;
  close?: boolean;
  onBack: () => void;
  onSignIn?: () => void;
  signInText?: string;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={[styles.page, { paddingTop: insets.top }]}>
      <ScreenTop onBack={onBack} close={close} title={title} />
      {status === 'loading' ? (
        outline
      ) : (
        <View style={styles.message}>
          {status === 'error' ? (
            <ReadFailed />
          ) : onSignIn ? (
            <View style={styles.signIn}>
              <Body color="textMuted">{signInText}</Body>
              <Button label="Sign in" onPress={onSignIn} />
            </View>
          ) : (
            <Body color="textMuted">{missing}</Body>
          )}
        </View>
      )}
    </View>
  );
}

/** The community's own photos, in its order. Never stock photos. */
export function PhotoStrip({ photos }: { photos: CommunityPhoto[] }) {
  const count = photos.length;
  if (count === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.photos}
      accessibilityLabel={`${count} ${count === 1 ? 'photo' : 'photos'} supplied by the community`}
    >
      {photos.map((photo, i) => (
        <StripPhoto key={photo.path} photo={photo} of={`Photo ${i + 1} of ${count}`} />
      ))}
    </ScrollView>
  );
}

/** A marked place while there is no link to it, and where it does not load. */
function StripPhoto({ photo, of }: { photo: CommunityPhoto; of: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shows = photo.uri !== null && failed !== photo.uri;
  return (
    <View
      style={[styles.photo, shows ? styles.photoShown : null]}
      accessible={shows}
      accessibilityRole={shows ? 'image' : undefined}
      accessibilityLabel={shows ? of : undefined}
      testID="community-photo"
    >
      {shows ? (
        <Picture uri={photo.uri!} onGone={() => setFailed(photo.uri)} />
      ) : (
        <>
          <Icon icon={ImageIcon} size="small" color="textMuted" />
          <Text variant="label" color="textMuted" style={styles.centredText}>
            Photo supplied by the community
          </Text>
        </>
      )}
    </View>
  );
}

/**
 * A sheet from the bottom that asks one thing, over the dimmed screen (12.10, 12.14). Closing it
 * (the back button or a tap outside) is `onClose`.
 */
export function AskSheet({
  visible,
  title,
  untitled = false,
  picks = false,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  /** A few rows and nothing over them (21.43): the title is spoken and not drawn. */
  untitled?: boolean;
  /** One choice of a form (13.15): its title is smaller than that of a question. */
  picks?: boolean;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const spaceAbove = useSpaceAbove();
  const { height } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const inView = useFieldInView(scroll);
  const onShow = useKeyboardOnShow(scroll);
  return (
    <PageModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={onShow}
    >
      {/* Clear of the island above a keyboard too. */}
      <AboveKeyboard
        inModal
        foot
        style={[styles.dim, { paddingTop: spaceAbove + insets.top + space[4] }]}
      >
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
          testID={testID ? `${testID}-outside` : undefined}
        />
        <View
          style={[
            styles.sheet,
            {
              marginBottom: insets.bottom + space[4],
              // Clear of the island and of the home bar, with 16 at each end.
              maxHeight: height - spaceAbove - insets.top - insets.bottom - space[8],
            },
          ]}
          accessibilityViewIsModal
          testID={testID}
        >
          {/* Scrolls when large text makes it taller than the screen. */}
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            onLayout={inView}
            bounces={false}
          >
            <View style={styles.handle} />
            {untitled ? null : picks ? (
              <Text variant="code" accessibilityRole="header">
                {title}
              </Text>
            ) : (
              <Heading level="cafeName" accessibilityRole="header">
                {title}
              </Heading>
            )}
            {children}
          </ScrollView>
        </View>
        <SampleDataBandInModal />
      </AboveKeyboard>
    </PageModal>
  );
}

const PHOTO = 150;

export const styles = StyleSheet.create({
  signIn: {
    gap: space[4],
  },
  infoRow: {
    minHeight: tapTarget.regular + 2,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  topWords: {
    minHeight: tapTarget.regular,
    maxWidth: '75%',
    paddingLeft: space[3],
    paddingRight: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shrink: {
    flexShrink: 1,
  },
  topButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  message: {
    padding: space[5],
  },
  section: {
    marginBottom: space[3],
  },
  link: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  centred: {
    justifyContent: 'center',
  },
  centredText: {
    textAlign: 'center',
  },
  photos: {
    gap: space[3],
  },
  photo: {
    width: PHOTO,
    // Grows with large text so the placeholder words are never cut.
    minHeight: 110,
    padding: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderStyle: 'dashed',
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  photoShown: {
    overflow: 'hidden',
    borderWidth: 0,
  },
  dim: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  sheet: {
    // With a keyboard open there may be less room than the sheet is tall.
    flexShrink: 1,
    marginHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  sheetContent: {
    padding: space[5],
    paddingTop: space[3],
    gap: space[4],
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
});
