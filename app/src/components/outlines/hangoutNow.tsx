import { styles as now } from '../hangouts/now/HangoutNowView';
import { Line, Outline } from './parts';

/** The person's own hangout, opened from a notification: its words, under the scene it already has. */
export const HangoutNowOutline = () => (
  <Outline name="your hangout" style={now.words}>
    <Line variant="headline" width={264} style={now.middle} />
    <Line width={232} style={now.middle} />
    <Line variant="small" width={200} style={now.middle} />
  </Outline>
);
