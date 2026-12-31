// Notifications (7.8): the last 30 days, Today first. A row shows who or where it is about, what happened
// and when, a white dot marks the ones not read, and a tap opens the screen it is about. Pink is for
// punches and rewards only.
import { useRouter, type Href } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { isChat, NoticeMark } from '../components/account/NoticeMark';
import { groupNotices, noticeLook, noticeTime } from '../components/account/notices';
import { openNotice } from '../components/account/openNotice';
import { ReadState } from '../components/account/parts';
import { FormScreen } from '../components/FormScreen';
import { NotificationsOutline } from '../components/outlines/account';
import { SignInGate } from '../components/SignInGate';
import { Button, EmptyState, Heading, NotificationRow, Text } from '../components/ui';
import {
  accountData,
  dataNow,
  useNoticeChats,
  useNotices,
  useNoticeSubjects,
  type Notice,
} from '../data';
import { useAuth } from '../lib/auth';

export default function NotificationsScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { loaded, retry } = useNotices();
  const chats = useNoticeChats();
  const sent = status === 'signedIn' && loaded.status === 'ready' ? loaded.data : null;
  // Newest first, as the server's own.
  const notices = useMemo(
    () => sent && [...chats.rows, ...sent].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    [sent, chats.rows],
  );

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
            onPress={() => {
              chats.clear();
              void accountData().markAllNoticesRead();
            }}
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
        ) : notices === null ? (
          <EmptyState
            icon={Bell}
            title="Not ready yet"
            body="Notifications are not connected yet. Your punches and rewards are in your wallet."
            testID="notifications-unavailable"
          />
        ) : notices.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="Nothing new"
            body="Punches, rewards and events show up here."
            testID="notifications-empty"
          />
        ) : (
          <NoticeList notices={notices} />
        )}
      </SignInGate>
    </FormScreen>
  );
}

/** Pink words: how far the card is, and what the free drink is. A café that has a card now is news. */
const PINK = new Set<Notice['kind']>([
  'punches',
  'reward_ready',
  'reward_ending',
  'reward_used',
  'visit_undone',
]);

function NoticeList({ notices }: { notices: Notice[] }) {
  const router = useRouter();
  const subjectOf = useNoticeSubjects(notices);
  const now = dataNow();
  const open = (notice: Notice) => {
    // A chat is read by opening it.
    if (!notice.read && !isChat(notice)) void accountData().markNoticeRead(notice.id);
    openNotice(router, notice);
  };
  return groupNotices(notices, now).map((group) => (
    <View key={group.label}>
      <Text variant="label" weight="semibold" color="textMuted" accessibilityRole="header">
        {group.label}
      </Text>
      <View>
        {group.items.map((notice, i) => {
          const subject = subjectOf(notice);
          return (
            <NotificationRow
              key={notice.id}
              {...noticeLook(notice.kind)}
              mark={
                subject === null && !isChat(notice) ? undefined : (
                  <NoticeMark notice={notice} subject={subject ?? undefined} />
                )
              }
              title={notice.title}
              body={notice.body}
              pink={PINK.has(notice.kind)}
              time={noticeTime(notice.at, now)}
              unread={!notice.read}
              divider={i > 0}
              onPress={() => open(notice)}
              testID={`notice-${notice.id}`}
            />
          );
        })}
      </View>
    </View>
  ));
}

export const styles = StyleSheet.create({
  unseen: {
    opacity: 0,
  },
});
