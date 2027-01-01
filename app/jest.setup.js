/* global jest */
// React Native Skia draws through native code that Jest does not have. Stand its components in
// with plain host elements, so tests can render a café and check its props.
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const host = (name) => {
    // Without the ref: a picture of the page as text cannot hold one.
    const Component = ({ ref: _ref, ...props }) => React.createElement(name, props, props.children);
    Component.displayName = name;
    return Component;
  };
  // Paints and paths are plain records, and a picture is the list of what was drawn into it, so a
  // test can read what a café icon draws.
  const paint = () => {
    const record = {};
    const set = (key) => (value) => {
      record[key] = value;
    };
    return {
      record,
      setAntiAlias: set('antiAlias'),
      setColor: set('color'),
      setAlphaf: set('alpha'),
      setStyle: set('style'),
      setStrokeWidth: set('strokeWidth'),
      setStrokeCap: set('cap'),
      setStrokeJoin: set('join'),
      setPathEffect: set('pathEffect'),
    };
  };
  const Skia = {
    XYWHRect: (x, y, width, height) => ({ x, y, width, height }),
    Color: (color) => color,
    Paint: paint,
    Path: { MakeFromSVGString: (d) => ({ d }) },
    PathEffect: { MakeDash: (intervals, phase) => ({ dash: intervals, phase }) },
  };
  const createPicture = (draw, bounds) => {
    const drawn = [];
    draw({ drawPath: (path, p) => drawn.push({ d: path.d, ...p.record }) });
    return { bounds, drawn };
  };
  return {
    Skia,
    createPicture,
    PaintStyle: { Fill: 0, Stroke: 1 },
    StrokeCap: { Butt: 0, Round: 1, Square: 2 },
    StrokeJoin: { Bevel: 0, Miter: 1, Round: 2 },
    Canvas: host('SkiaCanvas'),
    Group: host('SkiaGroup'),
    Picture: host('SkiaPicture'),
    Image: host('SkiaImage'),
    Path: host('SkiaPath'),
    Oval: host('SkiaOval'),
    BlurMask: host('SkiaBlurMask'),
    DashPathEffect: host('SkiaDashPathEffect'),
  };
});

// expo-camera needs a real camera. Its view is a plain host element (fire 'barcodeScanned' on
// it) and the permission is granted unless a test sets it with __setPermission.
jest.mock('expo-camera', () => {
  const React = require('react');
  const granted = { granted: true, canAskAgain: true, status: 'granted' };
  let permission = granted;
  const request = jest.fn(async () => permission);
  const get = jest.fn(async () => permission);
  return {
    CameraView: (props) => React.createElement('CameraView', props, props.children),
    useCameraPermissions: () => [permission, request, get],
    __setPermission: (next) => {
      permission = next === undefined ? granted : next;
    },
    __request: request,
  };
});

// jest-expo answers as Expo Go does. The app under test is a build of ours; expo-go.test.tsx has the rest.
jest.mock('./src/lib/expoGo', () => ({ inExpoGo: () => false }));

// expo-updates is native. Tests get a stand-in with updates switched off; a test switches them
// on and says what is running by changing these fields. `__esModule` keeps those changes visible
// through `import * as Updates`.
jest.mock('expo-updates', () => ({
  __esModule: true,
  isEnabled: false,
  isEmbeddedLaunch: true,
  updateId: null,
  createdAt: null,
  useUpdates: jest.fn(() => ({ isUpdatePending: false })),
  checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false, isRollBackToEmbedded: false })),
  fetchUpdateAsync: jest.fn(async () => ({ isNew: false, isRollBackToEmbedded: false })),
  reloadAsync: jest.fn(async () => {}),
}));

// expo-secure-store needs the OS keystore. Tests get an in-memory stand-in; clear it with
// require('expo-secure-store').__reset().
jest.mock('expo-secure-store', () => {
  let store = new Map();
  return {
    getItemAsync: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    setItemAsync: jest.fn(async (key, value) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      store.delete(key);
    }),
    getItem: jest.fn((key) => (store.has(key) ? store.get(key) : null)),
    setItem: jest.fn((key, value) => {
      store.set(key, value);
    }),
    __reset: () => {
      store = new Map();
    },
    __dump: () => new Map(store),
  };
});

// Reanimated runs its JavaScript version under Jest: animations step with the (fake) timers, and
// tests read animated styles with `getAnimatedStyle` or the `toHaveAnimatedStyle` matcher.
require('react-native-reanimated').setUpTests();

// Haptics are native. Tests check which ones are asked for.
jest.mock('expo-haptics', () => ({
  __esModule: true,
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  performAndroidHapticsAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
    Soft: 'soft',
    Rigid: 'rigid',
  },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  AndroidHaptics: {
    Confirm: 'confirm',
    Reject: 'reject',
    Context_Click: 'context-click',
    Long_Press: 'long-press',
    Virtual_Key: 'virtual-key',
  },
}));

// Screen brightness is native. The stand-in can set and read a level; a test makes it
// unavailable or failing by changing the mocks.
jest.mock('expo-brightness', () => {
  let level = 0.4;
  return {
    __esModule: true,
    isAvailableAsync: jest.fn(async () => true),
    getBrightnessAsync: jest.fn(async () => level),
    setBrightnessAsync: jest.fn(async (value) => {
      level = value;
    }),
    restoreSystemBrightnessAsync: jest.fn(async () => {
      level = 0.4;
    }),
    __level: () => level,
    __reset: () => {
      level = 0.4;
    },
  };
});

// Location is native. By default it is refused, so screens use the ranked order.
jest.mock('expo-location', () => ({
  __esModule: true,
  requestForegroundPermissionsAsync: jest.fn(async () => ({
    status: 'denied',
    granted: false,
    canAskAgain: true,
  })),
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', granted: false })),
  hasServicesEnabledAsync: jest.fn(async () => true),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 0, longitude: 0 } })),
  enableNetworkProviderAsync: jest.fn(async () => {}),
  Accuracy: { Balanced: 3 },
  PermissionStatus: { DENIED: 'denied', GRANTED: 'granted', UNDETERMINED: 'undetermined' },
}));

// Photos are native. By default the customer closes the photo library without choosing one; a
// test chooses a photo by changing the mock.
// Files in memory, enough for the chat's photos.
jest.mock('expo-file-system', () => {
  const files = new Map();
  const uriOf = (parts) =>
    parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class File {
    constructor(...parts) {
      this.uri = uriOf(parts);
    }
    get exists() {
      return files.has(this.uri);
    }
    create() {
      files.set(this.uri, new Uint8Array());
    }
    async write(bytes) {
      files.set(this.uri, bytes);
    }
    async bytes() {
      return files.get(this.uri) ?? new Uint8Array();
    }
    writeSync(content) {
      files.set(this.uri, content);
    }
    textSync() {
      return String(files.get(this.uri) ?? '');
    }
    delete() {
      files.delete(this.uri);
    }
    upload = jest.fn(async () => ({ status: 200, body: '{"id":"photo-1"}', headers: {} }));
    static downloadFileAsync = jest.fn(async (_url, to) => {
      files.set(to.uri, new Uint8Array());
      return to;
    });
  }
  class Directory {
    constructor(...parts) {
      this.uri = uriOf(parts);
    }
    get exists() {
      return true;
    }
    create() {}
    delete() {
      [...files.keys()]
        .filter((uri) => uri.startsWith(this.uri))
        .forEach((uri) => files.delete(uri));
    }
    get name() {
      return this.uri.split('/').at(-1);
    }
    list() {
      const inside = [...files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`));
      const names = inside.map((uri) => uri.slice(this.uri.length + 1).split('/')[0]);
      return [...new Set(names)].map((name) =>
        files.has(`${this.uri}/${name}`) ? new File(this, name) : new Directory(this, name),
      );
    }
  }
  return {
    __esModule: true,
    File,
    Directory,
    Paths: { cache: 'file:///cache', document: 'file:///document' },
    UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
  };
});

// A picture is React Native's own here, with nothing kept and nothing downloaded.
jest.mock('expo-image', () => {
  const { createElement } = require('react');
  const { Image: Plain } = require('react-native');
  const Image = (props) => createElement(Plain, props);
  Image.configureCache = jest.fn();
  Image.clearMemoryCache = jest.fn(async () => true);
  Image.clearDiskCache = jest.fn(async () => true);
  return { __esModule: true, Image };
});

// The chat list as a plain one: every row, the day lines and the text field, with nothing recycled.
jest.mock('@kesha-antonov/react-native-chat', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  function Chat(props) {
    const { messages, listProps, loadEarlierMessagesProps: older } = props;
    React.useEffect(() => {
      listProps?.onViewableItemsChanged?.({ viewableItems: messages.map((item) => ({ item })) });
    }, [messages, listProps]);
    const day = (at) => new Date(at).toDateString();
    return React.createElement(
      View,
      { style: { flex: 1 } },
      older?.isAvailable
        ? React.createElement(
            View,
            { testID: 'mock-older', onTouchEnd: older.onPress },
            props.renderLoadEarlier(older),
          )
        : null,
      messages.length === 0 ? props.renderChatEmpty() : null,
      [...messages]
        .reverse()
        .map((message, i, all) =>
          React.createElement(
            React.Fragment,
            { key: message.rowKey },
            i === 0 || day(all[i - 1].createdAt) !== day(message.createdAt)
              ? props.renderDay({ createdAt: message.createdAt })
              : null,
            message._id === props.firstUnreadMessageId ? props.renderUnreadSeparator() : null,
            props.renderMessage({ currentMessage: message }),
          ),
        ),
      props.renderInputToolbar,
    );
  }
  return { __esModule: true, Chat };
});

// The keyboard's movements are native. A test plays them by calling the handler it was given.
jest.mock('react-native-keyboard-controller', () => {
  const { KeyboardAvoidingView } = jest.requireActual('react-native');
  return {
    __esModule: true,
    useKeyboardHandler: jest.fn(),
    // Around the whole app on Android, and there the page that ends above the keyboard.
    KeyboardProvider: ({ children }) => children,
    KeyboardAvoidingView,
    KeyboardController: { isVisible: jest.fn(() => false) },
    useWindowDimensions: jest.fn(() => ({ width: 390, height: 844 })),
    KeyboardEvents: { addListener: jest.fn(() => ({ remove: jest.fn() })) },
  };
});

jest.mock('expo-image-picker', () => ({
  __esModule: true,
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  getMediaLibraryPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    status: 'granted',
    granted: true,
    canAskAgain: true,
  })),
}));

// The clipboard is native: what is copied goes nowhere.
jest.mock('expo-clipboard', () => ({
  __esModule: true,
  setStringAsync: jest.fn(async () => true),
}));

// Notifications are native. By default nobody has been asked yet (18.3), no push arrives and none
// was tapped; scheduling returns an id and shows nothing.
jest.mock('expo-notifications', () => {
  let next = 0;
  const subscription = () => ({ remove: jest.fn() });
  return {
    __esModule: true,
    getPermissionsAsync: jest.fn(async () => ({
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
    })),
    requestPermissionsAsync: jest.fn(async () => ({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    })),
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => null),
    scheduleNotificationAsync: jest.fn(async () => `notification-${(next += 1)}`),
    cancelScheduledNotificationAsync: jest.fn(async () => {}),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
    dismissAllNotificationsAsync: jest.fn(async () => {}),
    addNotificationReceivedListener: jest.fn(subscription),
    addNotificationResponseReceivedListener: jest.fn(subscription),
    addPushTokenListener: jest.fn(subscription),
    getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test]' })),
    unregisterForNotificationsAsync: jest.fn(async () => {}),
    setBadgeCountAsync: jest.fn(async () => true),
    useLastNotificationResponse: jest.fn(() => null),
    clearLastNotificationResponse: jest.fn(),
    AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  };
});

// The network is native. By default the phone is online; a test goes offline (18.x) by changing
// the mock.
jest.mock('expo-network', () => {
  const online = { type: 'WIFI', isConnected: true, isInternetReachable: true };
  return {
    __esModule: true,
    useNetworkState: jest.fn(() => online),
    getNetworkStateAsync: jest.fn(async () => online),
    addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
    NetworkStateType: { NONE: 'NONE', UNKNOWN: 'UNKNOWN', CELLULAR: 'CELLULAR', WIFI: 'WIFI' },
  };
});

// Under Jest, Worklets runs its web version, which has no UI runtime for Gesture Handler to bind
// to. The bindings only matter on a phone.
jest.mock(
  'react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings',
  () => ({
    installUIRuntimeBindings: () => {},
  }),
);

// The app wraps every screen in GestureHandlerRootView (src/app/_layout.tsx). Tests render one
// screen or component at a time, so the check for the root is switched off.
jest.mock(
  'react-native-gesture-handler/lib/module/v3/detectors/useEnsureGestureHandlerRootView',
  () => ({ useEnsureGestureHandlerRootView: () => {} }),
);

// The phone's connection is native. Tests start online; __setNetwork({ isConnected, ... }) tells the
// app of a change, as the phone does.
jest.mock('expo-network', () => {
  const listeners = new Set();
  const online = { isConnected: true, isInternetReachable: true };
  return {
    getNetworkStateAsync: jest.fn(async () => online),
    addNetworkStateListener: (listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    __setNetwork: (state) =>
      [...listeners].forEach((listener) => listener({ ...online, ...state })),
  };
});

// The sheets of Google and Apple are native, and so is the browser. By default the person picks an
// account and it works; a test changes an answer with mockResolvedValueOnce.
jest.mock('react-native-nitro-google-signin', () => ({
  __esModule: true,
  GoogleOneTapSignIn: {
    configure: jest.fn(),
    presentExplicitSignIn: jest.fn(async () => ({
      type: 'success',
      data: { idToken: 'google-token' },
    })),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
    DEVELOPER_ERROR: 'DEVELOPER_ERROR',
  },
}));
jest.mock('expo-apple-authentication', () => {
  const React = require('react');
  return {
    __esModule: true,
    isAvailableAsync: jest.fn(async () => true),
    signInAsync: jest.fn(async () => ({
      identityToken: 'apple-token',
      authorizationCode: 'apple-code',
      fullName: { givenName: null, familyName: null },
      email: null,
    })),
    AppleAuthenticationButton: (props) => React.createElement('AppleAuthenticationButton', props),
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  };
});
jest.mock('expo-web-browser', () => ({
  __esModule: true,
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
  openAuthSessionAsync: jest.fn(async () => ({ type: 'cancel' })),
}));
jest.mock('expo-crypto', () => {
  const crypto = require('crypto');
  return {
    __esModule: true,
    getRandomValues: (array) => crypto.webcrypto.getRandomValues(array),
    getRandomBytesAsync: async (size) => new Uint8Array(crypto.randomBytes(size)),
    randomUUID: () => crypto.randomUUID(),
    digest: (algorithm, data) => crypto.webcrypto.subtle.digest(algorithm, data),
    digestStringAsync: async (_, text) => crypto.createHash('sha256').update(text).digest('hex'),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  };
});
