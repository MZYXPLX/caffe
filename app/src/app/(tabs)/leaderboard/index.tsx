// The Leaderboard tab (page 11): this season's board with its switch, People (11.1),
// Communities (11.2) and Challenges (11.3). The switch swaps the content in place, with no page
// movement: the new content fades in over 120 ms, and cuts with less motion (board 19.1).
// `?show=challenges` opens on a part, as Home's "All 3" and Past seasons' own switch do.
// `?show=communities&season=2026-11` is the communities' board of a past month; with
// `show=people` it is that month's people.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  ChallengesOutline,
  CommunityBoardOutline,
  PeopleOutline,
} from '../../../components/outlines/season';
import { BoardPage } from '../../../components/season/BoardPage';
import { ChallengeList } from '../../../components/season/ChallengeList';
import { CommunitiesBoard, NoCommunityBoard } from '../../../components/season/CommunitiesBoard';
import { SeasonTopBar, Waiting } from '../../../components/season/parts';
import { PeopleBoard } from '../../../components/season/PeopleBoard';
import { ReadFailed, SavedLine } from '../../../components/states';
import { Body, Button, LeaderboardSwitch, type LeaderboardView } from '../../../components/ui';
import { dataNow, useCommunityBoard, useSeasonChallenges, useSeasonPeople } from '../../../data';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { duration, space } from '../../../theme';
import { startsAfresh } from '../../../lib/afresh';

const VIEWS: LeaderboardView[] = ['people', 'communities', 'challenges'];
const viewOf = (param: string | undefined): LeaderboardView =>
  VIEWS.find((v) => v === param) ?? 'people';

function LeaderboardScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ show?: string; at?: string; season?: string }>();
  const [view, setView] = useState<LeaderboardView>(() => viewOf(params.show));
  // A link with a view (Past seasons' switch, a board on the preview page) shows that part.
  const asked = `${params.show ?? ''} ${params.at ?? ''} ${params.season ?? ''}`;
  const [seen, setSeen] = useState(asked);
  const [season, setSeason] = useState(params.season);
  if (seen !== asked) {
    setSeen(asked);
    setSeason(params.season);
    if (params.show) setView(viewOf(params.show));
  }
  const reduceMotion = useReduceMotion();
  // Try again: the part starts over, loading first.
  const [tries, setTries] = useState(0);
  const retry = () => setTries((n) => n + 1);
  // The switch is about this season: it leaves a past month behind.
  const change = (next: LeaderboardView) => {
    setView(next);
    setSeason(undefined);
  };

  return (
    <BoardPage
      testID="leaderboard"
      ownScroll={view === 'people'}
      top={
        <>
          <SeasonTopBar onNotifications={() => router.push('/notifications' as Href)} />
          <LeaderboardSwitch value={view} onChange={change} testID="leaderboard-switch" />
        </>
      }
    >
      <Animated.View
        key={`${view} ${tries}`}
        entering={reduceMotion === false ? FadeIn.duration(duration.fast) : undefined}
        style={view === 'people' ? styles.fill : styles.part}
        testID={`leaderboard-${view}`}
      >
        {view === 'people' ? (
          <People
            season={season}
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
            season={season}
            onRetry={retry}
            onOpen={(id) =>
              router.push({ pathname: '/communities/[id]', params: { id } } as unknown as Href)
            }
          />
        )}
      </Animated.View>
    </BoardPage>
  );
}

// Each part tells loading, a read that failed and nothing to show yet apart.

function People({
  season,
  onPastSeasons,
  onRetry,
}: {
  season?: string;
  onPastSeasons: () => void;
  onRetry: () => void;
}) {
  const loaded = useSeasonPeople(season);
  if (loaded.status === 'ready' && loaded.data) {
    return (
      <>
        <SavedLine loaded={loaded} what="the leaderboard" />
        <PeopleBoard
          key={loaded.data.id}
          people={loaded.data}
          now={dataNow()}
          onPastSeasons={onPastSeasons}
        />
      </>
    );
  }
  if (loaded.status === 'loading') return <PeopleOutline />;
  return (
    <ScrollView contentContainerStyle={styles.message}>
      {loaded.status === 'ready' ? (
        <SignInFirst text="Sign in to see the leaderboard." />
      ) : (
        <ReadFailed onRetry={onRetry} />
      )}
    </ScrollView>
  );
}

type PartProps = { onOpen: (id: string) => void; onRetry: () => void };

function Communities({ season, onOpen, onRetry }: PartProps & { season?: string }) {
  const loaded = useCommunityBoard(season);
  if (loaded.status !== 'ready') {
    return (
      <Waiting
        failed={loaded.status === 'error'}
        outline={<CommunityBoardOutline />}
        onRetry={onRetry}
      />
    );
  }
  if (!loaded.data) return <SignInFirst text="Sign in to see the community board." />;
  if (loaded.data.rows.length === 0) return <NoCommunityBoard month={loaded.data.season} />;
  return (
    <>
      <SavedLine loaded={loaded} what="the leaderboard" />
      <CommunitiesBoard board={loaded.data} onOpen={onOpen} />
    </>
  );
}

function Challenges({ onOpen, onRetry }: PartProps) {
  const loaded = useSeasonChallenges();
  if (loaded.status !== 'ready') {
    return (
      <Waiting
        failed={loaded.status === 'error'}
        outline={<ChallengesOutline />}
        onRetry={onRetry}
      />
    );
  }
  if (!loaded.data) {
    return <SignInFirst text="Sign in to take part in this month's challenges." />;
  }
  return (
    <>
      <SavedLine loaded={loaded} what="your challenges" />
      <ChallengeList list={loaded.data} onOpen={onOpen} />
    </>
  );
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
  fill: {
    flex: 1,
    // Between the line for old data and the board.
    gap: space[4],
  },
  message: {
    flexGrow: 1,
    gap: space[4],
    paddingBottom: space[8],
  },
});

export default startsAfresh(LeaderboardScreen);
