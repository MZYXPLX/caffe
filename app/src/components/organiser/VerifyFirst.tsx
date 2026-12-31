// An organiser's tool that needs to know where the event is, for an organiser who is not verified.
import { Lock } from 'lucide-react-native';

import type { VerifyGate } from '../../lib/verify/gate';
import { ErrorLine } from '../ErrorLine';
import { Button, Heading } from '../ui';
import { Notice, OrganiserScreen } from './parts';

export function VerifyFirst({
  title,
  verify,
  onVerified,
  onBack,
  testID,
}: {
  title: string;
  verify: VerifyGate;
  onVerified: () => void;
  onBack: () => void;
  testID: string;
}) {
  return (
    <OrganiserScreen testID={testID} top={{ onBack, close: true, title: 'Change details' }}>
      <Heading accessibilityRole="header">{title}</Heading>
      <Notice icon={Lock}>
        Only organisers our team has verified see where an event is and change its details. You can
        still cancel it.
      </Notice>
      <Button
        label="Verify to change it"
        disabled={verify.checking}
        onPress={() => void verify.run(onVerified)}
        testID="verify-first"
      />
      {verify.error ? <ErrorLine text={verify.error} /> : null}
    </OrganiserScreen>
  );
}
