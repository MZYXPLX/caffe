// "Verify it's you" while it is read how the person's check stands. The offer and each answer have the
// same shape: a picture in its tile, a title and a few lines in the middle.
import { View } from 'react-native';

import { styles as people } from '../people/parts';
import { Line, Outline } from './parts';

export const VerifyOutline = () => (
  <Outline name="your check" style={people.middle}>
    <View style={people.tile} />
    <Line variant="section" width="52%" />
    <Line width="88%" lines={3} large={6} />
  </Outline>
);
