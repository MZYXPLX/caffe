// How the person's check stands, as a row on Profile, and the way to it.
import { useRouter } from 'expo-router';
import { BadgeCheck, ChevronRight, CircleAlert, Hourglass, ScanFace } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Loaded, MyVerification } from '../../data';
import { VERIFY } from '../../lib/verify/gate';
import { hoursWords } from '../../lib/verify/words';
import { borderWidth, colors, radii, space } from '../../theme';
import { Icon, Label, PressableScale, Text } from '../ui';

function rowOf(mine: MyVerification | null, failed: boolean) {
  if (!mine) {
    return {
      icon: ScanFace,
      title: "Verify it's you",
      note: failed ? 'Could not load. Open it to try again' : 'Loading',
    };
  }
  if (mine.state === 'waiting') {
    return {
      icon: Hourglass,
      title: mine.verified ? 'Verified, new picture waiting' : 'Waiting for our team',
      note: `We check every day from ${hoursWords(mine.hours)}`,
    };
  }
  if (mine.state === 'declined') {
    return {
      icon: CircleAlert,
      title: mine.verified ? 'Verified, new picture not approved' : 'Not verified yet',
      note: 'See why, and try again',
    };
  }
  return mine.verified
    ? { icon: BadgeCheck, title: 'Verified', note: 'You can join events and hangouts' }
    : {
        icon: ScanFace,
        title: "Verify it's you",
        note: 'Needed once, before your first event or hangout',
      };
}

export function VerifyRow({ loaded }: { loaded: Loaded<MyVerification | null> }) {
  const router = useRouter();
  // Never from an old copy: with no fresh answer, it says so.
  const fresh = loaded.status === 'ready' && loaded.asOf === undefined;
  const { icon, title, note } = rowOf(fresh ? loaded.data : null, loaded.status !== 'loading');
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${note}`}
      onPress={() => router.push(VERIFY)}
      style={styles.row}
      testID="profile-verify"
    >
      <Icon icon={icon} />
      <View style={styles.flex}>
        <Text weight="semibold">{title}</Text>
        <Label color="textMuted">{note}</Label>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: {
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
