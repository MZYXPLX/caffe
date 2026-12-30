// Write an announcement (13.3) and Announcement posted (13.4). Up to 300 characters, a link to one
// event if wanted, and who it goes to. One a day; messages about a changed or cancelled event do
// not count. It stays on the page; deleting takes it off, but a push already sent stays sent.
// Such a message can go out when the day's announcement is used: linking its event opens the button.
// `pushes` is false on real data for now: nothing then says that one goes out.
import { Bell, Link2, Megaphone, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { OrganiserEvent, OrganiserView } from '../../data';
import { clock } from '../../lib/dates';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { AskSheet, ScreenTop } from '../communities/parts';
import { BlockTop } from '../map/BlockTop';
import { Button, CommunityMark, Heading, Icon, Text } from '../ui';
import { hostName, shortDay } from './copy';
import { Field, Input, LeaveSheet, Notice, OrganiserScreen, Radio } from './parts';
import { useWhereWarning } from './WhereWarning';

export const ANNOUNCEMENT_MAX = 300;

/** "Goes to 86 members and 41 followers who have alerts on. It also stays on your page." */
export function reachText(reach: OrganiserView['reach'], pushes = true): string {
  const members = `${reach.members} ${reach.members === 1 ? 'member' : 'members'}`;
  if (!pushes) return `It stays on your page, where your ${members} can read it.`;
  const followers = `${reach.followers} ${reach.followers === 1 ? 'follower' : 'followers'}`;
  return `Goes to ${members} and ${followers} who have alerts on. It also stays on your page.`;
}

/** When the next announcement may go out: "tomorrow", or a day. */
export function againText(at: string, now: number): string {
  const next = new Date(at);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const sameDay = next.toDateString() === tomorrow.toDateString();
  const isMidnight = next.getHours() === 0 && next.getMinutes() === 0;
  return sameDay
    ? `You can post again tomorrow${isMidnight ? '' : ` from ${clock(next)}`}`
    : `You can post again on ${shortDay(at)}`;
}

export function WriteAnnouncementView({
  view,
  now,
  draft,
  eventId,
  posting,
  error,
  pushes = true,
  onClose,
  onPost,
}: {
  view: OrganiserView;
  now: number;
  draft: string;
  eventId: string | null;
  posting: boolean;
  error: string | null;
  pushes?: boolean;
  onClose: () => void;
  /** `counts` is false for a message about a changed or cancelled event. */
  onPost: (text: string, eventId: string | null, counts: boolean) => void;
}) {
  const [text, setText] = useState(draft);
  const [linked, setLinked] = useState<string | null>(eventId);
  const [picking, setPicking] = useState(false);
  const where = useWhereWarning(view.community.id, view.community.name);
  const [leaving, setLeaving] = useState(false);
  const due = (id: string | null) => view.messagesDue?.some((m) => m.eventId === id) ?? false;
  const used = view.nextAnnouncementAt !== null;
  // Once the day's announcement is used, only an event with a message due is worth linking.
  const linkable: OrganiserEvent[] = view.events.filter(
    (e) =>
      due(e.id) ||
      (e.state === 'confirmed' && Date.parse(e.endsAt) > now && !(used && view.messagesDue)),
  );
  const event = view.events.find((e) => e.id === linked) ?? null;
  const blocked = used && !due(linked);
  const ready = !blocked && text.trim().length > 0 && !posting;
  const close = () => (text.trim() && text !== draft ? setLeaving(true) : onClose());

  return (
    <OrganiserScreen
      testID="write-announcement"
      top={{ onBack: close, close: true, title: 'Announcement' }}
      bottom={
        <>
          {error ? (
            <Text variant="small" color="danger" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label={blocked ? againText(view.nextAnnouncementAt!, now) : 'Post announcement'}
            disabled={!ready}
            onPress={() =>
              void where.check({ message: text }, linked ? { eventId: linked } : {}, () =>
                onPost(text.trim(), linked, !due(linked)),
              )
            }
            testID="announce-post"
          />
        </>
      }
    >
      <Heading accessibilityRole="header">Tell your community</Heading>
      <Field label="Message" right={`${text.length} of ${ANNOUNCEMENT_MAX}`}>
        <Input
          value={text}
          onChange={setText}
          label="Message"
          max={ANNOUNCEMENT_MAX}
          lines={6}
          testID="announce-text"
        />
      </Field>

      {event ? (
        <View style={styles.linked} testID="announce-event">
          <CommunityMark id={view.community.id} name={view.community.name} size="list" />
          <View style={styles.flex}>
            <Text>{event.title}</Text>
            <Text variant="label" color="textMuted">
              Links to this event
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove the event link"
            onPress={() => setLinked(null)}
            style={styles.remove}
            testID="announce-unlink"
          >
            <Icon icon={X} size="inline" color="textMuted" />
          </Pressable>
        </View>
      ) : linkable.length > 0 ? (
        <Button
          label="Link to an event"
          variant="secondary"
          icon={Link2}
          onPress={() => setPicking(true)}
          testID="announce-link"
        />
      ) : null}

      <Notice icon={pushes ? Bell : Megaphone}>{reachText(view.reach, pushes)}</Notice>
      {blocked ? (
        <Text variant="small" color="textMuted" testID="announce-one-a-day">
          One announcement a day, and you posted today. Messages about a changed or cancelled event
          do not count.
        </Text>
      ) : null}

      <AskSheet
        visible={picking}
        title="Link to an event"
        onClose={() => setPicking(false)}
        testID="announce-pick"
      >
        {linkable.map((e, i) => (
          <Pressable
            key={e.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: e.id === linked }}
            accessibilityLabel={`${e.title}, ${shortDay(e.startsAt)}`}
            onPress={() => {
              setLinked(e.id);
              setPicking(false);
            }}
            style={[styles.choice, i > 0 ? styles.divider : null]}
            testID={`announce-pick-${e.id}`}
          >
            <View style={styles.flex}>
              <Text>{e.title}</Text>
              <Text variant="label" color="textMuted">
                {`${shortDay(e.startsAt)} · ${hostName(e)}${e.state === 'cancelled' ? ' · Cancelled' : ''}`}
              </Text>
            </View>
            <Radio on={e.id === linked} />
          </Pressable>
        ))}
      </AskSheet>
      {where.sheet}
      <LeaveSheet
        visible={leaving}
        title="Leave without posting?"
        body="What you wrote will be lost."
        onKeep={() => setLeaving(false)}
        onLeave={() => {
          setLeaving(false);
          onClose();
        }}
      />
    </OrganiserScreen>
  );
}

export function AnnouncementPostedView({
  deleting,
  deleted,
  error,
  pushes = true,
  counts = true,
  onClose,
  onSeePage,
  onDelete,
}: {
  deleting: boolean;
  deleted: boolean;
  error: string | null;
  pushes?: boolean;
  /** Whether it was the day's announcement. */
  counts?: boolean;
  onClose: () => void;
  onSeePage: () => void;
  onDelete: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const [asking, setAsking] = useState(false);
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="announcement-posted">
      <BlockTop />
      <ScreenTop onBack={onClose} close />
      <View style={[styles.centre, pad]}>
        <View style={styles.tile}>
          <Icon icon={Megaphone} />
        </View>
        <Heading level="cafeName" accessibilityRole="header" style={styles.centred}>
          {deleted ? 'Announcement deleted' : 'Announcement posted'}
        </Heading>
        <Text color="textMuted" style={styles.centred}>
          {deleted
            ? pushes
              ? 'It is off your page. The push already went out and cannot be called back.'
              : 'It is off your page.'
            : pushes
              ? 'It is at the top of your page and on its way to your members and followers.'
              : 'It is on your page now.'}
        </Text>
      </View>
      <View style={[styles.actions, pad, { paddingBottom: insets.bottom + space[4] }]}>
        {error ? (
          <Text variant="small" color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button label="See it on the page" onPress={onSeePage} testID="posted-see" />
        {deleted ? null : (
          <Button
            label="Delete announcement"
            variant="secondary"
            onPress={() => setAsking(true)}
            testID="posted-delete"
          />
        )}
      </View>
      <AskSheet
        visible={asking}
        title="Delete this announcement?"
        onClose={() => setAsking(false)}
        testID="delete-sheet"
      >
        <Text color="textMuted">
          {pushes
            ? 'It comes off your page. The push already went out and cannot be called back.'
            : counts
              ? 'It comes off your page. It still counts as your announcement for today.'
              : 'It comes off your page.'}
        </Text>
        <Button
          label="Delete announcement"
          variant="destructive"
          disabled={deleting}
          onPress={() => {
            setAsking(false);
            onDelete();
          }}
          testID="delete-confirm"
        />
        <Button label="Keep it" variant="secondary" onPress={() => setAsking(false)} />
      </AskSheet>
    </View>
  );
}

const TILE = 72;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  linked: {
    paddingLeft: space[4],
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  remove: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choice: {
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
  },
  centred: {
    textAlign: 'center',
  },
  tile: {
    width: TILE,
    height: TILE,
    marginBottom: space[3],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  actions: {
    gap: space[3],
  },
});
