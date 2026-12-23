import { Smartphone } from 'lucide-react-native';
import { View } from 'react-native';

import { styles as page, IconTile } from '../counter/CounterPage';
import { INITIALS_SIZE, NAME_ICON, styles as names } from '../counter/NameList';
import { Building, ButtonPlace, IconPlace, Line, Outline, Round } from './parts';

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

/** Set this phone up as the counter (16.1), while it is read which cafés you own. */
export const CounterSetupOutline = () => (
  <Outline name="your cafés" style={{ gap: page.content.gap }}>
    <IconTile icon={Smartphone} />
    <Line variant="headline" lines={2} large={3} />
    <Line lines={5} large={9} />
  </Outline>
);

/** Turn off counter mode (16.9), while it is read whether you own this café. */
export const TurnOffOutline = () => (
  <Outline name="your account">
    <Line lines={4} large={7} />
  </Outline>
);

export const TurnOffButtonOutline = () => (
  <Outline name="your account" quiet hold>
    <ButtonPlace size="staff" words={168} />
  </Outline>
);
