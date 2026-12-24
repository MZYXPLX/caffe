// Not part of the app. The iPhone simulator check starts the built app with this file in place of
// the app's own code (`node e2e/run-ios.mjs parts`), to prove that every native package later jobs
// need is inside the build and answers.
import { Chat, type IMessage } from '@kesha-antonov/react-native-chat';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { AppRegistry, Platform, Text, TurboModuleRegistry, View } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';
import { GoogleOneTapSignIn } from 'react-native-nitro-google-signin';
import { VisionCamera } from 'react-native-vision-camera';

type Check = () => unknown;

function must(value: unknown, what: string) {
  if (!value) throw new Error(what);
}

const CHECKS: Record<string, Check> = {
  'Google sign-in': () =>
    GoogleOneTapSignIn.configure({ webClientId: 'x.apps.googleusercontent.com' }),
  'Apple sign-in': async () =>
    must((await AppleAuthentication.isAvailableAsync()) || Platform.OS === 'android', 'missing'),
  'Web sign-in page': () => WebBrowser.dismissBrowser(),
  'Secure random': () =>
    must(
      Crypto.getRandomValues(new Uint8Array(16)).some((byte) => byte !== 0),
      'all zero',
    ),
  Files: () => {
    const file = new File(Paths.cache, 'native-parts.txt');
    file.create({ overwrite: true });
    file.write('Commotion');
    must(file.textSync() === 'Commotion', 'did not read back');
    file.delete();
    must(!file.exists, 'not deleted');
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
