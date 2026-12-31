// What the café owner's screens share (page 14): the top bar, the page around the content with
// its action at the bottom, the message for loading or a café that is not yours, a review's head,
// a list of reasons to pick one from, and how the numbers and dates are written.
import { Redirect, usePathname } from 'expo-router';
import { ChevronLeft, Star, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { WeekFigure } from '../../data';
import { dayMonth } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import {
  borderWidth,
  circle,
  colors,
  radii,
  screenGutter,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { useFootLine } from '../FootLine';
import { signInHref } from '../SignInGate';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { ReadFailed } from '../states';
import { Body, Icon, Text } from '../ui';

// ---------------------------------------------------------------------------------------------
// Words

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const shortDay = (date: Date) => SHORT_DAYS[lahore(date).day]!;

/** "Sat 31 Oct". */
export const dayLine = (date: Date) => `${shortDay(date)} ${dayMonth(date)}`;

/** "Fri 23 to Thu 29 Oct", or "Fri 27 Nov to Thu 3 Dec" across a month. */
export function rangeLine(from: Date, to: Date): string {
  const sameMonth = lahore(from).month === lahore(to).month;
  const start = sameMonth ? `${shortDay(from)} ${lahore(from).date}` : dayLine(from);
  return `${start} to ${dayLine(to)}`;
}

/** "14 more than the week before", "3 fewer", "Same as the week before". */
export function changeLine({ now, before }: WeekFigure, long: boolean): string {
  const diff = now - before;
  if (diff === 0) return long ? 'Same as the week before' : 'Same';
  const words = `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'}`;
  return long ? `${words} than the week before` : words;
}

/** "4.6", one decimal. */
export const ratingText = (rating: number) => (Math.round(rating * 10) / 10).toFixed(1);

/** "Verified visit · 19 Oct". */
export const visitLine = (visitedAt: string) => `Verified visit · ${dayMonth(new Date(visitedAt))}`;

/** "Usman" from "Usman Tariq". */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

// ---------------------------------------------------------------------------------------------
// The top bar

/** A back chevron (or Close) with the name of where it goes, 48 tall. */
export function OwnerBar({
  label,
  onBack,
  close = false,
}: {
  label?: string;
  onBack: () => void;
  close?: boolean;
}) {
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={close ? 'Close' : label ? `Back to ${label}` : 'Back'}
        onPress={onBack}
        hitSlop={4}
        style={({ pressed }) => [styles.barButton, pressed ? styles.pressed : null]}
        testID="owner-back"
      >
        <Icon icon={close ? X : ChevronLeft} />
        {label ? (
          <Text weight="semibold" numberOfLines={1}>
            {label}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// The page

export type OwnerPageProps = {
  /** The faded street behind the top (board 3.10). Off where the screen draws its own. */
  street?: boolean;
  top?: ReactNode;
  children: ReactNode;
  /** The action at the bottom, kept in view. */
  action?: ReactNode;
  testID?: string;
};

/** A scrolling page on bg, its content at the gutter, its action held at the bottom. */
export function OwnerPage({ street = true, top, children, action, testID }: OwnerPageProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const { measure, line } = useFootLine();
  return (
    <AboveKeyboard foot={Boolean(action)} style={styles.screen} testID={testID}>
      <ScreenScroll
        {...measure}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: action ? space[6] : insets.bottom + space[8] },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {street ? <BlockTop /> : null}
        {top}
        <View style={[styles.body, pad]}>{children}</View>
      </ScreenScroll>
      {action ? (
        <View style={[styles.action, pad, { paddingBottom: insets.bottom + space[4] }]}>
          {line}
          {action}
        </View>
      ) : null}
    </AboveKeyboard>
  );
}

/** Signed out: sign in, then back to this same owner page. */
export function OwnerSignIn() {
  const pathname = usePathname();
  return <Redirect href={signInHref(pathname, 'plain')} />;
}

/** Loading, could not load, or not yours: a way back and one line. */
export function OwnerMessage({
  status,
  missing,
  outline,
  label,
  close,
  onBack,
  testID,
}: {
  status: 'loading' | 'error' | 'ready';
  /** The page's own, from components/outlines/owner, with its own gutters. */
  outline: ReactNode;
  close?: boolean;
  missing: string;
  label?: string;
  onBack: () => void;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID={testID}>
      <OwnerBar label={label} close={close} onBack={onBack} />
      {status === 'loading' ? (
        outline
      ) : (
        <View style={styles.message}>
          {status === 'error' ? (
            <ReadFailed code={false} />
          ) : (
            <Body color="textMuted" style={styles.centre}>
              {missing}
            </Body>
          )}
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Reviews

/** Initials, name, the verified visit and the stars (14.4, 14.5). */
export function ReviewHead({
  initials,
  name,
  visitedAt,
  stars,
}: {
  initials: string;
  name: string;
  visitedAt: string;
  stars: number;
}) {
  return (
    <View style={styles.reviewHead}>
      <View style={styles.initials}>
        <Text variant="label" weight="semibold">
          {initials}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text variant="small" weight="semibold">
          {name}
        </Text>
        <Text variant="label" color="textMuted">
          {visitLine(visitedAt)}
        </Text>
      </View>
      <View
        style={styles.stars}
        accessible
        accessibilityLabel={`${stars} ${stars === 1 ? 'star' : 'stars'}`}
      >
        <Icon icon={Star} size="small" color="white" fill="white" />
        <Text variant="small" weight="semibold" color="white">
          {String(stars)}
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// One of several

export function PickOne<T extends string>({
  options,
  picked,
  onPick,
  label,
}: {
  options: readonly T[];
  picked: T;
  onPick: (value: T) => void;
  label: string;
}) {
  return (
    <View style={styles.reasons} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option, i) => {
        const on = option === picked;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={option}
            onPress={() => onPick(option)}
            style={({ pressed }) => [
              styles.reason,
              i < options.length - 1 ? styles.divider : null,
              pressed ? styles.pressed : null,
            ]}
            testID={`pick-${i}`}
          >
            <Text style={styles.flex}>{option}</Text>
            <View style={[styles.radio, on ? styles.radioOn : null]}>
              {on ? <View style={styles.radioDot} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export const ownerStyles = StyleSheet.create({
  flex: { flex: 1 },
  input: {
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
});

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
  },
  body: {
    gap: space[5],
  },
  action: {
    paddingTop: space[3],
    gap: space[3],
    backgroundColor: colors.bg,
  },
  bar: {
    minHeight: tapTarget.regular + space[2],
    paddingHorizontal: space[2],
    justifyContent: 'center',
  },
  barButton: {
    minHeight: tapTarget.regular,
    minWidth: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[3],
  },
  pressed: {
    opacity: 0.88,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[5],
  },
  centre: {
    textAlign: 'center',
  },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  initials: {
    width: 40,
    height: 40,
    borderRadius: circle(40),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  flex: {
    flex: 1,
  },
  stars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  reasons: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  reason: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: circle(22),
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: colors.text,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: circle(10),
    backgroundColor: colors.text,
  },
});
