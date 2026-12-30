// Notifications (7.8): the last 30 days, Today first. The icon takes the colour of its subject, a
// white dot marks the ones not read, and a row opens the screen it is about.
import { useRouter, type Href } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { groupNotices, noticeLook, noticeTime } from '../components/account/notices';
import { openNotice } from '../components/account/openNotice';
import { ReadState } from '../components/account/parts';
import { FormScreen } from '../components/FormScreen';
import { NotificationsOutline } from '../components/outlines/account';
import { SignInGate } from '../components/SignInGate';
import { Button, EmptyState, Heading, NotificationRow, Text } from '../components/ui';
import { accountData, dataNow, useNotices, type Notice } from '../data';
import { useAuth } from '../lib/auth';
import { space } from '../theme';

export default function NotificationsScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { loaded, retry } = useNotices();
  const notices = status === 'signedIn' && loaded.status === 'ready' ? loaded.data : null;

  return (
    <FormScreen
      testID="notifications"
      street
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
      action={
        notices?.some((notice) => !notice.read) ? (
          <Button
            variant="quiet"
            label="Mark all as read"
            onPress={() => void accountData().markAllNoticesRead()}
            testID="mark-all-read"
          />
        ) : loaded.status === 'loading' ? (
          // Keeps its room: with large text it makes the bar taller.
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.unseen}
          >
            <Button variant="quiet" label="Mark all as read" onPress={() => {}} />
          </View>
        ) : null
      }
    >
      <Heading accessibilityRole="header">Notifications</Heading>
      <SignInGate
        title="Sign in to see your notifications"
        next="/notifications"
        outline={<NotificationsOutline />}
      >
        {loaded.status !== 'ready' ? (
          <ReadState status={loaded.status} outline={<NotificationsOutline />} onRetry={retry} />
        ) : loaded.data === null ? (
          <EmptyState
            icon={Bell}
            title="Not ready yet"
            body="Notifications are not connected yet. Your punches and rewards are in your wallet."
            testID="notifications-unavailable"
          />
        ) : loaded.data.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="Nothing new"
            body="Punches, rewards and events show up here."
            testID="notifications-empty"
          />
        ) : (
          <NoticeList notices={loaded.data} />
        )}
      </SignInGate>
    </FormScreen>
  );
}

function NoticeList({ notices }: { notices: Notice[] }) {
  const router = useRouter();
  const now = dataNow();
  const open = (notice: Notice) => {
    if (!notice.read) void accountData().markNoticeRead(notice.id);
    openNotice(router, notice.target);
  };
  return groupNotices(notices, now).map((group) => (
    <View key={group.label} style={styles.group}>
      <Text variant="label" weight="semibold" color="textMuted" accessibilityRole="header">
        {group.label}
      </Text>
      {group.items.map((notice) => (
        <NotificationRow
          key={notice.id}
          {...noticeLook(notice.kind)}
          title={notice.title}
          body={notice.body}
          picture={notice.picture}
          time={noticeTime(notice.at, now)}
          unread={!notice.read}
          onPress={() => open(notice)}
          testID={`notice-${notice.id}`}
        />
      ))}
    </View>
  ));
}

export const styles = StyleSheet.create({
  unseen: {
    opacity: 0,
  },
  group: {
    gap: space[2],
  },
});
