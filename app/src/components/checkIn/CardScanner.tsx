// The camera that reads a printed card, on the customer's phone. Without the camera it says what it is
// for and offers it; it asks for nothing else. In dev and staging the simulated world's cards are
// listed under it, since one phone cannot scan itself.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { CameraOff, ScanLine } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import type { SimulatedCard } from '../../data';
import { cardCodeOf } from '../../lib/printedCard';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { IconTile } from '../counter/CounterPage';
import { ErrorLine } from '../ErrorLine';
import { FormScreen } from '../FormScreen';
import { Body, Button, Heading, Icon, PressableScale, Text } from '../ui';

export function CardScanner({
  onCard,
  onClose,
  simulated,
}: {
  /** Called once, with the code of the first printed card read. */
  onCard: (code: string) => void;
  onClose: () => void;
  simulated: SimulatedCard[] | null;
}) {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const [wrong, setWrong] = useState(false);
  // The camera reports a code many times a second; only the first card counts.
  const read = useRef(false);

  // Back from the phone's settings: the permission may have changed there.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  const handle = (text: string) => {
    if (read.current) return;
    const code = cardCodeOf(text);
    if (!code) {
      setWrong(true);
      return;
    }
    read.current = true;
    onCard(code);
  };

  const granted = permission?.granted === true;
  return (
    <FormScreen testID="scan-card" onBack={onClose} title="Scan a printed card">
      <Body color="textMuted">
        Hold the code on the card in front of the camera. Your punches are added at once.
      </Body>
      {granted && !failed ? (
        <View style={styles.frame}>
          <CameraView
            testID="scan-card-camera"
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => handle(data)}
            onMountError={() => setFailed(true)}
          />
        </View>
      ) : granted ? (
        <View style={styles.off}>
          <IconTile icon={CameraOff} />
          <Heading level="section">The camera could not start</Heading>
          <Button label="Try again" onPress={() => setFailed(false)} />
        </View>
      ) : permission ? (
        <View style={styles.off}>
          <IconTile icon={CameraOff} />
          <Heading level="section">Commotion needs the camera to scan the card</Heading>
          {permission.canAskAgain ? (
            <Button
              testID="scan-card-allow"
              label="Allow camera"
              onPress={() => void requestPermission()}
            />
          ) : (
            <>
              <Body color="textMuted">
                {"Turn on the camera for Commotion in this phone's settings, then come back."}
              </Body>
              {Platform.OS === 'web' ? null : (
                <Button
                  testID="scan-card-settings"
                  label="Open settings"
                  onPress={() => void Linking.openSettings()}
                />
              )}
            </>
          )}
          <Body small color="textMuted">
            {"Or scan the card with your phone's own camera, which opens it here."}
          </Body>
        </View>
      ) : (
        <View style={styles.frame} />
      )}
      {wrong ? (
        <ErrorLine text="That is not a printed Commotion card." testID="scan-card-wrong" />
      ) : null}
      {simulated ? <Simulated cards={simulated} onRead={handle} /> : null}
    </FormScreen>
  );
}

/** Marked as not part of the app: dashed edges and its name (D63). Dev and staging only. */
function Simulated({ cards, onRead }: { cards: SimulatedCard[]; onRead: (text: string) => void }) {
  return (
    <View style={styles.list} testID="simulated-cards">
      <View style={styles.title}>
        <Icon icon={ScanLine} />
        <Heading level="section">Simulated scan</Heading>
      </View>
      {cards.map((card) => (
        <PressableScale
          key={card.label}
          accessibilityRole="button"
          accessibilityLabel={`${card.label}. ${card.note}`}
          onPress={() => void card.read().then(onRead)}
          style={styles.row}
        >
          <Text weight="semibold">{card.label}</Text>
          <Body small color="textMuted" tabular>
            {card.note}
          </Body>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    aspectRatio: 1,
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  off: {
    gap: space[4],
    padding: space[5],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  list: {
    gap: space[2],
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  row: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
  },
});
