// What stands in Expo Go where something of the real app would have been (lib/expoGo). The app in the
// stores has none of it (storeBuild.js).
import { StyleSheet } from 'react-native';

import { space } from '../theme';
import { Group } from './account/parts';
import { Body } from './ui';
import { VerifyScreen } from './verify/parts';

/** In place of the notification switches in Settings. */
export const NoPushesHere = () => (
  <Group title="Notifications" testID="notices-expo-go">
    <Body color="textMuted" style={styles.line}>
      Notifications need the real app. None come to this phone from Expo Go.
    </Body>
  </Group>
);

/** In place of the camera that watches for the turns, which would stop the app there. */
export const NoVideoHere = ({ onBack }: { onBack: () => void }) => (
  <VerifyScreen testID="verify-expo-go" title="Record your video" onBack={onBack} close>
    <Body>
      The video needs the real app. It cannot be recorded in Expo Go, so nothing is sent from here.
    </Body>
  </VerifyScreen>
);

const styles = StyleSheet.create({ line: { paddingVertical: space[4] } });
