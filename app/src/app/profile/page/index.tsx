// Your page, as others see it (7.22), with what is left to add to it (7.27).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  ChevronRight,
  Image as ImageIcon,
  MessageSquare,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../../components/ErrorLine';
import { YourPageOutline } from '../../../components/outlines/people';
import { useMeetingGate } from '../../../components/people/MeetingGate';
import { PeopleScreen, RowsCard } from '../../../components/people/parts';
import { PersonPageView, useTickLine } from '../../../components/people/PersonPageView';
import { SignInGate } from '../../../components/SignInGate';
import { ReadFailed, SavedLine } from '../../../components/states';
import { Icon, PressableScale, Text } from '../../../components/ui';
import { peopleData, useOwnPage, type OpenPage } from '../../../data';
import { borderWidth, colors, radii, space, tapTarget } from '../../../theme';

export default function YourPageScreen() {
  const router = useRouter();
  const done = () => router.dismissTo('/profile' as Href);
  const edit = () => router.push('/profile/page/edit' as Href);
  const tick = useTickLine();
  return (
    <PeopleScreen
      testID="your-page"
      onTouch={tick.onTouch}
      top={
        <View style={styles.top}>
          <TopWord label="Done" onPress={done} testID="your-page-done" />
          <Text weight="semibold" accessibilityRole="header" style={styles.title}>
            Your page
          </Text>
          <TopWord label="Edit" onPress={edit} testID="your-page-edit" />
        </View>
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
    <View style={styles.page}>
      <Text variant="small" color="textMuted" style={styles.line}>
        This is what people see. The shared line depends on who is looking.
      </Text>
      <SavedLine loaded={loaded} what="your page" />
      {gate.error ? <ErrorLine text={gate.error} /> : null}
      <PersonPageView
        page={page}
        tick={tick}
        onCommunity={(id) => router.push(`/communities/${id}` as Href)}
        afterPhoto={
          <ToAdd
            page={page}
            onPhoto={() => gate.addPhoto('page')}
            onPrompt={() => router.push('/profile/page/prompt?from=page' as Href)}
            onCommunity={() => void showCommunity()}
          />
        }
      />
      {gate.sheets}
    </View>
  );
}

/** The rows of 7.27: each goes once it is done, and nobody else sees them. */
function ToAdd({
  page,
  onPhoto,
  onPrompt,
  onCommunity,
}: {
  page: OpenPage;
  onPhoto: () => void;
  onPrompt: () => void;
  onCommunity: () => void;
}) {
  const rows: { icon: LucideIcon; label: string; note: string; go: () => void; id: string }[] = [
    ...(page.photos.length
      ? []
      : [
          {
            icon: ImageIcon,
            label: 'Add a photo',
            note: 'So people can recognise you',
            go: onPhoto,
            id: 'to-add-photo',
          },
        ]),
    ...(page.prompts.length
      ? []
      : [
          {
            icon: MessageSquare,
            label: 'Answer a prompt',
            note: 'A line in your own words',
            go: onPrompt,
            id: 'to-add-prompt',
          },
        ]),
    ...(page.communities.length
      ? []
      : [
          {
            icon: Users,
            label: 'Show a community',
            note: 'Turn your name on in a community you joined',
            go: onCommunity,
            id: 'to-add-community',
          },
        ]),
  ];
  if (rows.length === 0) return null;
  return (
    <RowsCard accessibilityLabel="Add to your page">
      {rows.map(({ icon, label, note, go, id }, i) => (
        <PressableScale
          key={id}
          accessibilityRole="button"
          accessibilityLabel={`${label}. ${note}`}
          onPress={go}
          style={[styles.row, i > 0 ? styles.divider : null]}
          testID={id}
        >
          <View style={styles.tile}>
            <Icon icon={icon} size="alert" />
          </View>
          <View style={styles.flex}>
            <Text weight="semibold">{label}</Text>
            <Text variant="label" color="textMuted">
              {note}
            </Text>
          </View>
          <Icon icon={ChevronRight} size="inline" color="textMuted" />
        </PressableScale>
      ))}
    </RowsCard>
  );
}

function TopWord({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.word}
      testID={testID}
    >
      <Text weight="semibold">{label}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { flexShrink: 1, textAlign: 'center' },
  word: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  page: { gap: space[4] },
  line: { marginTop: -space[2] },
  row: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: radii.iconTile,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
