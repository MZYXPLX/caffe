// Component gallery: every token and shared part in every state (boards 2.1 to 3.11). Each
// section lives in its own file in src/components/gallery.
// Dev and staging builds only.
// All names and numbers here are invented examples.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body, FilterChip, Heading, TextScalePreviewContext } from '../components/ui';
import {
  CheckInCodes,
  CommunityMarks,
  Cups,
  Navigation,
  PunchRows,
  SheetDemo,
  Steppers,
} from '../components/gallery/ComponentSections';
import { CafeIconBuildings, CafeIconStatuses } from '../components/gallery/CafeIconSections';
import {
  CafeListCards,
  Challenges,
  CodeFields,
  EmptyStates,
  EventButtons,
  Leaderboard,
  Notifications,
  Reviews,
  RulesAndRatings,
  StreetBackgrounds,
  Toasts,
  TopBars,
} from '../components/gallery/SharedPartSections';
import { Borders, Radii, Spacing } from '../components/gallery/TokenSections';
import { Colours, Icons, TypeScale } from '../components/gallery/TokenColourSections';
import { Buttons, Cards, Chips, Inputs } from '../components/gallery/ControlSections';
import { getAppEnv } from '../lib/appEnv';
import { colors, screenGutter, space } from '../theme';

export default function GalleryScreen() {
  if (getAppEnv() === 'prod') return <Redirect href="/" />;
  return <Gallery />;
}

/** Web only: open /gallery?text=2 (or ?text=200) to start with the 200% text preview on. */
function initialTextScale(): number {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 1;
  const text = new URLSearchParams(window.location.search).get('text');
  return text === '2' || text === '200' ? 2 : 1;
}

function Gallery() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gutter = screenGutter(width);
  const [textScale, setTextScale] = useState(initialTextScale);

  return (
    <TextScalePreviewContext.Provider value={textScale}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: gutter,
            paddingTop: insets.top + space[6],
            paddingBottom: insets.bottom + space[10],
          },
        ]}
      >
        <View style={styles.intro}>
          <Heading>Component gallery</Heading>
          <Body color="textMuted">
            Dev and staging builds only. Every token and component in every state.
          </Body>
          {Platform.OS === 'web' ? (
            <View style={styles.chipRow}>
              <FilterChip
                label="Text 100%"
                selected={textScale === 1}
                onPress={() => setTextScale(1)}
              />
              <FilterChip
                label="Text 200%"
                selected={textScale === 2}
                onPress={() => setTextScale(2)}
              />
            </View>
          ) : null}
        </View>
        <Colours />
        <TypeScale />
        <Spacing />
        <Radii />
        <Borders />
        <Icons />
        <Buttons />
        <Chips />
        <Cards />
        <Inputs />
        <CodeFields />
        <Navigation />
        <SheetDemo />
        <PunchRows />
        <Cups />
        <CafeIconStatuses />
        <CafeIconBuildings />
        <CommunityMarks />
        <CheckInCodes />
        <Steppers />
        <TopBars />
        <Toasts />
        <RulesAndRatings />
        <CafeListCards />
        <Reviews />
        <Leaderboard />
        <Challenges />
        <Notifications />
        <EmptyStates />
        <EventButtons />
        <StreetBackgrounds />
      </ScrollView>
    </TextScalePreviewContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[8],
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  intro: {
    gap: space[2],
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space[2],
  },
});
