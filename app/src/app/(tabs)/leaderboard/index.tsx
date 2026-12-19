// The Leaderboard tab (page 11): this season's board with its switch, People (11.1),
// Communities (11.2) and Challenges (11.3). The switch swaps the content in place, with no page
// movement: the new content fades in over 120 ms, and cuts with less motion (board 19.1).
// `?show=challenges` opens on a part, as Home's "All 3" and Past seasons' own switch do.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ChallengeList } from '../../../components/season/ChallengeList';
import { CommunitiesBoard } from '../../../components/season/CommunitiesBoard';
import { SeasonPage, SeasonTopBar, Waiting } from '../../../components/season/parts';
import { PeopleBoard } from '../../../components/season/PeopleBoard';
import { Body, Button, LeaderboardSwitch, type LeaderboardView } from '../../../components/ui';
import { dataNow, useCommunityBoard, useSeasonChallenges, useSeasonPeople } from '../../../data';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { duration, space } from '../../../theme';

const VIEWS: LeaderboardView[] = ['people', 'communities', 'challenges'];
const viewOf = (param: string | undefined): LeaderboardView =>
  VIEWS.find((v) => v === param) ?? 'people';

export default function LeaderboardScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ show?: string; at?: string }>();
  const [view, setView] = useState<LeaderboardView>(() => viewOf(params.show));
  // A link with a view (Past seasons' switch, a board on the preview page) shows that part.
  const asked = `${params.show ?? ''} ${params.at ?? ''}`;
  const [seen, setSeen] = useState(asked);
  if (seen !== asked) {
    setSeen(asked);
    if (params.show) setView(viewOf(params.show));
  }
  const reduceMotion = useReduceMotion();

  return (
    <SeasonPage testID="leaderboard">
      <SeasonTopBar onNotifications={() => router.push('/notifications' as Href)} />
      <LeaderboardSwitch value={view} onChange={setView} testID="leaderboard-switch" />
      <Animated.View
        key={view}
        entering={reduceMotion === false ? FadeIn.duration(duration.fast) : undefined}
        style={styles.part}
        testID={`leaderboard-${view}`}
      >
        {view === 'people' ? (
          <People onPastSeasons={() => router.push('/leaderboard/seasons' as Href)} />
        ) : view === 'challenges' ? (
          <Challenges
            onOpen={(id) =>
              router.push({
                pathname: '/leaderboard/challenge/[id]',
                params: { id },
              } as unknown as Href)
            }
          />
        ) : (
          <Communities
            onOpen={(id) =>
              router.push({ pathname: '/communities/[id]', params: { id } } as unknown as Href)
            }
          />
        )}
      </Animated.View>
    </SeasonPage>
  );
}

function People({ onPastSeasons }: { onPastSeasons: () => void }) {
  const loaded = useSeasonPeople();
  if (loaded.status !== 'ready' || !loaded.data) {
    return <Waiting failed={loaded.status !== 'loading'} what="the leaderboard" />;
  }
  return <PeopleBoard people={loaded.data} now={dataNow()} onPastSeasons={onPastSeasons} />;
}

function Communities({ onOpen }: { onOpen: (id: string) => void }) {
  const loaded = useCommunityBoard();
  if (loaded.status !== 'ready' || !loaded.data) {
    return <Waiting failed={loaded.status !== 'loading'} what="the community board" />;
  }
  return <CommunitiesBoard board={loaded.data} onOpen={onOpen} />;
}

function Challenges({ onOpen }: { onOpen: (id: string) => void }) {
  const router = useRouter();
  const loaded = useSeasonChallenges();
  if (loaded.status === 'ready' && !loaded.data) {
    return (
      <View style={styles.part}>
        <Body color="textMuted">Sign in to take part in this month&apos;s challenges.</Body>
        <Button label="Sign in" onPress={() => router.push('/sign-in' as Href)} />
      </View>
    );
  }
  if (loaded.status !== 'ready' || !loaded.data) {
    return <Waiting failed={loaded.status === 'error'} what="your challenges" />;
  }
  return <ChallengeList list={loaded.data} onOpen={onOpen} />;
}

const styles = StyleSheet.create({
  part: {
    gap: space[4],
  },
});
