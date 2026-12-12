import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../../theme';
import { Body, Heading, Label } from '../ui';

export function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Heading level="section">{title}</Heading>
      {note ? (
        <Body small color="textMuted">
          {note}
        </Body>
      ) : null}
      {children}
    </View>
  );
}

export function StateLabel({ children }: { children: string }) {
  return <Label color="textMuted">{children}</Label>;
}

export function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

const styles = StyleSheet.create({
  section: {
    gap: space[4],
  },
  group: {
    gap: space[2],
  },
});
