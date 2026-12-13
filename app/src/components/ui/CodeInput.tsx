import { CircleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { borderWidth, colors, radii, space, tabularNums, typeScale } from '../../theme';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTextScalePreview } from './textScale';

export const CODE_LENGTH = 6;

/** Digits only, at most six. Pasted "482 913" or "Your code is 482913" both become 482913. */
export function cleanCode(raw: string, length = CODE_LENGTH): string {
  return raw.replace(/\D/g, '').slice(0, length);
}

export type CodeInputProps = {
  value: string;
  onChangeText: (code: string) => void;
  /** Called once all digits are in. */
  onComplete?: (code: string) => void;
  label?: string;
  helper?: string;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  length?: number;
  testID?: string;
};

/**
 * The one-time code field: six cells drawn over one real input, so the OS can offer the code
 * from an incoming message (iOS one-time code, Android SMS autofill) and paste works.
 */
export function CodeInput({
  value,
  onChangeText,
  onComplete,
  label = '6-digit code',
  helper,
  error,
  disabled = false,
  autoFocus = false,
  length = CODE_LENGTH,
  testID,
}: CodeInputProps) {
  const [focused, setFocused] = useState(false);
  const preview = useTextScalePreview();
  const hasError = Boolean(error);
  const active = Math.min(value.length, length - 1);

  return (
    <View style={styles.wrap}>
      <Text variant="small" weight="semibold" importantForAccessibility="no">
        {label}
      </Text>
      <View style={styles.row}>
        {Array.from({ length }, (_, i) => {
          const isActive = focused && i === active && !disabled;
          const strong = hasError || isActive;
          return (
            <View
              key={i}
              testID={testID ? `${testID}-cell-${i}` : undefined}
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.cell,
                { minHeight: 60 * Math.min(preview, 1.5) },
                {
                  borderWidth: strong ? borderWidth.strong : borderWidth.hairline,
                  borderColor: colors[hasError ? 'danger' : isActive ? 'text' : 'line'],
                },
              ]}
            >
              <Text variant="code" weight="regular" tabular maxFontSizeMultiplier={1.5}>
                {value[i] ?? ''}
              </Text>
            </View>
          );
        })}
        <TextInput
          testID={testID}
          value={value}
          onChangeText={(text) => {
            const next = cleanCode(text, length);
            onChangeText(next);
            if (next.length === length && next !== value) onComplete?.(next);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={!disabled}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
          importantForAutofill="yes"
          maxLength={length}
          caretHidden
          // Keep the caret at the end, so typing always fills the next empty cell.
          selection={{ start: value.length, end: value.length }}
          contextMenuHidden={false}
          selectionColor={colors.text}
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          // Covers the cells: taps anywhere on them focus the input, and the OS autofill chip
          // attaches to it. The text itself is drawn by the cells, so the input's own is hidden.
          style={[StyleSheet.absoluteFill, styles.input]}
        />
      </View>
      {hasError ? (
        <View
          style={styles.message}
          accessible
          accessibilityRole="alert"
          accessibilityLabel={error}
          accessibilityLiveRegion="polite"
        >
          <Icon icon={CircleAlert} size="small" color="danger" />
          <Text variant="label" color="danger" style={styles.messageText}>
            {error}
          </Text>
        </View>
      ) : null}
      {helper ? (
        <Text variant="label" color="textMuted" tabular>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    gap: space[2],
  },
  cell: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  input: {
    color: 'transparent',
    backgroundColor: 'transparent',
    fontSize: typeScale.code.fontSize,
    ...tabularNums,
    textAlign: 'center',
    opacity: Platform.OS === 'web' ? 0 : 0.02,
    outlineWidth: 0,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  messageText: {
    flex: 1,
  },
});
