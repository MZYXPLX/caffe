// Not part of the app (D63): whose ticket the camera sees, for testing with one phone. Each is handed to the
// scanner as the camera would hand it over. Dev and staging only.
import { ScanLine } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { DoorSource } from '../../data';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { Body, Icon, Text } from '../ui';

export type TicketCodes = () => ReturnType<NonNullable<DoorSource['simulatedCodes']>>;

export function SimulatedTickets({
  codes,
  onPick,
}: {
  codes: TicketCodes;
  onPick: (payload: string) => void;
}) {
  const [list, setList] = useState<ReturnType<TicketCodes> | null>(null);
  const picked = useRef(false);
  const pick = async (code: ReturnType<TicketCodes>[number]) => {
    if (picked.current) return;
    picked.current = true;
    try {
      const payload = await code.read();
      setList(null);
      onPick(payload);
    } finally {
      picked.current = false;
    }
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Simulated scan"
        onPress={() => setList(codes())}
        style={[styles.dashed, styles.open]}
        testID="door-simulate"
      >
        <Icon icon={ScanLine} />
      </Pressable>
      <AskSheet
        visible={list !== null}
        title="Simulated scan"
        onClose={() => setList(null)}
        testID="door-codes"
      >
        <Body small color="textMuted">
          For testing with one phone. Pick whose ticket the camera sees.
        </Body>
        {list?.map((code) => (
          <Pressable
            key={code.label}
            accessibilityRole="button"
            onPress={() => void pick(code)}
            style={[styles.dashed, styles.row]}
            testID={`door-code-${code.label}`}
          >
            <Text weight="semibold">{code.label}</Text>
            {code.note ? (
              <Text variant="label" color="textMuted">
                {code.note}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </AskSheet>
    </>
  );
}

const styles = StyleSheet.create({
  dashed: {
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
  },
  open: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    paddingVertical: space[2],
    paddingHorizontal: space[4],
  },
});
