// Not part of the app (D63): the codes to scan when there is one phone and no second one to show a
// pass. Each is handed to the scanner as the camera would hand it over. Dev and staging only.
import { ScanLine } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SimulatedCode } from '../../lib/counterSource';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { Body, Button, Heading, Icon, Text } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { StaffPage, type StaffScreen } from './StaffFrame';

export function SimulatedScan({
  codes,
  onScanned,
  onClose,
  ...screen
}: StaffScreen & {
  codes: () => SimulatedCode[];
  onScanned: (payload: string) => void;
  onClose: () => void;
}) {
  const [list] = useState(codes);
  const picked = useRef(false);
  const pick = async (code: SimulatedCode) => {
    if (picked.current) return;
    picked.current = true;
    onScanned(await code.read());
  };
  const rows = (problem: boolean) =>
    list
      .filter((code) => code.problem === problem)
      .map((code) => <Row key={code.label} code={code} onPress={() => pick(code)} />);

  return (
    <StaffPage
      {...screen}
      testID="simulated-scan"
      close={{ onPress: onClose }}
      footer={<Button variant="secondary" label="Back to the camera" onPress={onClose} />}
    >
      <View style={styles.group}>
        <View style={styles.title}>
          <Icon icon={ScanLine} />
          <Heading level="section" style={styles.flex}>
            Simulated scan
          </Heading>
        </View>
        <Body small color="textMuted">
          For testing with one phone. Pick whose code the camera sees.
        </Body>
      </View>
      <View style={styles.group}>{rows(false)}</View>
      <View style={styles.group}>
        <Heading level="section">Problem codes</Heading>
        {rows(true)}
      </View>
    </StaffPage>
  );
}

function Row({ code, onPress }: { code: SimulatedCode; onPress: () => void }) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.row,
        pressed ? styles.pressed : null,
        focused ? focusRingStyle({ onBorder: true }) : null,
      ]}
    >
      <Text weight="semibold">{code.label}</Text>
      {code.note ? (
        <Body small color="textMuted" tabular>
          {code.note}
        </Body>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  group: {
    gap: space[2],
  },
  row: {
    minHeight: tapTarget.staff,
    justifyContent: 'center',
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
});
