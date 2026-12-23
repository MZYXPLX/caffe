// "Continue with Apple" and "Continue with Google", by each company's own rules for its button:
// Apple's own on iPhone, and drawn by the same rules elsewhere; Google's white one with its G in
// four colours. The two are the same size, with Apple first. Their colours and letters are the
// companies' and not from the design sheet, and the words are the only ones both allow.
import * as Apple from 'expo-apple-authentication';
import { Platform, StyleSheet, Text as PlainText, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PROVIDERS, providerName, type Provider } from '../../lib/signInProblem';
import { borderWidth, buttonHeight, radii, space } from '../../theme';
import { PressableScale } from '../ui';

/** Fixed by Apple and Google: white, with black or Google's own near-black words. */
const BRAND = { white: '#FFFFFF', black: '#000000', googleWords: '#1F1F1F', googleEdge: '#747775' };
const DIM = 0.5;

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 18 18">
      <Path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      />
      <Path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <Path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      />
      <Path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
      />
    </Svg>
  );
}

function AppleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill={BRAND.black}
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </Svg>
  );
}

function ProviderButton({
  provider,
  disabled,
  onPress,
}: {
  provider: Provider;
  disabled: boolean;
  onPress: () => void;
}) {
  const label = `Continue with ${providerName[provider]}`;
  const testID = `continue-${provider}`;
  if (provider === 'apple' && Platform.OS === 'ios') {
    return (
      <View
        style={disabled ? styles.dim : null}
        pointerEvents={disabled ? 'none' : 'auto'}
        accessibilityState={{ disabled }}
      >
        <Apple.AppleAuthenticationButton
          testID={testID}
          buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={Apple.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={radii.button}
          style={styles.native}
          onPress={onPress}
        />
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.drawn,
        provider === 'google' ? styles.google : null,
        disabled ? styles.dim : null,
      ]}
    >
      {provider === 'google' ? <GoogleMark /> : <AppleMark />}
      {/* The phone's own letters: what Apple asks for, and Roboto on Android, as Google does. */}
      <PlainText
        style={[styles.words, provider === 'google' ? styles.googleWords : styles.appleWords]}
      >
        {label}
      </PlainText>
    </PressableScale>
  );
}

export function ProviderButtons({
  onPick,
  disabled = false,
  only = PROVIDERS,
}: {
  onPick: (provider: Provider) => void;
  disabled?: boolean;
  /** Fewer than both, where only one of them will do. */
  only?: readonly Provider[];
}) {
  return (
    <View style={styles.buttons}>
      {only.map((provider) => (
        <ProviderButton
          key={provider}
          provider={provider}
          disabled={disabled}
          onPress={() => onPick(provider)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: {
    gap: space[3],
  },
  native: {
    width: '100%',
    height: buttonHeight.regular,
  },
  drawn: {
    minHeight: buttonHeight.regular,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    borderRadius: radii.button,
    backgroundColor: BRAND.white,
  },
  google: {
    borderWidth: borderWidth.hairline,
    borderColor: BRAND.googleEdge,
  },
  words: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: '500',
    textAlign: 'center',
  },
  googleWords: {
    color: BRAND.googleWords,
  },
  appleWords: {
    color: BRAND.black,
  },
  dim: {
    opacity: DIM,
  },
});
