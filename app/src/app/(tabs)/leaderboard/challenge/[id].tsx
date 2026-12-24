// 11.4 One challenge. "Show these cafés on the map" opens Explore with the nearest café that
// counts at the front (5.1); a café opens Explore with that café at the front.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { FooterOutline } from '../../../../components/outlines/parts';
import { ChallengeOutline } from '../../../../components/outlines/season';
import { ChallengeView } from '../../../../components/season/ChallengeView';
import { BackBar, SeasonPage, Waiting } from '../../../../components/season/parts';
import { useSwipeBack } from '../../../../components/SwipeBack';
import { Body, Button } from '../../../../components/ui';
import { dataNow, useChallenge } from '../../../../data';

export default function ChallengeScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const loaded = useChallenge(id);
  const detail = loaded.status === 'ready' ? loaded.data : null;

  const back = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({
          pathname: '/leaderboard',
          params: { show: 'challenges' },
        } as unknown as Href);
  useSwipeBack(back);
  // Explore brings the café to the front (N2's map, `focus`). A fresh `at` starts the map afresh,
  // so a second tap brings the café back even after the map was scrolled. A café too far for the
  // map opens its page instead.
  const onMap = (cafeId: string) =>
    router.navigate({
      pathname: '/explore',
      params: { focus: cafeId, at: String(Date.now()) },
    } as unknown as Href);
  const openCafe = (cafeId: string) =>
    detail?.cafes.find((c) => c.cafe.id === cafeId)?.onMap
      ? onMap(cafeId)
      : router.push({ pathname: '/explore/cafe/[id]', params: { id: cafeId } } as unknown as Href);
  const first = detail?.cafes.find((c) => c.onMap);

  return (
    <SeasonPage
      testID="challenge"
      footer={
        first ? (
          <Button
            label="Show these cafés on the map"
            onPress={() => onMap(first.cafe.id)}
            testID="challenge-map"
          />
        ) : loaded.status === 'loading' ? (
          <FooterOutline name="the challenge" words={208} />
        ) : undefined
      }
    >
      <BackBar label="Challenges" onPress={back} />
      {detail ? (
        <ChallengeView detail={detail} now={dataNow()} onCafe={openCafe} />
      ) : loaded.status === 'ready' ? (
        <Body color="textMuted">This challenge is not running this season.</Body>
      ) : (
        <Waiting failed={loaded.status === 'error'} outline={<ChallengeOutline />} />
      )}
    </SeasonPage>
  );
}
