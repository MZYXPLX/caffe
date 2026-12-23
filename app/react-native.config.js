// The face detector is Android only. iPhones report the head's turn through the camera itself
// (useObjectOutput with 'face' in react-native-vision-camera), and Google's detector would stop the
// app from running on the iPhone simulator. So import it only from `.android.ts` files.
module.exports = {
  dependencies: {
    'react-native-vision-camera-face-detector': {
      platforms: { ios: null },
    },
  },
};
