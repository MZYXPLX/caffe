// 11.5 Past seasons. A month opens its result (11.6); its own switch goes back to the board or
// the challenges.
import { useRouter, type Href } from 'expo-router';

import { PastSeasonsOutline } from '../../../components/outlines/season';
import { SeasonPage, SeasonTopBar, Waiting } from '../../../components/season/parts';
import {
  PastSeasonsTop,
  PastSeasonsView,
  type PastLink,
} from '../../../components/season/PastSeasonsView';
import { Body } from '../../../components/ui';
import { usePastSeasons } from '../../../data';

export default function PastSeasonsScreen() {
  const router = useRouter();
  const loaded = usePastSeasons();
  const past = loaded.status === 'ready' ? loaded.data : null;

  const link = (to: PastLink) =>
    router.dismissTo({
      pathname: '/leaderboard',
      params: { show: to === 'leaderboard' ? 'people' : 'challenges', at: String(Date.now()) },
    } as unknown as Href);

  return (
    <SeasonPage testID="past-seasons">
      <SeasonTopBar onNotifications={() => router.push('/notifications' as Href)} />
      {past ? (
        <PastSeasonsView
          past={past}
          onLink={link}
          onSeason={(id) => router.push(`/leaderboard/result/${id}` as Href)}
        />
      ) : loaded.status === 'ready' ? (
        <Body color="textMuted">Sign in to see your past seasons.</Body>
      ) : (
        <>
          <PastSeasonsTop onLink={link} />
          <Waiting failed={loaded.status === 'error'} outline={<PastSeasonsOutline />} />
        </>
      )}
    </SeasonPage>
  );
}
