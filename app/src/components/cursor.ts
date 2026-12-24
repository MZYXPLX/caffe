// An iPhone draws the cursor of a field in its own blue, which is no colour of ours. Android takes the
// cursor from the app's theme already.
import { Platform } from 'react-native';

import { colors } from '../theme';

export const cursor = Platform.OS === 'ios' ? { selectionColor: colors.text } : {};
