// Expo Go is Expo's own app from the App Store. It opens the test build on an iPhone while there is
// no paid Apple account to make one of ours with (docs/PREVIEWS.md, "On an iPhone, with Expo Go").
// For testing only: it has Expo's own packages and none of the others the app is built with, so what
// needs those says so in one plain line. No build of ours is Expo Go, so none of them shows any of it.
import { isRunningInExpoGo } from 'expo';

/** Constants.executionEnvironment does not tell a development build and Expo Go apart; this does. */
export const inExpoGo = (): boolean => isRunningInExpoGo();

/**
 * Where the browser hands back after Google's page (providerSignIn.ts): Expo Go has no link of ours.
 * The test server knows it, letter for letter, and no other (docs/PREVIEWS.md).
 */
export const EXPO_GO_RETURN_LINK = 'exp://sign-in/return';
