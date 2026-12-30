// The picture at the left of a notice (7.8): a person's picture or letter, a café's building, a community's
// mark. The words beside it say who it is, so a screen reader passes over it.
import { View } from 'react-native';

import type { ChatNotice, Notice, NoticeSubject } from '../../data';
import { ChatCircle, GroupCircle } from '../chats/parts';
import { PersonCircle, ROW_CIRCLE } from '../friends/parts';
import { CafeIcon, CommunityMark, NOTICE_MARK } from '../ui';

const NOBODY: never[] = [];

export const isChat = (notice: Notice | ChatNotice): notice is ChatNotice => 'chat' in notice;

/** The sign on the building is pink where the notice is about a card there. */
const onCard = ({ target }: Notice) => target?.screen === 'card' || target?.screen === 'reward';

export function NoticeMark({
  notice,
  subject,
}: {
  notice: Notice | ChatNotice;
  subject: NoticeSubject | undefined;
}) {
  if (isChat(notice)) {
    return notice.chat.kind === 'group' ? (
      <GroupCircle people={NOBODY} />
    ) : (
      <ChatCircle person={notice.chat.person} size={ROW_CIRCLE} />
    );
  }
  switch (subject?.kind) {
    case 'person':
      return (
        <PersonCircle
          person={{ initials: subject.initial, photo: subject.picture }}
          size={ROW_CIRCLE}
        />
      );
    case 'cafe':
      return (
        <CafeIcon
          cafe={subject.cafe}
          width={NOTICE_MARK}
          tone={onCard(notice) ? 'pink' : 'white'}
          rewardReady={notice.kind === 'reward_ready'}
        />
      );
    case 'community':
      return (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <CommunityMark id={subject.community.id} name={subject.community.name} size="card" />
        </View>
      );
    // Being looked up: the row keeps its room.
    default:
      return <View />;
  }
}
