// Your settings for one community (12.9) and Leave: are you sure (12.10). A switch changes at
// once, with no Save. A follower sees Unfollow, with no check; an organiser cannot leave here.
import { Calendar, ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CommunitySettings } from '../../data';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Body, Button, CommunityMark, Heading, Icon, Text, ToggleRow } from '../ui';
import { AskSheet } from './parts';

export type CommunitySettingsActions = {
  onBack: () => void;
  onAlerts: (alerts: { events?: boolean; announcements?: boolean }) => void;
  onShowName: (show: boolean) => void;
  /** Leave (after the check) or Unfollow. */
  onLeave: () => void;
};

export function CommunitySettingsView({
  settings,
  leaving,
  onAskLeave,
  onStay,
  busy = false,
  whole = true,
  pushes = whole,
  error = null,
  ...act
}: {
  settings: CommunitySettings;
  /** The check of 12.10 is up. */
  leaving: boolean;
  onAskLeave: () => void;
  onStay: () => void;
  busy?: boolean;
  /** False: the name is one answer for every community. */
  whole?: boolean;
  /** False leaves out the alerts. */
  pushes?: boolean;
  /** Why the last change was refused. */
  error?: string | null;
} & CommunitySettingsActions) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { community, me } = settings;
  const follower = me.kind === 'follower';
  const still = settings.stillGoing[0];

  return (
    <View style={styles.screen} testID="community-settings">
      <ScreenScroll contentContainerStyle={[styles.content, { paddingTop: insets.top }]}>
        <BlockTop />
        <View style={styles.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Back to ${community.name}`}
            onPress={act.onBack}
            style={styles.topButton}
            testID="top-back"
          >
            <Icon icon={ChevronLeft} />
          </Pressable>
          <Text weight="semibold" numberOfLines={1} style={styles.flex}>
            {community.name}
          </Text>
        </View>
        <View style={[styles.body, { paddingHorizontal: gutter }]}>
          <View style={styles.head}>
            <CommunityMark name={community.name} size="card" />
            <View style={styles.flex}>
              <Heading accessibilityRole="header">Your settings</Heading>
              {whole ? (
                <Text variant="small" color="textMuted">
                  {`Only for ${community.name}`}
                </Text>
              ) : null}
            </View>
          </View>

          {pushes ? (
            <View style={styles.group}>
              <Heading level="section">Alerts</Heading>
              <View style={styles.card}>
                <ToggleRow
                  label="New events"
                  help="When a café confirms one"
                  value={me.alerts.events}
                  onValueChange={(events) => act.onAlerts({ events })}
                  divider
                  testID="alerts-events"
                />
                <ToggleRow
                  label="Announcements"
                  help="When an organiser posts"
                  value={me.alerts.announcements}
                  onValueChange={(announcements) => act.onAlerts({ announcements })}
                  testID="alerts-announcements"
                />
              </View>
            </View>
          ) : null}

          <View style={styles.group}>
            <Heading level="section">Your name</Heading>
            <View style={styles.card}>
              <ToggleRow
                label="Show my name"
                help="On the event page when you are going"
                value={me.showName}
                onValueChange={act.onShowName}
                testID="show-name"
              />
            </View>
            <Text variant="small" color="textMuted">
              {whole
                ? 'Off: you still count as going, and nobody sees that it is you. The organisers see your name only when an event needs their approval.'
                : 'Off: you still count as going, and nobody sees that it is you. This is one answer for every community.'}
            </Text>
          </View>
        </View>
      </ScreenScroll>

      <View
        style={[
          styles.action,
          { paddingHorizontal: gutter, paddingBottom: insets.bottom + space[4] },
        ]}
      >
        {error ? <ErrorLine text={error} testID="settings-error" /> : null}
        {me.organiser ? (
          <Text variant="small" color="textMuted" testID="organiser-leave">
            {`You organise ${community.name}, so you cannot leave it here. Message the Commotion team to hand it over.`}
          </Text>
        ) : me.kind === 'none' ? null : (
          <Button
            variant="destructive"
            label={follower ? `Unfollow ${community.name}` : `Leave ${community.name}`}
            disabled={busy}
            onPress={follower ? act.onLeave : onAskLeave}
            testID="leave"
          />
        )}
      </View>

      <AskSheet
        visible={leaving}
        title={`Leave ${community.name}?`}
        onClose={onStay}
        testID="leave-sheet"
      >
        <Body small>
          {`${pushes ? 'Alerts stop and you' : 'You'} no longer count as a member. You keep your punches, rewards and XP. You can join again at any time.`}
        </Body>
        {still ? (
          <View style={styles.still} testID="still-going">
            <Icon icon={Calendar} size="small" />
            <Text variant="small" style={styles.flex}>
              <Text variant="small" weight="semibold">
                {`You are still going to ${still.title}. `}
              </Text>
              Cancel on the event page if you are not.
            </Text>
          </View>
        ) : null}
        <Button
          variant="destructive"
          label="Leave"
          disabled={busy}
          onPress={act.onLeave}
          testID="leave-confirm"
        />
        <Button variant="secondary" label="Stay" onPress={onStay} testID="leave-stay" />
      </AskSheet>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingBottom: space[8],
  },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  topButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  body: {
    paddingTop: space[3],
    gap: space[6],
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  group: {
    gap: space[3],
  },
  card: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  action: {
    paddingTop: space[3],
    backgroundColor: colors.bg,
  },
  still: {
    padding: space[4],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
});
