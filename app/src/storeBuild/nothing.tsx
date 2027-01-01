// In the app in the stores, what stands where a part is left out (storeBuild.js): it draws nothing. Dev
// and staging builds never read this file. The types are the parts' own, so a screen cannot tell.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

const Nothing = () => null;

/** The preview page's own bar is gone; the screens keep the room they had. */
export const WithPreviewBar = ({ children }: { children: ReactNode }) => (
  <View style={styles.screens}>{children}</View>
);
export const PreviewLink = Nothing;
export const CrashReport = Nothing;
export const SimBanner = Nothing;
export const UpdateNotice = Nothing;
export const SimulatedScan = Nothing;
export const SimulatedCamera = Nothing;
export const SimFace = Nothing;
export const VideoReport = Nothing;

/** The router's list of screens. Its address goes to Explore, as every one the app does not name. */
export const Sitemap = Nothing;
export const getNavOptions = () => ({});

export const SeasonResultOpener = Nothing;
export const ChallengeSection = Nothing;
export const SuggestionSection = Nothing;
export const SeasonSection = Nothing;
export const ChallengeCard = Nothing;
export const LeaderboardRow = Nothing;
export const LeaderboardSwitch = Nothing;
export const LEADERBOARD_VIEWS = [];
export const HIDDEN_MEMBER = '';
export const formatXp = () => '';

export const AddCustomer = Nothing;

/** The app in the stores never runs in Expo Go (lib/expoGo.ts). */
export const inExpoGo = () => false;
export const EXPO_GO_RETURN_LINK = '';
export const NoPushesHere = Nothing;
export const NoVideoHere = Nothing;

const styles = StyleSheet.create({ screens: { flex: 1 } });
