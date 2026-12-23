// The native set-up asks for only what the app uses: no microphone, no background location and no
// storage. The ids, links and sign-in it needs are fixed here, since changing them needs a new build.
import type { ExpoConfig } from 'expo/config';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';

import makeConfig from '../app.config';
import { colors } from '../src/theme';

const config = makeConfig({ config: {} } as Parameters<typeof makeConfig>[0]) as ExpoConfig;

function pluginOptions(name: string): Record<string, unknown> {
  const entry = config.plugins?.find((p) => (Array.isArray(p) ? p[0] : p) === name);
  if (!entry) throw new Error(`No plugin ${name}`);
  return Array.isArray(entry) ? (entry[1] as Record<string, unknown>) : {};
}

describe('the app config', () => {
  it("picks photos from the library without the microphone or the phone's files", () => {
    const picker = pluginOptions('expo-image-picker');
    expect(picker.microphonePermission).toBe(false);
    expect(picker.photosPermission).toMatch(/^Commotion /);
    expect(picker.cameraPermission).toBe(pluginOptions('expo-camera').cameraPermission);
    expect(config.android?.blockedPermissions).toEqual(
      expect.arrayContaining([
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
      ]),
    );
  });

  it('takes pushes on both platforms', () => {
    expect(pluginOptions('expo-notifications')).toMatchObject({
      enableRemoteNotifications: true,
      defaultChannel: 'events',
      color: colors.action,
    });
  });

  it('has the same id on both platforms, and signs in with Apple and Google', () => {
    expect(config.android?.package).toBe('app.thecommotion.dev');
    expect(config.ios?.bundleIdentifier).toBe('app.thecommotion.dev');
    expect(config.ios?.usesAppleSignIn).toBe(true);
    expect(pluginOptions('expo-apple-authentication')).toEqual({});
    expect(pluginOptions('react-native-nitro-google-signin').iosUrlScheme).toMatch(
      /^com\.googleusercontent\.apps\./,
    );
  });

  it("opens its own links on the site and leaves the site's pages to the browser", () => {
    expect(config.ios?.associatedDomains).toEqual(['applinks:thecommotion.app']);
    const [filter] = config.android?.intentFilters ?? [];
    expect(filter).toMatchObject({ autoVerify: true });
    expect(filter?.data).toEqual(
      ['/i/', '/l/', '/c/', '/f/', '/go/'].map((pathPrefix) => ({
        scheme: 'https',
        host: 'thecommotion.app',
        pathPrefix,
      })),
    );
  });

  it('is an iPhone app that answers Apple about encryption, tracking and Face ID', () => {
    expect(config.ios?.supportsTablet).toBe(false);
    expect(config.ios?.config?.usesNonExemptEncryption).toBe(false);
    expect(config.ios?.privacyManifests?.NSPrivacyTracking).toBe(false);
    expect(config.ios?.privacyManifests?.NSPrivacyAccessedAPITypes).toHaveLength(4);
    expect(pluginOptions('expo-secure-store').faceIDPermission).toBe(false);
  });

  it('never asks for location in the background', () => {
    const location = pluginOptions('expo-location');
    expect(location.isAndroidBackgroundLocationEnabled).toBe(false);
    expect(location.isIosBackgroundLocationEnabled).toBe(false);
    expect(location.locationAlwaysPermission).toBe(false);
  });

  it('names Commotion in every permission text', () => {
    const texts = (config.plugins ?? [])
      .flatMap((p) => (Array.isArray(p) ? Object.entries(p[1] ?? {}) : []))
      .filter(([key, value]) => /Permission$/.test(key) && typeof value === 'string')
      .map(([, value]) => value as string);
    expect(texts.length).toBeGreaterThan(3);
    for (const text of texts) expect(text).toMatch(/^Commotion /);
  });
});

describe('the stand-ins for the new native modules', () => {
  it('start online, with notifications not asked yet and no photo chosen', async () => {
    expect(await Network.getNetworkStateAsync()).toMatchObject({ isConnected: true });
    expect(await Notifications.getPermissionsAsync()).toMatchObject({ status: 'undetermined' });
    expect(await ImagePicker.launchImageLibraryAsync()).toMatchObject({ canceled: true });
  });
});
