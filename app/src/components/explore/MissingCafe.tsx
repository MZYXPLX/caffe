// A café nobody can find (boards 8.9 and 8.19): its name filled in from the search and the area, which may
// stay empty, go to the team; then a line of thanks. Every café in Lahore should be here, so a missing one
// is something we want to hear about.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { tellMissingCafe } from '../../data';
import { noInternet } from '../../lib/connection';
import { WORDS_REFUSED } from '../../lib/pageRefusal';
import { colors, radii, screenGutter, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { useFieldInView } from '../ScreenScroll';
import { Button, Text, TextField } from '../ui';
import { useLargeText } from '../ui/textScale';
import { EmptyLot } from './EmptyLot';
import { TELL_US } from './SearchPanel';

/** As the server takes them. */
const NAME_MAX = 80;
const AREA_MAX = 60;

/** What was typed, to come back with after signing in. */
export type Missing = { name: string; area: string };

type Refusal = { field: 'name' | 'area' | null; text: string };

/** Why it was not sent, one plain sentence each. */
export function refusalOf(reason: string): Refusal {
  switch (reason) {
    case 'name':
      return {
        field: 'name',
        text: `Write the café's name in English letters, up to ${NAME_MAX} characters.`,
      };
    case 'area':
      return {
        field: 'area',
        text: `Write the area in up to ${AREA_MAX} characters, or leave it empty.`,
      };
    case 'words':
      return { field: null, text: WORDS_REFUSED };
    case 'day':
      return { field: null, text: 'You told us about 20 cafés today. Send this one tomorrow.' };
    case 'signed_out':
      return { field: null, text: 'Sign in to send this. What you typed stays here.' };
    case 'offline':
      return {
        field: null,
        text: 'No connection. Nothing was sent. Send it when you are back online.',
      };
    default:
      return { field: null, text: 'That did not send. Try again.' };
  }
}

/** 8.9: nothing matches. The person needs no account to look, but signs in to send. */
export function TellUs({
  query,
  start,
  onSent,
  onSignIn,
}: {
  /** What was searched for. */
  query: string;
  /** What was typed before signing in; else the name is what was searched for. */
  start?: Missing;
  onSent: (name: string) => void;
  onSignIn: (typed: Missing) => void;
}) {
  const { width } = useWindowDimensions();
  const [name, setName] = useState((start?.name ?? query.trim()).slice(0, NAME_MAX));
  const [area, setArea] = useState(start?.area ?? '');
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<Refusal | null>(null);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const y = useSharedValue(0);
  useFieldInView(page, y);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const send = async () => {
    if (sending) return;
    const typed = { name: name.trim(), area: area.trim() };
    if (!typed.name) return setRefused(refusalOf('name'));
    setSending(true);
    setRefused(null);
    const answer = await tellMissingCafe(typed.name, typed.area || undefined).catch(() => ({
      ok: false as const,
      reason: 'not_saved',
    }));
    if (!here.current) return;
    setSending(false);
    if (answer.ok) return onSent(typed.name);
    setRefused(
      refusalOf(answer.reason === 'not_saved' && noInternet() ? 'offline' : answer.reason),
    );
    if (answer.reason === 'signed_out') onSignIn(typed);
  };

  const errorOf = (field: Refusal['field']) =>
    refused?.field === field && field !== null ? refused.text : undefined;
  return (
    <ScrollView
      ref={page}
      testID="search-empty"
      keyboardShouldPersistTaps="handled"
      onScroll={({ nativeEvent }) => y.set(nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      contentContainerStyle={styles.page}
    >
      <EmptyLot width={width} height={150} lotY={80} scale={1.1} />
      <View style={[styles.form, { paddingHorizontal: screenGutter(width) }]}>
        <View style={styles.words}>
          <Text variant="code" accessibilityRole="header">
            {`No café called ${query.trim()} yet`}
          </Text>
          <Text>{TELL_US}</Text>
        </View>
        <TextField
          testID="missing-name"
          label="Café"
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          autoCorrect={false}
          error={errorOf('name')}
        />
        <TextField
          testID="missing-area"
          label="Area (optional)"
          value={area}
          onChangeText={setArea}
          maxLength={AREA_MAX}
          autoCorrect={false}
          error={errorOf('area')}
        />
        {refused && refused.field === null ? (
          <ErrorLine text={refused.text} testID="missing-refused" />
        ) : null}
        <Button
          testID="missing-send"
          label={sending ? 'Sending' : 'Send'}
          disabled={sending}
          onPress={() => void send()}
        />
      </View>
    </ScrollView>
  );
}

const SENT_SCALE = 1.9;
/** The lot is this far down the picture, and the words this far under it. */
const SENT_LOT = 0.37;
const SENT_WORDS = { usual: 137, large: 96 };

/** 8.19: it was sent. Nothing shows on the map before the team has added the café. */
export function MissingSent({
  name,
  back = 'Back to the map',
  onMap,
}: {
  name: string;
  /** Where the button leads, for a list that is not the map's. */
  back?: string;
  onMap: () => void;
}) {
  const { width } = useWindowDimensions();
  const large = useLargeText();
  const [height, setHeight] = useState(0);
  const thanks = `Thanks. Our team will look for ${name}.`;
  useEffect(() => AccessibilityInfo.announceForAccessibility(thanks), [thanks]);
  const lotY = Math.round(height * SENT_LOT);
  return (
    <View
      testID="missing-sent"
      style={styles.screen}
      onLayout={({ nativeEvent }: LayoutChangeEvent) =>
        setHeight(Math.round(nativeEvent.layout.height))
      }
    >
      {height > 0 ? (
        <View style={StyleSheet.absoluteFill}>
          <EmptyLot width={width} height={height} lotY={lotY} scale={SENT_SCALE} quiet />
        </View>
      ) : null}
      <ScrollView
        style={styles.grow}
        contentContainerStyle={[
          styles.thanks,
          {
            paddingTop: lotY + SENT_WORDS[large ? 'large' : 'usual'],
            paddingHorizontal: screenGutter(width),
          },
        ]}
      >
        <Text variant="cafeName" style={styles.centred}>
          {thanks}
        </Text>
      </ScrollView>
      <View style={[styles.foot, { paddingHorizontal: screenGutter(width) }]}>
        <View style={styles.button}>
          <Button testID="missing-map" variant="secondary" label={back} onPress={onMap} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  grow: {
    flex: 1,
  },
  page: {
    paddingBottom: space[6],
  },
  form: {
    marginTop: space[5],
    gap: space[4],
  },
  words: {
    gap: space[1],
  },
  thanks: {
    paddingBottom: space[4],
  },
  centred: {
    textAlign: 'center',
  },
  foot: {
    paddingBottom: space[5],
  },
  button: {
    backgroundColor: colors.bg,
    borderRadius: radii.button,
  },
});
