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
import { formatPkMobile, pkMobileError } from '../../lib/phone';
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
  /** The sign-in phone field: 18px text and prefix, a little wider spacing (canvas 1b). */
  large?: boolean;
  /** The counter's phone field: 64 tall with 20px text (canvas 14). */
  staff?: boolean;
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
  large = false,
  staff = false,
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
      <Text variant="small" weight="semibold" importantForAccessibility="no">
        {label}
      </Text>
      <View
        testID={testID ? `${testID}-frame` : undefined}
        style={[
          styles.frame,
          staff ? styles.frameStaff : null,
          {
            borderWidth: strong ? borderWidth.strong : borderWidth.hairline,
            borderColor: colors[hasError ? 'danger' : showFocus ? 'text' : 'line'],
            padding: inset,
          },
        ]}
      >
        {prefix ? (
          <View
            style={[styles.prefix, large && styles.prefixLarge]}
            importantForAccessibility="no-hide-descendants"
          >
            <Text
              color="textMuted"
              style={staff ? styles.staffText : large ? styles.largeText : null}
            >
              {prefix}
            </Text>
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
            large ? styles.inputLarge : null,
            staff ? styles.inputStaff : null,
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

export { formatPkMobile, pkMobileError };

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
      large
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      // Room for a pasted +92 300 1234567 or 0092 300 1234567; the value is trimmed to the digits.
      maxLength={18}
      tabular
      onChangeText={(text) => onChangeText?.(formatPkMobile(text))}
      {...rest}
    />
  );
}

export const styles = StyleSheet.create({
  wrap: {
    gap: space[2],
  },
  frame: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: buttonHeight.regular,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  frameStaff: {
    minHeight: buttonHeight.staff,
  },
  prefix: {
    justifyContent: 'center',
    paddingHorizontal: space[3],
    borderRightWidth: borderWidth.hairline,
    borderRightColor: colors.line,
  },
  prefixLarge: {
    paddingHorizontal: 14,
  },
  largeText: {
    fontSize: typeScale.topBar.fontSize,
    lineHeight: typeScale.topBar.lineHeight,
  },
  // The size of a section title, in the body face.
  staffText: {
    fontSize: typeScale.section.fontSize,
    lineHeight: typeScale.section.lineHeight,
  },
  // Centres one line in the 64 frame, also where a multiline input starts at the top.
  inputStaff: {
    fontSize: typeScale.section.fontSize,
    lineHeight: typeScale.section.lineHeight,
    paddingVertical: (buttonHeight.staff - typeScale.section.lineHeight) / 2 - borderWidth.strong,
  },
  inputLarge: {
    paddingHorizontal: 14,
    fontSize: typeScale.topBar.fontSize,
    lineHeight: typeScale.topBar.lineHeight,
    letterSpacing: 0.5,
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
    // Web: no browser focus ring inside the frame. The frame's own edge shows focus, and the line
    // after +92 stays grey (6.2). A ring of style auto ignores a 0 width, so name a style.
    outlineWidth: 0,
    outlineStyle: 'solid',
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
