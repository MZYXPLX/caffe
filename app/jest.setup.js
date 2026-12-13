/* global jest */
// React Native Skia draws through native code that Jest does not have. Stand its components in
// with plain host elements, so tests can render the hut and check its props.
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const host = (name) => {
    const Component = (props) => React.createElement(name, props, props.children);
    Component.displayName = name;
    return Component;
  };
  return {
    Canvas: host('SkiaCanvas'),
    Group: host('SkiaGroup'),
    Path: host('SkiaPath'),
    Oval: host('SkiaOval'),
    BlurMask: host('SkiaBlurMask'),
    DashPathEffect: host('SkiaDashPathEffect'),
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
    __reset: () => {
      store = new Map();
    },
    __dump: () => new Map(store),
  };
});
