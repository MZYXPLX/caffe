import { styles as now } from '../hangouts/now/HangoutNowView';
import { styles as page } from '../hangouts/NowPageView';
import { ButtonPlace, Line, Outline } from './parts';

/** The person's own hangout, opened from a notification: its words, under the scene it already has. */
export const HangoutNowOutline = () => (
  <Outline name="your hangout" style={now.words}>
    <Line variant="headline" width={264} style={now.middle} />
    <Line width={232} style={now.middle} />
    <Line variant="small" width={200} style={now.middle} />
  </Outline>
);

/** Somebody else's that is on now (21.35): its words, under the street. */
export const HangoutOnOutline = () => (
  <Outline name="the hangout that is on" style={page.words}>
    <Line variant="headline" width={264} />
    <Line width={232} />
    <Line variant="small" width={200} />
    <Line variant="small" width={216} />
  </Outline>
);

/** The one button at the bottom of it. */
export const HangoutOnFooterOutline = () => (
  <Outline name="the hangout that is on" quiet hold>
    <ButtonPlace words={92} />
  </Outline>
);
