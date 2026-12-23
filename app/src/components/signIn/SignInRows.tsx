// The Google and Apple sign-ins of the person's own account, one row each, with their own address
// there. Only they see this: it is on their Profile and nowhere else.
import { StyleSheet, View } from 'react-native';

import { methodText, type SignInMethod } from '../../lib/signInMethods';
import { providerName } from '../../lib/signInProblem';
import { borderWidth, colors, space, tapTarget } from '../../theme';
import { Label, Text } from '../ui';

export function SignInRows({
  methods,
  divider = false,
}: {
  methods: SignInMethod[];
  /** A line under the last row too, where another row follows. */
  divider?: boolean;
}) {
  return (
    <>
      {methods.map((method, i) => (
        <View
          key={method.provider}
          style={[styles.row, divider || i < methods.length - 1 ? styles.divider : null]}
          testID={`sign-in-${method.provider}`}
          accessible
          accessibilityLabel={`${providerName[method.provider]}, ${methodText(method)}, connected`}
        >
          <View style={styles.words}>
            <Text>{providerName[method.provider]}</Text>
            <Label color="textMuted">{methodText(method)}</Label>
          </View>
          {method.email ? <Label color="textMuted">Connected</Label> : null}
        </View>
      ))}
    </>
  );
}

export const styles = StyleSheet.create({
  row: {
    minHeight: tapTarget.staff,
    paddingVertical: space[2],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[3],
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  words: {
    flex: 1,
    minWidth: 160,
  },
});
