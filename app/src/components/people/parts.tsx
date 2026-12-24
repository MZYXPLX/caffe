// Pieces the person page screens share (7.12 to 7.32): the frame with the streets on top, a photo
// or its marked placeholder, the two XP chips, a prompt, the facts and the grey shapes.
import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft, ImageIcon, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { OpenPage, PagePhoto, PagePrompt } from '../../data';
import { monthOf } from '../../lib/dates';
import { PHOTO_SHAPE } from '../../lib/photoCrop';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Heading, Icon, Text } from '../ui';

export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** Back or Close, a title, and one thing on the right. */
export function PeopleTop({
  onBack,
  close = false,
  title,
  right,
}: {
  onBack: () => void;
  close?: boolean;
  title?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.top}>
      <TopIcon icon={close ? X : ChevronLeft} label={close ? 'Close' : 'Back'} onPress={onBack} />
      {title ? (
        <Text weight="semibold" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      {right}
    </View>
  );
}

export function TopIcon({
  icon,
  label,
  onPress,
  testID = 'top-back',
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.topIcon}
      testID={testID}
    >
      <Icon icon={icon} />
    </Pressable>
  );
}

/** A whole screen: the streets, the top row, the content, and what stays at the bottom. */
export function PeopleScreen({
  top,
  children,
  bottom,
  gap = space[4],
  testID,
  onTouch,
}: {
  top: ReactNode;
  children: ReactNode;
  /** Stays in place while the page scrolls. */
  bottom?: ReactNode;
  gap?: number;
  testID?: string;
  /** Any touch on the screen, before what it lands on hears of it. */
  onTouch?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <AboveKeyboard
      style={styles.screen}
      testID={testID}
      onStartShouldSetResponderCapture={() => {
        onTouch?.();
        return false;
      }}
    >
      <ScreenScroll
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: bottom ? space[4] : insets.bottom + space[8] },
        ]}
      >
        <BlockTop />
        {top}
        {/* As far under the top row as its parts are apart. */}
        <View style={[styles.body, pad, { gap, paddingTop: gap }]}>{children}</View>
      </ScreenScroll>
      {bottom ? (
        <View style={[styles.foot, pad, { paddingBottom: insets.bottom + space[4] }]}>
          {bottom}
        </View>
      ) : null}
    </AboveKeyboard>
  );
}

/** A photo, or the marked place of one. Never a stock or generated picture. */
export function PhotoFill({
  photo,
  words,
  size = 'tile',
}: {
  photo: PagePhoto;
  /** "Photo 2 of 6"; left out where the tile is small. */
  words?: string;
  size?: 'tile' | 'regular';
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (photo.uri && failed !== photo.uri) {
    return (
      <Image
        source={{ uri: photo.uri }}
        onError={() => setFailed(photo.uri)}
        resizeMode="cover"
        resizeMethod="resize"
        style={StyleSheet.absoluteFill}
        testID={`photo-${photo.id}`}
      />
    );
  }
  return (
    <View style={styles.placeholder}>
      <Icon icon={ImageIcon} size={size} color="textMuted" />
      {words ? (
        <Text variant="label" color="textMuted" style={styles.centred}>
          {`${words}\n${photo.uri ? 'Did not load' : 'Placeholder'}`}
        </Text>
      ) : null}
    </View>
  );
}

/** Photos two to six, in the shape of the first. */
export function MorePhoto({ photo, words }: { photo: PagePhoto; words: string }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={photo.uri ? words : `${words}, placeholder`}
      style={[styles.photo, styles.shape]}
    >
      <PhotoFill photo={photo} words={words} />
    </View>
  );
}

export function PromptCard({ prompt }: { prompt: PagePrompt }) {
  return (
    <View
      accessible
      accessibilityLabel={`${prompt.prompt}: ${prompt.answer}`}
      style={styles.prompt}
    >
      <Text variant="small" color="textMuted">
        {prompt.prompt}
      </Text>
      <Text variant="section">{prompt.answer}</Text>
    </View>
  );
}

export function Facts({ page }: { page: OpenPage }) {
  const rows: [string, string][] = [
    ['On Commotion since', monthOf(page.since)],
    ['Café visits', String(page.cafeVisits)],
    ['Hangouts', String(page.hangouts)],
  ];
  return (
    <View style={styles.rows} testID="page-facts">
      {rows.map(([label, value], i) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${label}: ${value}`}
          style={[styles.fact, i > 0 ? styles.divider : null]}
        >
          <Text variant="small" color="textMuted">
            {label}
          </Text>
          <Text weight="semibold" tabular>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** An icon in a tile and a line or two, in the middle of the screen (7.19, 7.21). */
export function Middle({
  icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: string;
}) {
  return (
    <View style={styles.middle}>
      <View style={styles.tile}>
        <Icon icon={icon} size="tile" />
      </View>
      <Heading level="cafeName" style={styles.centred}>
        {title}
      </Heading>
      {children ? (
        <Text color="textMuted" style={styles.centred}>
          {children}
        </Text>
      ) : null}
    </View>
  );
}

/** A bar over the page, from edge to edge, in the `bottom` of a `PeopleScreen` (7.15). */
export function BottomBar({ children, testID }: { children: ReactNode; testID?: string }) {
  const insets = useSafeAreaInsets();
  const edge = screenGutter(useWindowDimensions().width);
  return (
    <View
      style={[
        styles.bottomBar,
        {
          marginTop: -space[3],
          marginHorizontal: -edge,
          marginBottom: -(insets.bottom + space[4]),
          paddingHorizontal: edge,
          paddingBottom: insets.bottom + space[6],
        },
      ]}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      {children}
    </View>
  );
}

/** What stands, and what it means under it: a page that is private (7.18), a place hidden (21.5). */
export function StandsBox({
  icon,
  title,
  text,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  testID?: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={styles.stands}
      testID={testID}
    >
      <Icon icon={icon} size="inline" />
      <View style={styles.standsWords}>
        <Text variant="small" weight="semibold">
          {title}
        </Text>
        <Text variant="small" color="textMuted">
          {text}
        </Text>
      </View>
    </View>
  );
}

/** A screen with one message (7.19, 7.21), its buttons at the bottom. */
export function MessageScreen({
  top,
  bottom,
  testID,
  children,
}: {
  top: ReactNode;
  bottom?: ReactNode;
  testID?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View style={styles.screen} testID={testID}>
      <ScreenScroll contentContainerStyle={[styles.message, { paddingTop: insets.top }]}>
        <BlockTop />
        {top}
        <View
          style={[
            styles.flexGrow,
            { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[4] },
          ]}
        >
          <View style={styles.fill}>{children}</View>
          {bottom}
        </View>
      </ScreenScroll>
    </View>
  );
}

/** A card of rows with an edge, as Edit your page and the prompt list have. */
export function RowsCard({
  children,
  style,
  ...rest
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityRole?: 'radiogroup';
  accessibilityLabel?: string;
}) {
  return (
    <View {...rest} style={[styles.rows, styles.edged, style]}>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flexGrow: { flexGrow: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1 },
  body: { flexGrow: 1 },
  foot: { paddingTop: space[3] },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
  },
  topIcon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    width: '100%',
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shape: { aspectRatio: PHOTO_SHAPE },
  placeholder: { alignItems: 'center', gap: space[2], padding: space[2] },
  centred: { textAlign: 'center' },
  prompt: {
    paddingVertical: 18,
    paddingHorizontal: space[5],
    gap: 6,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  rows: {
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  edged: { borderWidth: borderWidth.hairline, borderColor: colors.line },
  fact: {
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: 2,
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  bottomBar: {
    paddingTop: 14,
    gap: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  stands: {
    paddingVertical: space[3],
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  standsWords: { flex: 1, minWidth: 0, gap: 2 },
  message: { flexGrow: 1 },
  fill: { flexGrow: 1, justifyContent: 'center' },
  middle: { alignItems: 'center', gap: space[3], paddingVertical: space[6] },
  tile: {
    width: 72,
    height: 72,
    marginBottom: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
