// The locked counter phone (canvas 19a and 19c): the café's staff, owner first, and why the phone
// is back here when a shift ended or nobody used it.
import { Check, ChevronRight, CircleAlert, Users } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { counterCopy, turnOffCopy, type CounterStaffMember } from '../../lib/counter';
import type { ShiftNotice } from '../../lib/counterShift';
import { easing, timeTo } from '../../lib/motion';
import {
  borderWidth,
  colors,
  duration,
  press,
  PRESSED_SCALE,
  radii,
  space,
  tapTarget,
} from '../../theme';
import { ErrorLine } from '../ErrorLine';
import type { CafeLook } from '../../lib/cafeIcon';
import { CounterCafeOutline, StaffListOutline } from '../outlines/counter';
import { Body, Button, CafeIcon, Heading, Icon, Text, useLargeText } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { CounterPage } from './CounterPage';
import { InitialsCircle } from './InitialsCircle';

export type StaffList =
  | { status: 'loading' }
  | { status: 'ready'; staff: CounterStaffMember[]; look?: CafeLook | null }
  | { status: 'error' };

/** The café beside the title, and the initials beside each name. */
export const NAME_ICON = 72;
export const INITIALS_SIZE = 44;

/** "Shift ended." is read in a moment, and then it goes (canvas 19c, "notice fades"). */
export const ENDED_NOTICE_MS = 3000;

const NOTICE: Record<ShiftNotice, string> = {
  ended: counterCopy.shiftEnded,
  endedFirst: counterCopy.shiftEndedFirst,
  endedUnsure: counterCopy.shiftEndedUnsure,
  idle: counterCopy.idle,
  notStaff: counterCopy.notStaff,
  notOwner: turnOffCopy.notOwner,
};

export function NameList({
  cafeId,
  cafeName,
  list,
  notice,
  onActivity,
  onPick,
  onRetry,
  onTurnOff,
}: {
  /** The café, for its icon beside the headline (15.6). */
  cafeId?: string;
  cafeName: string;
  list: StaffList;
  notice: ShiftNotice | null;
  onActivity: () => void;
  onPick: (member: CounterStaffMember) => void;
  onRetry: () => void;
  onTurnOff: () => void;
}) {
  return (
    <CounterPage
      testID="counter"
      cafeName={cafeName}
      onActivity={onActivity}
      top={space[6]}
      footer={
        <>
          {notice && !isCutShort(notice) ? <Notice key={notice} notice={notice} /> : null}
          <TurnOffLink onPress={onTurnOff} />
        </>
      }
    >
      <View style={styles.head}>
        <Heading testID="counter-names" style={styles.flex}>
          Tap your name
        </Heading>
        {cafeId && list.status === 'ready' ? (
          <CafeIcon
            testID="counter-cafe-icon"
            cafe={{ id: cafeId, name: cafeName, look: list.look }}
            tone="white"
            width={NAME_ICON}
          />
        ) : cafeId && list.status === 'loading' ? (
          <CounterCafeOutline />
        ) : null}
      </View>
      {/* Over the names, where the barista looks next. */}
      {notice && isCutShort(notice) ? <CutShort notice={notice} /> : null}
      {list.status === 'loading' ? (
        <StaffListOutline />
      ) : list.status === 'error' ? (
        <StaffListFailed onRetry={onRetry} />
      ) : list.staff.length === 0 ? (
        <View style={[styles.card, styles.empty]}>
          <Icon icon={Users} color="textMuted" />
          <Body style={styles.name}>
            No staff yet. The Commotion team adds staff and sets their PINs.
          </Body>
        </View>
      ) : (
        <StaffRows staff={list.staff} onPick={onPick} />
      )}
    </CounterPage>
  );
}

export function StaffListFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.error}>
      <ErrorLine text="Could not load the staff list. Check the connection and try again." />
      <Button variant="secondary" label="Try again" onPress={onRetry} />
    </View>
  );
}

/** The names to tap: everybody here, and only the owners on "Turn off counter mode". */
export function StaffRows({
  staff,
  onPick,
}: {
  staff: CounterStaffMember[];
  onPick: (member: CounterStaffMember) => void;
}) {
  return (
    <View style={styles.card}>
      {staff.map((member, i) => (
        <NameRow
          key={member.id}
          member={member}
          last={i === staff.length - 1}
          onPress={() => onPick(member)}
        />
      ))}
    </View>
  );
}

function NameRow({
  member,
  last,
  onPress,
}: {
  member: CounterStaffMember;
  last: boolean;
  onPress: () => void;
}) {
  const { focused, focusHandlers } = useFocusRing();
  const owner = member.role === 'owner';
  // Large text: the Owner chip goes under the name, so the chevron keeps inside the row.
  const large = useLargeText();
  return (
    <Pressable
      testID={`counter-name-${member.id}`}
      accessibilityRole="button"
      accessibilityLabel={owner ? `${member.displayName}, owner` : member.displayName}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.row,
        last ? null : styles.divider,
        pressed ? styles.pressed : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      <InitialsCircle name={member.displayName} size={INITIALS_SIZE} />
      <View style={[styles.who, large ? styles.whoLarge : null]}>
        <Text weight="semibold" style={large ? null : styles.name}>
          {member.displayName}
        </Text>
        {owner ? (
          <View style={styles.chip}>
            <Text variant="label" weight="semibold" color="textMuted">
              Owner
            </Text>
          </View>
        ) : null}
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </Pressable>
  );
}

/** Something the barista had just tapped did not go through, or may not have. */
const isCutShort = (notice: ShiftNotice) => notice === 'endedFirst' || notice === 'endedUnsure';

function CutShort({ notice }: { notice: ShiftNotice }) {
  return (
    <View
      style={styles.cutShort}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={NOTICE[notice]}
      testID="counter-cut-short"
    >
      <Icon icon={CircleAlert} color="caution" />
      <Body color="caution" style={styles.flex}>
        {NOTICE[notice]}
      </Body>
    </View>
  );
}

function Notice({ notice }: { notice: ShiftNotice }) {
  const shown = useSharedValue(1);
  const fades = notice === 'ended';
  useEffect(() => {
    if (fades) shown.set(timeTo(0, duration.fast, easing.in, ENDED_NOTICE_MS));
  }, [fades, shown]);
  const look = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View style={[styles.notice, look]}>
      {fades ? <Icon icon={Check} size="detail" color="textMuted" /> : null}
      <Body
        small
        color="textMuted"
        accessibilityLiveRegion="polite"
        style={styles.noticeText}
        testID="counter-notice"
      >
        {NOTICE[notice]}
      </Body>
    </Animated.View>
  );
}

function TurnOffLink({ onPress }: { onPress: () => void }) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID="counter-turn-off"
      accessibilityRole="button"
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.link,
        pressed ? styles.pressed : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      <Text weight="semibold" style={styles.linkText}>
        Turn off counter mode
      </Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 76,
  },
  flex: {
    flex: 1,
  },
  error: {
    gap: space[4],
  },
  card: {
    paddingHorizontal: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  empty: {
    flexDirection: 'row',
    gap: space[3],
    padding: space[5],
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: space[2],
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  pressed: {
    opacity: press.opacity,
    transform: [{ scale: PRESSED_SCALE }],
  },
  name: {
    flex: 1,
  },
  who: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  whoLarge: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: space[1],
  },
  chip: {
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  cutShort: {
    flexDirection: 'row',
    gap: space[3],
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  noticeText: {
    flexShrink: 1,
    textAlign: 'center',
  },
  link: {
    minHeight: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  linkText: {
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
});
