// React Native has no secure random source of its own. The Supabase client asks for one through the
// web's `crypto` when it starts a sign-in in the browser, and would quietly use a weak one without
// it. Import this before the client is made.
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

type WebCrypto = { getRandomValues?: unknown; subtle?: { digest?: unknown } };

if (Platform.OS !== 'web') {
  const scope = globalThis as unknown as { crypto?: WebCrypto };
  if (!scope.crypto?.getRandomValues || !scope.crypto.subtle?.digest) {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      writable: true,
      value: {
        getRandomValues: Crypto.getRandomValues,
        randomUUID: Crypto.randomUUID,
        subtle: {
          digest: (algorithm: string, data: BufferSource) =>
            Crypto.digest(algorithm as Crypto.CryptoDigestAlgorithm, data),
        },
      },
    });
  }
}

const hex = (bytes: Uint8Array) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');

/** A one-time value that ties an answer from Google or Apple to this sign-in, and its SHA-256. */
export async function newNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = hex(await Crypto.getRandomBytesAsync(32));
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  return { raw, hashed };
}
