// 11.6 The season is over. Full screen, outside the tabs: it opens by itself once on the first
// open after a month ends (SeasonResultOpener), and from Past seasons (11.5) after that. Close goes
// back; the button goes to the new season's board.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { FooterOutline } from '../../../components/outlines/parts';
import { SeasonResultOutline } from '../../../components/outlines/season';
import { BackBar, SeasonPage, Waiting } from '../../../components/season/parts';
import { SeasonResultView } from '../../../components/season/SeasonResultView';
import { Body, Button } from '../../../components/ui';
import { useSeasonResult } from '../../../data';

export default function SeasonResultScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useSeasonResult(id);
  const result = loaded.status === 'ready' ? loaded.data : null;

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/leaderboard' as Href);
  };
  const toBoard = () =>
    router.dismissTo({
      pathname: '/leaderboard',
      params: { show: 'people', at: String(Date.now()) },
    } as unknown as Href);

  return (
    <SeasonPage
      testID="season-result"
      bottomInset
      footer={
        result ? (
          <Button
            label={`See the ${result.nextMonth} season`}
            onPress={toBoard}
            testID="result-next"
          />
        ) : loaded.status === 'loading' ? (
          <FooterOutline name="your season" words={150} />
        ) : null
      }
    >
      <BackBar label="Close" close onPress={close} />
      {result ? (
        <SeasonResultView result={result} />
      ) : loaded.status === 'ready' ? (
        <Body color="textMuted">There is no result for this season.</Body>
      ) : (
        <Waiting failed={loaded.status === 'error'} outline={<SeasonResultOutline />} />
      )}
    </SeasonPage>
  );
}
