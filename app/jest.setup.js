/* global jest */
// React Native Skia draws through native code that Jest does not have. Stand its components in
// with plain host elements, so tests can render a café and check its props.
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const host = (name) => {
    const Component = (props) => React.createElement(name, props, props.children);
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
  Accuracy: { Balanced: 3 },
}));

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
