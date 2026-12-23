// The menu of a person page (7.17): Report and Hide as the board draws them, and Block (D117),
// which asks once and can be undone from Profile.
import { Ban, EyeOff, Flag, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { borderWidth, colors, space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Icon, PressableScale, Text } from '../ui';
import { firstNameOf } from './parts';

export type MenuStep = 'menu' | 'block' | null;

export function PersonMenu({
  name,
  step,
  busy,
  error,
  onStep,
  onReport,
  onHide,
  onBlock,
}: {
  name: string;
  step: MenuStep;
  busy: boolean;
  error: string | null;
  onStep: (step: MenuStep) => void;
  onReport: () => void;
  onHide: () => void;
  onBlock: () => void;
}) {
  const first = firstNameOf(name);
  const close = () => onStep(null);
  return (
    <>
      <AskSheet visible={step === 'menu'} title={name} onClose={close} testID="person-menu">
        <View>
          <Choice
            icon={Flag}
            label="Report"
            note="This person or one of their photos"
            onPress={onReport}
            testID="menu-report"
          />
          <Choice
            icon={EyeOff}
            label="Hide this person"
            note={`You stop seeing each other. ${first} is not told.`}
            onPress={onHide}
            disabled={busy}
            divider
            testID="menu-hide"
          />
          <Choice
            icon={Ban}
            label="Block this person"
            note="You see nothing of each other anywhere on Commotion."
            onPress={() => onStep('block')}
            disabled={busy}
            divider
            testID="menu-block"
          />
        </View>
        {error ? <ErrorLine text={error} testID="menu-error" /> : null}
        <Button
          variant="secondary"
          size="compact"
          label="Close"
          onPress={close}
          testID="menu-close"
        />
      </AskSheet>
      <AskSheet
        visible={step === 'block'}
        title={`Block ${first}?`}
        onClose={close}
        testID="block-sheet"
      >
        <Body small>
          {`You and ${first} see nothing of each other: no page, photos, reviews, names or hangouts. ${first} is not told. You can undo it in Profile, under People you blocked.`}
        </Body>
        {error ? <ErrorLine text={error} testID="block-error" /> : null}
        <View style={styles.answers}>
          <Button
            variant="destructive"
            icon={Ban}
            label={busy ? 'Blocking' : `Block ${first}`}
            onPress={onBlock}
            disabled={busy}
            testID="block-confirm"
          />
          <Button
            variant="secondary"
            size="compact"
            label="Not now"
            onPress={close}
            disabled={busy}
            testID="block-not-now"
          />
        </View>
      </AskSheet>
    </>
  );
}

function Choice({
  icon,
  label,
  note,
  onPress,
  disabled = false,
  divider = false,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  note: string;
  onPress: () => void;
  disabled?: boolean;
  divider?: boolean;
  testID: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${note}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, divider ? styles.divider : null]}
      testID={testID}
    >
      <Icon icon={icon} size="inline" />
      <View style={styles.flex}>
        <Text weight="semibold">{label}</Text>
        <Text variant="label" color="textMuted">
          {note}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  choice: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  answers: { gap: 10 },
});
