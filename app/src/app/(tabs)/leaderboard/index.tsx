// The Leaderboard tab (page 11): this season's board with its switch, People (11.1),
// Communities (11.2) and Challenges (11.3). The switch swaps the content in place, with no page
// movement: the new content fades in over 120 ms, and cuts with less motion (board 19.1).
// `?show=challenges` opens on a part, as Home's "All 3" and Past seasons' own switch do.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ChallengeList } from '../../../components/season/ChallengeList';
import { CommunitiesBoard, NoCommunityBoard } from '../../../components/season/CommunitiesBoard';
import { SeasonPage, SeasonTopBar, Waiting } from '../../../components/season/parts';
import { PeopleBoard } from '../../../components/season/PeopleBoard';
import { Body, Button, LeaderboardSwitch, type LeaderboardView } from '../../../components/ui';
import { dataNow, useCommunityBoard, useSeasonChallenges, useSeasonPeople } from '../../../data';
import { monthName } from '../../../lib/dates';
import { useFirstVersion } from '../../../lib/firstVersion';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { duration, space } from '../../../theme';

const VIEWS: LeaderboardView[] = ['people', 'communities', 'challenges'];
const viewOf = (param: string | undefined): LeaderboardView =>
  VIEWS.find((v) => v === param) ?? 'people';

export default function LeaderboardScreen() {
  const router = useRouter();
  const firstVersion = useFirstVersion();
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
  // Try again: the part starts over, loading first.
  const [tries, setTries] = useState(0);
  const retry = () => setTries((n) => n + 1);

  return (
    <SeasonPage testID="leaderboard">
      <SeasonTopBar
        onNotifications={firstVersion ? undefined : () => router.push('/notifications' as Href)}
      />
      <LeaderboardSwitch value={view} onChange={setView} testID="leaderboard-switch" />
      <Animated.View
        key={`${view} ${tries}`}
        entering={reduceMotion === false ? FadeIn.duration(duration.fast) : undefined}
        style={styles.part}
        testID={`leaderboard-${view}`}
      >
        {view === 'people' ? (
          <People
            onPastSeasons={() => router.push('/leaderboard/seasons' as Href)}
            onRetry={retry}
          />
        ) : view === 'challenges' ? (
          <Challenges
            onRetry={retry}
            onOpen={(id) =>
              router.push({
                pathname: '/leaderboard/challenge/[id]',
                params: { id },
              } as unknown as Href)
            }
          />
        ) : (
          <Communities
            onRetry={retry}
            onOpen={(id) =>
              router.push({ pathname: '/communities/[id]', params: { id } } as unknown as Href)
            }
          />
        )}
      </Animated.View>
    </SeasonPage>
  );
}

// Each part tells loading, a read that failed and nothing to show yet apart.

function People({ onPastSeasons, onRetry }: { onPastSeasons: () => void; onRetry: () => void }) {
  const loaded = useSeasonPeople();
  if (loaded.status !== 'ready') {
    return <Waiting failed={loaded.status === 'error'} what="the leaderboard" onRetry={onRetry} />;
  }
  if (!loaded.data) return <SignInFirst text="Sign in to see the leaderboard." />;
  return <PeopleBoard people={loaded.data} now={dataNow()} onPastSeasons={onPastSeasons} />;
}

type PartProps = { onOpen: (id: string) => void; onRetry: () => void };

function Communities({ onOpen, onRetry }: PartProps) {
  const loaded = useCommunityBoard();
  if (loaded.status !== 'ready') {
    return (
      <Waiting failed={loaded.status === 'error'} what="the community board" onRetry={onRetry} />
    );
  }
  if (!loaded.data) return <NoCommunityBoard month={monthName(dataNow())} />;
  return <CommunitiesBoard board={loaded.data} onOpen={onOpen} />;
}

function Challenges({ onOpen, onRetry }: PartProps) {
  const loaded = useSeasonChallenges();
  if (loaded.status !== 'ready') {
    return <Waiting failed={loaded.status === 'error'} what="your challenges" onRetry={onRetry} />;
  }
  if (!loaded.data) {
    return <SignInFirst text="Sign in to take part in this month's challenges." />;
  }
  return <ChallengeList list={loaded.data} onOpen={onOpen} />;
}

function SignInFirst({ text }: { text: string }) {
  const router = useRouter();
  return (
    <View style={styles.part}>
      <Body color="textMuted">{text}</Body>
      <Button label="Sign in" onPress={() => router.push('/sign-in' as Href)} />
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    gap: space[4],
  },
});
