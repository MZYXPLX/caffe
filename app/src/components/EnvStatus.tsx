import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { AppEnv } from '../lib/appEnv';
import { checkServer, type ServerStatus } from '../lib/supabase';
import { runningUpdate } from '../lib/updates';
import { space, tapTarget } from '../theme';
import { Text } from './ui';

type Status = ServerStatus | 'checking';

const LABELS: Record<Status, string> = {
  checking: 'checking server',
  reachable: 'server reachable',
  unreachable: 'server not reachable',
  unconfigured: 'server not configured',
};

// Dev and staging only: which environment this build is, whether Supabase answered, and which
// code is running. Tapping the lines opens `onPress` (the preview page).
export function EnvStatus({ appEnv, onPress }: { appEnv: AppEnv; onPress?: () => void }) {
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

  const lines = (
    <>
      <Text variant="small" color="textMuted" style={styles.line}>
        {`${appEnv} · ${LABELS[status]}`}
      </Text>
      {/* Which code is running: a preview update (D52) or the code in the build. */}
      <Text variant="small" color="textMuted" style={styles.update} testID="env-update">
        {runningUpdate()}
      </Text>
    </>
  );
  if (!onPress) return lines;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the preview page"
      onPress={onPress}
      style={styles.press}
      testID="env-status"
    >
      {lines}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: {
    alignSelf: 'stretch',
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
  line: {
    marginTop: space[2],
    textAlign: 'center',
  },
  update: {
    marginTop: space[1],
    textAlign: 'center',
  },
});
