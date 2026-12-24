// The native set-up asks for only what the app uses: no microphone, no background location and no
// storage. The ids, links and sign-in it needs are fixed here, since changing them needs a new build.
import type { ExpoConfig } from 'expo/config';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';

import makeConfig from '../app.config';
import fingerprint from '../fingerprint.config';
import withoutGwpAsan from '../plugins/without-gwp-asan';
import { colors } from '../src/theme';

const config = makeConfig({ config: {} } as Parameters<typeof makeConfig>[0]) as ExpoConfig;

/** The config a build of this kind gets. */
function configFor(appEnv: 'dev' | 'staging' | 'prod'): ExpoConfig {
  const before = process.env.APP_ENV;
  process.env.APP_ENV = appEnv;
  try {
    let make = makeConfig;
    jest.isolateModules(() => {
      make = jest.requireActual<{ default: typeof makeConfig }>('../app.config').default;
    });
    return make({ config: {} } as Parameters<typeof makeConfig>[0]) as ExpoConfig;
  } finally {
    if (before === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = before;
  }
}

function pluginOptions(name: string, from = config): Record<string, unknown> {
  const entry = from.plugins?.find((p) => (Array.isArray(p) ? p[0] : p) === name);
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

  it('keeps drawing over other apps to development builds', () => {
    const OVERLAY = 'android.permission.SYSTEM_ALERT_WINDOW';
    const blockedIn = (appEnv: 'dev' | 'staging' | 'prod') =>
      configFor(appEnv).android?.blockedPermissions;
    expect(blockedIn('dev')).not.toContain(OVERLAY);
    expect(blockedIn('staging')).toContain(OVERLAY);
    expect(blockedIn('prod')).toContain(OVERLAY);
  });

  it('asks for no fingerprint, Wi-Fi or restart permission', () => {
    expect(config.android?.blockedPermissions).toEqual(
      expect.arrayContaining(
        ['USE_BIOMETRIC', 'USE_FINGERPRINT', 'ACCESS_WIFI_STATE', 'RECEIVE_BOOT_COMPLETED'].map(
          (name) => `android.permission.${name}`,
        ),
      ),
    );
  });

  it('keeps the crash reports off, and lets an update switch them on in the installed app', () => {
    expect(config.extra?.sentryDsn).toBe('');
    // No part of Sentry in the build steps: those want an account.
    expect(JSON.stringify(config.plugins)).not.toMatch(/sentry/i);
    const { fileHookTransform } = fingerprint as unknown as {
      fileHookTransform: (source: object, chunk: string) => string;
    };
    const read = (sentryDsn: string, name = 'Commotion') =>
      fileHookTransform(
        { type: 'contents', id: 'expoConfig' },
        JSON.stringify({ name, extra: { appEnv: 'staging', sentryDsn } }),
      );
    expect(read('https://key@example.test/1')).toBe(read(''));
    expect(read('', 'Another')).not.toBe(read(''));
    expect(fileHookTransform({ type: 'file', filePath: 'x' }, 'as it was')).toBe('as it was');
  });

  it("keeps Android's memory checker off, which closes the app at its start", async () => {
    expect(config.plugins).toContain('./plugins/without-gwp-asan');
    const manifest = {
      manifest: { $: {}, application: [{ $: { 'android:name': '.MainApplication' } }] },
    };
    const withPlugin = withoutGwpAsan({ name: 'x', slug: 'x' }) as {
      mods?: { android?: { manifest?: (mod: object) => Promise<unknown> } };
    };
    await withPlugin.mods!.android!.manifest!({ modRequest: {}, modResults: manifest });
    expect(manifest.manifest.application[0]!.$).toEqual({
      'android:name': '.MainApplication',
      'android:gwpAsanMode': 'never',
    });
  });

  it('takes pushes on both platforms', () => {
    expect(pluginOptions('expo-notifications')).toMatchObject({
      enableRemoteNotifications: true,
      defaultChannel: 'events',
      color: colors.action,
    });
  });

  it.each([
    ['staging', 'app.thecommotion.staging'],
    ['prod', 'app.thecommotion'],
  ] as const)('gives Google its way back into the %s app on an iPhone', (appEnv, id) => {
    const built = configFor(appEnv);
    expect(built.ios?.bundleIdentifier).toBe(id);
    const { webClientId, iosClientId } = built.extra?.google as Record<string, string>;
    expect(webClientId).toMatch(/^\d+-\w+\.apps\.googleusercontent\.com$/);
    expect(iosClientId).toMatch(/^\d+-\w+\.apps\.googleusercontent\.com$/);
    expect(iosClientId).not.toBe(webClientId);
    // How the package looks it up before it opens the sheet (ensureCallbackSchemeRegistered in its
    // HybridNitroGoogleSignin.swift): the client id, back to front at the dots.
    expect(pluginOptions('react-native-nitro-google-signin', built).iosUrlScheme).toBe(
      iosClientId!.split('.').reverse().join('.').toLowerCase(),
    );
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
      ['/c/', '/f/', '/i/', '/l/', '/go/'].map((pathPrefix) => ({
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
    // Apple wants every use in the sentence (rule 5.1.1).
    expect(pluginOptions('expo-location').locationWhenInUsePermission).toMatch(
      /nearest cafés first and .* check-in/,
    );
    expect(pluginOptions('expo-image-picker').photosPermission).toMatch(
      /profile, a community, a chat or proof of a payment/,
    );
  });
});

describe('the stand-ins for the new native modules', () => {
  it('start online, with notifications not asked yet and no photo chosen', async () => {
    expect(await Network.getNetworkStateAsync()).toMatchObject({ isConnected: true });
    expect(await Notifications.getPermissionsAsync()).toMatchObject({ status: 'undetermined' });
    expect(await ImagePicker.launchImageLibraryAsync()).toMatchObject({ canceled: true });
  });
});
