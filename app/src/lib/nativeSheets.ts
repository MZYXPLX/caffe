// The phone's own sheets for signing in (docs/contracts/native.md): Google on both platforms, Apple
// on iPhone. Each hands over a token that Supabase checks. The web preview has neither
// (nativeSheets.web.ts).
import * as Apple from 'expo-apple-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { newNonce } from './secureRandom';
import { SignInProblem } from './signInProblem';

export type SheetAnswer = {
  token: string;
  nonce: string;
  /** Apple's, at the very first sign-in only. Google's reaches the server in the token. */
  name: string | null;
  /** Apple's code for ending the link with the app when the account is deleted. */
  appleCode: string | null;
};

/** Whether Apple has a sheet of its own here; elsewhere it is a web page. */
export const HAS_APPLE_SHEET = Platform.OS === 'ios';

const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;

/** The client ids of app.config.ts; null while they are not filled in. */
function googleIds(): { webClientId: string; iosClientId?: string } | null {
  const ids = Constants.expoConfig?.extra?.google as
    { webClientId?: string; iosClientId?: string } | undefined;
  if (!ids?.webClientId) return null;
  if (Platform.OS !== 'ios') return { webClientId: ids.webClientId };
  return ids.iosClientId ? { webClientId: ids.webClientId, iosClientId: ids.iosClientId } : null;
}

export async function googleSheet(): Promise<SheetAnswer> {
  const ids = googleIds();
  if (!ids) throw new SignInProblem('notSetUp');
  // Loaded here and not at the top: Expo Go does not have it, and would stop at its start.
  const { GoogleOneTapSignIn, statusCodes } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react-native-nitro-google-signin') as typeof import('react-native-nitro-google-signin');
  const nonce = await newNonce();
  try {
    GoogleOneTapSignIn.configure({ ...ids, nonce: nonce.hashed });
    const answer = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (answer.type === 'cancelled') throw new SignInProblem('cancelled');
    if (answer.type === 'noSavedCredentialFound') throw new SignInProblem('noAccount');
    const token = answer.data?.idToken;
    if (!token) throw new SignInProblem('failed');
    return { token, nonce: nonce.raw, name: null, appleCode: null };
  } catch (error) {
    switch (codeOf(error)) {
      case statusCodes.SIGN_IN_CANCELLED:
        throw new SignInProblem('cancelled');
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        throw new SignInProblem('oldPlay');
      case statusCodes.DEVELOPER_ERROR:
        throw new SignInProblem('notSetUp');
      default:
        throw error;
    }
  }
}

export async function appleSheet(): Promise<SheetAnswer> {
  if (!(await Apple.isAvailableAsync())) throw new SignInProblem('notSetUp');
  const nonce = await newNonce();
  try {
    const answer = await Apple.signInAsync({
      requestedScopes: [
        Apple.AppleAuthenticationScope.FULL_NAME,
        Apple.AppleAuthenticationScope.EMAIL,
      ],
      nonce: nonce.hashed,
    });
    if (!answer.identityToken) throw new SignInProblem('failed');
    const { givenName, familyName } = answer.fullName ?? {};
    return {
      token: answer.identityToken,
      nonce: nonce.raw,
      name: [givenName, familyName].filter(Boolean).join(' ').trim() || null,
      appleCode: answer.authorizationCode,
    };
  } catch (error) {
    if (codeOf(error) === 'ERR_REQUEST_CANCELED') throw new SignInProblem('cancelled');
    throw error;
  }
}
