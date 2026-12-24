// Pieces the screens of paid events share: a card, the time left, a line with Copy, and a screenshot
// that opens over the whole screen.
import * as Clipboard from 'expo-clipboard';
import { Clock, Copy, Image as ImageIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PayDetails, ProofPicture as Proof } from '../../data';
import { timeLeftText, useTimeLeft } from '../../lib/timeLeft';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { ScreenTop } from '../communities/parts';
import { Radio, styles as organiser } from '../organiser/parts';
import { SampleDataBandInModal } from '../SampleDataFrame';
import { Button, Icon, PressableScale, Text } from '../ui';
import { useInFront } from '../useInFront';
import { METHOD } from './copy';

/** "23 h 59 min left", counting down. Not read out at every step. */
export function TimeLeft({ deadline, testID }: { deadline: number | null; testID?: string }) {
  const left = useTimeLeft(deadline);
  if (left === null) return null;
  return (
    <View style={styles.time} accessible accessibilityRole="text" testID={testID}>
      <Icon icon={Clock} size="inline" color="caution" />
      <Text weight="semibold" color="caution" tabular style={styles.flex}>
        {timeLeftText(left)}
      </Text>
    </View>
  );
}

/** A label, what it says, and Copy beside it. */
function CopyRow({ label, value, testID }: { label: string; value: string; testID: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <View style={[styles.detail, styles.divider]}>
      <View style={styles.detailWords} accessible accessibilityLabel={`${label}, ${value}`}>
        <Text variant="label" color="textMuted">
          {label}
        </Text>
        <Text weight="semibold" tabular>
          {value}
        </Text>
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={copied ? `${label} copied` : `Copy the ${label.toLowerCase()}`}
        onPress={() => void Clipboard.setStringAsync(value).then(() => setCopied(true))}
        style={styles.copy}
        testID={testID}
      >
        <Icon icon={Copy} size="small" />
        <Text variant="small" weight="semibold">
          {copied ? 'Copied' : 'Copy'}
        </Text>
      </PressableScale>
    </View>
  );
}

/** Where to pay. Only where the person pays, and on the organisers' own list. */
export function PayTo({ details, amount }: { details: PayDetails; amount: string }) {
  return (
    <View testID="pay-details">
      <View style={styles.detail}>
        <View style={styles.detailWords}>
          <Text variant="label" color="textMuted">
            Pay with
          </Text>
          <Text weight="semibold">
            {details.bank ? `${METHOD[details.method]}, ${details.bank}` : METHOD[details.method]}
          </Text>
        </View>
      </View>
      <View style={[styles.detail, styles.divider]}>
        <View style={styles.detailWords}>
          <Text variant="label" color="textMuted">
            Name on the account
          </Text>
          <Text weight="semibold">{details.name}</Text>
        </View>
      </View>
      <CopyRow
        label={details.method === 'bank' ? 'Account number' : 'Number'}
        value={details.number}
        testID="copy-number"
      />
      <View style={[styles.detail, styles.divider]}>
        <View style={styles.detailWords}>
          <Text variant="label" color="textMuted">
            Amount
          </Text>
          <Text weight="semibold" tabular>
            {amount}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** A screenshot, small. Tapped, it fills the screen. */
export function ProofPicture({
  proof,
  label,
  testID = 'proof',
}: {
  proof: Proof | null;
  label: string;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const inFront = useInFront();
  const uri = proof?.uri ?? null;
  if (uri === null || failed === uri) {
    return (
      <View style={[styles.thumb, styles.noPicture]} accessible testID={`${testID}-none`}>
        <Icon icon={ImageIcon} size="small" color="textMuted" />
        <Text variant="label" color="textMuted" style={styles.centred}>
          The picture cannot be shown
        </Text>
      </View>
    );
  }
  return (
    <>
      <PressableScale
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
        accessibilityHint="Opens it over the whole screen"
        onPress={() => setOpen(true)}
        style={styles.thumb}
        testID={testID}
      >
        <Image
          source={{ uri }}
          resizeMode="cover"
          style={styles.picture}
          onError={() => setFailed(uri)}
          accessible={false}
        />
      </PressableScale>
      <Modal visible={open && inFront} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={[styles.whole, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <ScreenTop close title={label} onBack={() => setOpen(false)} />
          <Image
            source={{ uri }}
            resizeMode="contain"
            style={styles.flex}
            accessibilityLabel={label}
          />
          <SampleDataBandInModal />
        </View>
      </Modal>
    </>
  );
}

/** One of a few, under each other: a reason, a problem, a rule. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  testID: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o, i) => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.value === value }}
          accessibilityLabel={o.label}
          onPress={() => onChange(o.value)}
          style={[organiser.choice, i > 0 ? organiser.divider : null]}
          testID={`${testID}-${o.value}`}
        >
          <Text style={organiser.flex}>{o.label}</Text>
          <Radio on={o.value === value} />
        </Pressable>
      ))}
    </View>
  );
}

/** Asks before something that others hear of. */
export function SheetButtons({
  yes,
  no,
  onYes,
  onNo,
  busy,
  danger = false,
  testID,
}: {
  yes: string;
  no: string;
  onYes: () => void;
  onNo: () => void;
  busy: boolean;
  danger?: boolean;
  testID: string;
}) {
  return (
    <View style={styles.stack}>
      <Button
        label={yes}
        variant={danger ? 'destructive' : 'primary'}
        disabled={busy}
        onPress={onYes}
        testID={`${testID}-yes`}
      />
      <Button label={no} variant="secondary" onPress={onNo} testID={`${testID}-no`} />
    </View>
  );
}

const THUMB = { width: 120, minHeight: 160 };

export const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  head: {
    gap: space[1],
  },
  stack: {
    gap: space[3],
  },
  card: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  time: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  detail: {
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[3],
  },
  detailWords: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 160,
    minWidth: 0,
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  copy: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  thumb: {
    ...THUMB,
    borderRadius: radii.inner,
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  picture: {
    width: '100%',
    height: THUMB.minHeight,
  },
  noPicture: {
    padding: space[3],
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  centred: {
    textAlign: 'center',
  },
  whole: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
