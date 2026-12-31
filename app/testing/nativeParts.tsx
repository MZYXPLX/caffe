// Not part of the app. The iPhone simulator check starts the built app with this file in place of
// the app's own code (`node e2e/run-ios.mjs parts`), to prove that every native package later jobs
// need is inside the build and answers.
import { Chat, type IMessage } from '@kesha-antonov/react-native-chat';
import { requireNativeModule } from 'expo';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppRegistry, Platform, Text, TurboModuleRegistry, View } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';
import { GoogleOneTapSignIn } from 'react-native-nitro-google-signin';
import { VisionCamera } from 'react-native-vision-camera';

type Check = () => unknown;

/** A PNG of one pixel. */
const DOT =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function must(value: unknown, what: string) {
  if (!value) throw new Error(what);
}

const CHECKS: Record<string, Check> = {
  // The ids of app.config.ts and a nonce, as src/lib/nativeSheets.ts gives them.
  'Google sign-in': () => {
    const { webClientId, iosClientId } = Constants.expoConfig?.extra?.google ?? {};
    must(webClientId && iosClientId, 'no ids in the app');
    GoogleOneTapSignIn.configure({ webClientId, iosClientId, nonce: 'not-a-real-one' });
  },
  'Apple sign-in': async () =>
    must((await AppleAuthentication.isAvailableAsync()) || Platform.OS === 'android', 'missing'),
  // Only that it is there: it says no when asked to close a page that is not open.
  'Web sign-in page': () =>
    must(requireNativeModule('ExpoWebBrowser').openBrowserAsync, 'cannot open a page'),
  'Secure random': () =>
    must(
      Crypto.getRandomValues(new Uint8Array(16)).some((byte) => byte !== 0),
      'all zero',
    ),
  // What the app does with a chat photo and the verification video: a folder of its own, where the
  // phone may clear things and where it may not, written as bytes and opened again by address.
  Files: async () => {
    for (const root of [Paths.cache, Paths.document]) {
      const folder = new Directory(root, 'native-parts');
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, 'one two.txt');
      if (!file.exists) file.create();
      await file.write(new TextEncoder().encode('Commotion'));
      must((await new File(file.uri).text()) === 'Commotion', 'did not read back');
      folder.delete();
      must(!file.exists && !folder.exists, 'not deleted');
    }
  },
  // Unpacks a picture and empties the memory it keeps pictures in.
  Pictures: async () => {
    const file = new File(Paths.cache, 'native-parts.png');
    if (!file.exists) file.create();
    await file.write(Uint8Array.from(atob(DOT), (letter) => letter.charCodeAt(0)));
    const picture = await Image.loadAsync(file.uri);
    file.delete();
    must(picture.width > 0, 'not unpacked');
    must(await Image.clearMemoryCache(), 'memory not emptied');
  },
  Notifications: () => Notifications.getPermissionsAsync(),
  Clipboard: async () => {
    await Clipboard.setStringAsync('Commotion');
    must((await Clipboard.getStringAsync()) === 'Commotion', 'did not read back');
  },
  'Keyboard control': () => KeyboardController.dismiss(),
  // Only that it is there: it is never started here.
  'Crash reports': () => must(TurboModuleRegistry.get('RNSentry'), 'missing'),
  'Video recording': () =>
    must(
      VisionCamera.createVideoOutput({
        targetResolution: { width: 720, height: 1280 },
        enableAudio: false,
      }),
      'no output',
    ),
  'Head turn': () =>
    must(
      Platform.OS === 'ios'
        ? VisionCamera.createObjectOutput({ enabledObjectTypes: ['face'] })
        : // Android only: on iPhone this package is not in the app.
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('react-native-vision-camera-face-detector').createFaceDetectorOutput,
      'no output',
    ),
};

const MESSAGES: IMessage[] = [
  { _id: 1, text: 'Chat drawn', createdAt: new Date(0), user: { _id: 2, name: 'Omar' } },
];

function NativeParts() {
  const [results, setResults] = useState<Record<string, string>>({});
  useEffect(() => {
    for (const [name, check] of Object.entries(CHECKS)) {
      Promise.resolve()
        .then(check)
        .then(
          () => 'ok',
          (error: unknown) => `failed, ${String(error)}`,
        )
        .then((result) => setResults((before) => ({ ...before, [name]: result })));
    }
  }, []);
  const names = Object.keys(CHECKS);
  const allOk = names.every((name) => results[name] === 'ok');
  return (
    <View style={{ flex: 1, paddingTop: 80, backgroundColor: '#FFFFFF' }}>
      {names.map((name) => (
        <Text key={name}>{`${name}: ${results[name] ?? 'waiting'}`}</Text>
      ))}
      {allOk ? <Text>Every native part answered</Text> : null}
      <View style={{ flex: 1 }}>
        <Chat messages={MESSAGES} onSend={() => {}} user={{ _id: 1 }} />
      </View>
    </View>
  );
}

AppRegistry.registerComponent('main', () => NativeParts);
