// The root error boundary (Expo Router uses the root layout's ErrorBoundary export). Dev and
// staging: a screen's error is kept for Home to show, and this page offers Try again. A
// production build behaves as before: the error goes on up.
import type { ErrorBoundaryProps } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { getAppEnv } from '../lib/appEnv';
import { recordCrash } from '../lib/crashLog';
import { reportError } from '../lib/crashReports';
import { colors, space } from '../theme';
import { Button, Heading, Text } from './ui';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  if (getAppEnv() === 'prod') throw error;
  return <CaughtError error={error} retry={retry} />;
}

function CaughtError({ error, retry }: ErrorBoundaryProps) {
  const [text] = useState(() => {
    recordCrash(error, false);
    reportError(error);
    return `${error.name}: ${error.message}`;
  });
  return (
    // The room for the clock stays put, and asks nothing of a tree that has just failed.
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading level="section">A screen hit an error</Heading>
        <Text variant="small" color="textMuted">
          It is saved, and Home shows it so you can send it to the Commotion team.
        </Text>
        <Text variant="label" selectable>
          {text}
        </Text>
        <Button label="Try again" onPress={retry} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: space[14],
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[4],
    padding: space[6],
    paddingTop: 0,
  },
});
