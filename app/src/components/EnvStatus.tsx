import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import type { AppEnv } from '../lib/appEnv';
import { checkServer, type ServerStatus } from '../lib/supabase';
import { space } from '../theme';
import { Text } from './ui';

type Status = ServerStatus | 'checking';

const LABELS: Record<Status, string> = {
  checking: 'checking server',
  reachable: 'server reachable',
  unreachable: 'server not reachable',
  unconfigured: 'server not configured',
};

// Dev and staging only: which environment this build is and whether Supabase answered.
export function EnvStatus({ appEnv }: { appEnv: AppEnv }) {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    if (appEnv === 'prod') return;
    let active = true;
    checkServer().then((result) => {
      if (active) setStatus(result);
    });
    return () => {
      active = false;
    };
  }, [appEnv]);

  if (appEnv === 'prod') return null;

  return (
    <Text variant="small" color="textMuted" style={styles.line}>
      {`${appEnv} · ${LABELS[status]}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: {
    marginTop: space[2],
  },
});
