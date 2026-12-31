import { CameraView } from 'expo-camera';
import { StyleSheet } from 'react-native';

/** The camera's picture, over all of what it stands in. It reads QR codes only, many times a second. */
export const CodeCameraView = ({
  torch,
  onRead,
  onFail,
  testID,
}: {
  torch: boolean;
  onRead: (payload: string) => void;
  onFail: () => void;
  testID: string;
}) => (
  <CameraView
    testID={testID}
    style={StyleSheet.absoluteFill}
    facing="back"
    enableTorch={torch}
    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
    onBarcodeScanned={({ data }) => onRead(data)}
    onMountError={onFail}
  />
);
