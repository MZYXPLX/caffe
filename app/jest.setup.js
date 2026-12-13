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
