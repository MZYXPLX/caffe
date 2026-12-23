import { View } from 'react-native';

import { INITIALS_SIZE, NAME_ICON, styles as names } from '../counter/NameList';
import { Building, IconPlace, Line, Outline, Round } from './parts';

const STAFF = 'the staff list';

/** The café beside "Tap your name". */
export const CounterCafeOutline = () => (
  <Outline name={STAFF} quiet hold>
    <Building width={NAME_ICON} />
  </Outline>
);

/** Who works here (16.2): a tall row for each name. */
export const StaffListOutline = () => (
  <Outline name={STAFF}>
    <View style={names.card}>
      {(['42%', '58%', '36%', '50%'] as const).map((width, i) => (
        <View key={width} style={[names.row, i < 3 ? names.divider : null]}>
          <Round size={INITIALS_SIZE} />
          <View style={names.who}>
            <Line width={width} />
          </View>
          <IconPlace />
        </View>
      ))}
    </View>
  </Outline>
);
