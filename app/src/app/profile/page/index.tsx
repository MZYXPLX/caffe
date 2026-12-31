// Your page (7.22), as others see it, with the parts only you see: your friends, what is left to add
// (7.27), the empty frames and your nearest reward. Edit changes it, the gear leads to Settings.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Pencil, Settings } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { ErrorLine } from '../../../components/ErrorLine';
import { YourPageOutline } from '../../../components/outlines/people';
import { useMeetingGate } from '../../../components/people/MeetingGate';
import {
  FriendsRow,
  NearestReward,
  ToAdd,
  useNearestReward,
} from '../../../components/people/OwnPageParts';
import { PeopleScreen, PeopleTop, TopIcon } from '../../../components/people/parts';
import { PersonPageView, useTickLine } from '../../../components/people/PersonPageView';
import { SignInGate } from '../../../components/SignInGate';
import { ReadFailed, SavedLine } from '../../../components/states';
import { Icon, Text } from '../../../components/ui';
import { peopleData, useOwnPage } from '../../../data';
import { useAuth } from '../../../lib/auth';
import { CHANGE_PICTURE } from '../../../lib/verify/gate';
import { space, tapTarget } from '../../../theme';

export default function YourPageScreen() {
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home' as Href));
  const tick = useTickLine();
  const { status } = useAuth();
  return (
    <PeopleScreen
      testID="your-page"
      streets={false}
      gap={space[2]}
      onTouch={tick.onTouch}
      top={
        <PeopleTop
          onBack={back}
          right={
            <>
              {status === 'signedOut' ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit your page"
                  onPress={() => router.push('/profile/page/edit' as Href)}
                  style={styles.edit}
                  testID="your-page-edit"
                >
                  <Icon icon={Pencil} size="alert" />
                  <Text weight="semibold">Edit</Text>
                </Pressable>
              )}
              <TopIcon
                icon={Settings}
                label="Settings"
                onPress={() => router.push('/profile' as Href)}
                testID="your-page-settings"
              />
            </>
          }
        />
      }
    >
      <SignInGate
        title="Sign in to see your page"
        next="/profile/page"
        outline={<YourPageOutline />}
      >
        <YourPage tick={tick} />
      </SignInGate>
    </PeopleScreen>
  );
}

function YourPage({ tick }: { tick: ReturnType<typeof useTickLine> }) {
  const router = useRouter();
  const loaded = useOwnPage();
  const nearest = useNearestReward();
  // Boards: the two sheets that come before a first hangout (7.28, D117).
  const { ask } = useLocalSearchParams<{ ask?: 'nudge' | 'terms' }>();
  const gate = useMeetingGate(ask ?? null);

  if (loaded.status === 'loading') return <YourPageOutline />;
  const page = loaded.status === 'ready' && loaded.data?.state === 'open' ? loaded.data : null;
  if (!page) return <ReadFailed needs="Your page needs" />;

  const showCommunity = async () => {
    const mine = await peopleData()
      .myPage()
      .catch(() => null);
    const [first] = mine?.communities ?? [];
    router.push((first ? `/communities/${first.id}/settings` : '/communities') as Href);
  };
  return (
    <>
      <SavedLine loaded={loaded} what="your page" />
      {gate.error ? <ErrorLine text={gate.error} /> : null}
      <PersonPageView
        page={page}
        tick={tick}
        onCommunity={(id) => router.push(`/communities/${id}` as Href)}
        own={{
          underName: (
            <>
              <FriendsRow />
              <ToAdd
                page={page}
                onPicture={() => router.push(CHANGE_PICTURE)}
                onPrompt={() => router.push('/profile/page/prompt?from=page' as Href)}
                onCommunity={() => void showCommunity()}
              />
            </>
          ),
          foot: nearest ? <NearestReward card={nearest} /> : null,
          onAdd: (pile) => gate.addPhoto('page', pile),
        }}
      />
      {gate.sheets}
    </>
  );
}

export const styles = StyleSheet.create({
  edit: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
});
