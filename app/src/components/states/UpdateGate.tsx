// Update Commotion (18.10): over everything while this version can no longer talk to the server. Not
// without internet: the code still works then. The counter phone shows it under its burgundy band,
// and only while no shift is open: a barista is never cut off with a customer in front of them.
import Constants from 'expo-constants';
import { usePathname, useRouter, type Href } from 'expo-router';
import { RotateCw } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { getAppEnv } from '../../lib/appEnv';
import { useNoInternet } from '../../lib/connection';
import { useCounter } from '../../lib/counterMode';
import { useUpdateNeeded } from '../../lib/updateNeeded';
import { AND_REWARDS } from '../../lib/xpWords';
import { borderWidth, colors, radii, space } from '../../theme';
import { PreviewLink } from '../EnvStatus';
import { FormScreen } from '../FormScreen';
import { StaffFrame } from '../staff/StaffFrame';
import { Body, Button, Heading, Icon } from '../ui';

/** This app's page in the phone's store. */
export function storeLink(): string {
  // The App Store page has no address before the first iPhone release.
  if (Platform.OS === 'ios') return 'itms-apps://apps.apple.com';
  return `market://details?id=${Constants.expoConfig?.android?.package ?? ''}`;
}

export function UpdateNeeded({ onPreview }: { onPreview?: () => void }) {
  const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';
  return (
    <FormScreen
      testID="update-needed"
      street
      fill
      footer={
        <>
          <Button
            testID="update-store"
            label={`Update on ${store}`}
            onPress={() => void Linking.openURL(storeLink()).catch(() => {})}
          />
          {onPreview ? <PreviewLink appEnv={getAppEnv()} onPress={onPreview} /> : null}
        </>
      }
    >
      <View style={styles.words}>
        <View style={styles.tile}>
          <Icon icon={RotateCw} size="tile" />
        </View>
        <Heading level="cafeName" style={styles.centred}>
          Update Commotion to carry on
        </Heading>
        <Body color="textMuted" style={styles.centred}>
          {`This version no longer works with the counter. Your punches${AND_REWARDS} are safe.`}
        </Body>
      </View>
    </FormScreen>
  );
}

export function UpdateGate() {
  const needed = useUpdateNeeded();
  const offline = useNoInternet();
  const { mode, config, shifts } = useCounter();
  const router = useRouter();
  const onPreview = usePathname().startsWith('/preview') && getAppEnv() !== 'prod';
  if (!needed || offline || onPreview || (mode === 'on' && shifts.shift)) return null;
  const page = (
    <UpdateNeeded
      onPreview={getAppEnv() === 'prod' ? undefined : () => router.navigate('/preview' as Href)}
    />
  );
  return (
    <View style={StyleSheet.absoluteFill}>
      {mode === 'on' && config ? (
        <StaffFrame cafeName={config.cafeName} onActivity={() => {}}>
          {page}
        </StaffFrame>
      ) : (
        page
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space[3] },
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
  centred: { textAlign: 'center' },
});
