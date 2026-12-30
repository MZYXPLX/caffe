import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { STAYS_WITH_YOU } from '../../lib/xpWords';
import { colors, space } from '../../theme';
import { styles as result } from '../friends/AddResult';
import { ASK_CIRCLE } from '../friends/AskFriend';
import { EDGE, styles as mine, usePrintWidth } from '../friends/FriendCodeView';
import { styles as list } from '../friends/FriendRow';
import { ROW_CIRCLE } from '../friends/parts';
import { styles as share } from '../friends/ShareView';
import { MessageScreen, RowsCard, styles as people } from '../people/parts';
import { NoticeBox } from '../states';
import { Heading } from '../ui';
import { styles as code } from '../ui/QrCode';
import { Block, ButtonPlace, IconPlace, Line, Outline, Round } from './parts';

/** Your friends (7.42): the rows. What stands above and below them is real. */
export const FriendsOutline = () => (
  <Outline name="your friends">
    {(['34%', '46%', '40%'] as const).map((width, i) => (
      <View key={width} style={[list.row, i > 0 ? list.divider : null]}>
        <View style={list.person}>
          <View style={list.side}>
            <Round size={ROW_CIRCLE} />
          </View>
          <View style={people.flex}>
            <Line width={width} />
          </View>
        </View>
        <View style={people.topIcon}>
          <IconPlace size="regular" />
        </View>
        <View style={list.more}>
          <View style={people.topIcon}>
            <IconPlace size="regular" />
          </View>
        </View>
      </View>
    ))}
  </Outline>
);

/** As the paper lies, in grey: it turns white with the code on it. */
const paper = { backgroundColor: colors.surface, transform: [{ rotate: '-2deg' }] } as const;

/** The print of your friend code, and its time. What is said around it is real. */
export function FriendCodeOutline() {
  const width = usePrintWidth();
  return (
    <Outline name="your friend code" style={[mine.stage, { width }]}>
      <View style={[mine.print, paper]}>
        <Block width={width - 2 * EDGE} height={width - 2 * EDGE} />
        <View style={mine.me}>
          <Round size={48} />
          <Line variant="code" width={84} />
        </View>
      </View>
      <View style={[code.timer, code.slim]}>
        <View style={[code.track, code.slimTrack]} />
        <View style={code.timerRow}>
          <Line variant="small" width={84} />
          <Line variant="small" width={32} />
        </View>
      </View>
    </Outline>
  );
}

/** Whose code a link has, before it is known; without `asks`, what came of a scanned one. */
export const AddFriendOutline = ({ asks = true }: { asks?: boolean }) => (
  <Outline name="your friend" style={people.middle}>
    {asks ? (
      <Round size={ASK_CIRCLE} />
    ) : (
      <View style={people.tile}>
        <IconPlace size="tile" />
      </View>
    )}
    <Line variant="cafeName" width="82%" large={2} />
    <Line width="90%" lines={2} large={3} />
  </Outline>
);

/** The same as a whole screen, while a scanned or opened code is on its way to the server. */
export const AddingFriend = ({ top, asks = false }: { top: ReactNode; asks?: boolean }) => (
  <MessageScreen
    testID="friend-adding"
    top={top}
    bottom={
      <Outline name="your friend" quiet hold style={result.actions}>
        <ButtonPlace words={112} />
        <ButtonPlace kind="secondary" words={136} />
      </Outline>
    }
  >
    <AddFriendOutline asks={asks} />
  </MessageScreen>
);

/** Sharing an order's punches: the order, and who can get them. */
export const ShareOutline = () => (
  <Outline name="your order" style={{ gap: space[4] }}>
    <View style={share.words}>
      <Line variant="cafeName" lines={2} />
      <Line variant="small" lines={2} large={3} />
    </View>
    <NoticeBox icon={Check} strong="Only punches move." text={STAYS_WITH_YOU} />
    <View style={share.group}>
      <View style={share.head}>
        <Heading level="section">Who gets them</Heading>
        <Line variant="small" width={40} />
      </View>
      <RowsCard>
        {(['34%', '46%', '40%'] as const).map((width, i) => (
          <View key={width} style={i > 0 ? share.divider : null}>
            <View style={share.friend}>
              <Round size={40} />
              <View style={share.flex}>
                <Line width={width} />
              </View>
              <View style={share.box} />
            </View>
          </View>
        ))}
      </RowsCard>
    </View>
    <View style={share.confirm}>
      <ButtonPlace words={116} />
    </View>
  </Outline>
);
