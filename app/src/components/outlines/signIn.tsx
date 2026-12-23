import { styles as link } from '../../app/l/[code]';
import { styles as form } from '../FormScreen';
import { Card } from '../ui';
import { Line, Outline } from './parts';

/** A one-time link (6.8): the role it gives, what that means, and what it is for. */
export const RoleLinkOutline = () => (
  <Outline name="your link" style={{ gap: form.body.gap }}>
    <Line variant="headline" lines={2} large={3} />
    <Line lines={2} large={4} />
    <Card bordered style={link.card}>
      <Line width="48%" />
      <Line variant="small" width="66%" />
      <Line variant="small" width="58%" />
    </Card>
  </Outline>
);
