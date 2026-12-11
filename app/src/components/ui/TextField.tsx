import { CircleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import {
  borderWidth,
  buttonHeight,
  colors,
  radii,
  space,
  tabularNums,
  typeScale,
} from '../../theme';
import { Icon } from './Icon';
import { Text } from './Text';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  /** Visible label above the field; also what screen readers announce. */
  label: string;
  /** Short help under the field. Replaced by the error when there is one. */
  helper?: string;
  /** Says what went wrong and what to do next. Turns the edge danger red. */
  error?: string;
  /** Fixed text before the input, for example "+92". */
  prefix?: string;
  /** Tabular figures, for numbers and codes. */
  tabular?: boolean;
  /** Gallery only: show the focus look without keyboard focus. */
  previewState?: 'focus';
};

/** Text input: surface-inner fill, 1px line edge, radius 16, at least 56 tall. */
export function TextField({
  label,
  helper,
  error,
  prefix,
  tabular = false,
  previewState,
  onFocus,
  onBlur,
  testID,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [contentHeight, setContentHeight] = useState<number | undefined>(undefined);
  const showFocus = focused || previewState === 'focus';
  const hasError = Boolean(error);
  const strong = showFocus || hasError;
  // Keep the content still when the edge goes from 1px to 2px.
  const inset = strong ? 0 : borderWidth.strong - borderWidth.hairline;

  return (
    <View style={styles.wrap}>
      <Text variant="label" color="textMuted" importantForAccessibility="no">
        {label}
      </Text>
      <View
        testID={testID ? `${testID}-frame` : undefined}
        style={[
          styles.frame,
          {
            borderWidth: strong ? borderWidth.strong : borderWidth.hairline,
            borderColor: colors[hasError ? 'danger' : showFocus ? 'text' : 'line'],
            padding: inset,
          },
        ]}
      >
        {prefix ? (
          <View style={styles.prefix} importantForAccessibility="no-hide-descendants">
            <Text color="textMuted">{prefix}</Text>
          </View>
        ) : null}
        <TextInput
          testID={testID}
          accessibilityLabel={prefix ? `${label}, ${prefix}` : label}
          accessibilityHint={error ?? helper}
          // Wraps instead of scrolling sideways, so a long value stays readable at the largest
          // system font. Enter still submits rather than adding a new line.
          multiline
          scrollEnabled={false}
          submitBehavior="blurAndSubmit"
          blurOnSubmit
          // Web renders a textarea, which defaults to two rows.
          rows={Platform.OS === 'web' ? 1 : undefined}
          {...inputProps}
          onContentSizeChange={(e) => {
            setContentHeight(e.nativeEvent.contentSize.height);
            inputProps.onContentSizeChange?.(e);
          }}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.text}
          style={[
            styles.input,
            tabular ? tabularNums : null,
            contentHeight ? { minHeight: contentHeight } : null,
          ]}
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
      ) : helper ? (
        <Text variant="label" color="textMuted">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const PK_MOBILE_DIGITS = 10;

/** Keeps digits only and spaces them as on the canvas: 300 1234567. A leading 0 is kept so the field can explain it. */
export function formatPkMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, PK_MOBILE_DIGITS + 1);
  const head = digits.startsWith('0') ? 4 : 3;
  return digits.length > head ? `${digits.slice(0, head)} ${digits.slice(head)}` : digits;
}

/** The error to show for a submitted number, or undefined when it is a valid +92 mobile. */
export function pkMobileError(value: string): string | undefined {
  const digits = value.replace(/\D/g, '');
  if (digits.startsWith('0')) return 'Leave out the first 0. Type 10 digits starting with 3.';
  if (!digits.startsWith('3') || digits.length !== PK_MOBILE_DIGITS) {
    return 'Type 10 digits starting with 3.';
  }
  return undefined;
}

export type PhoneFieldProps = Omit<TextFieldProps, 'prefix' | 'keyboardType' | 'label'> & {
  label?: string;
};

/** The +92 mobile number field. */
export function PhoneField({
  label = 'Mobile number',
  helper = '10 digits, starting with 3',
  placeholder = '300 1234567',
  onChangeText,
  ...rest
}: PhoneFieldProps) {
  return (
    <TextField
      label={label}
      helper={helper}
      placeholder={placeholder}
      prefix="+92"
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      maxLength={PK_MOBILE_DIGITS + 2}
      tabular
      onChangeText={(text) => onChangeText?.(formatPkMobile(text))}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  frame: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: buttonHeight.regular,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  prefix: {
    justifyContent: 'center',
    paddingHorizontal: space[3],
    borderRightWidth: borderWidth.hairline,
    borderRightColor: colors.line,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    color: colors.text,
    fontFamily: typeScale.body.fontFamily,
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    textAlignVertical: 'center',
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
