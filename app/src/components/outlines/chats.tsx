import { View } from 'react-native';

import { styles as list } from '../../app/chats';
import { space } from '../../theme';
import { styles as row } from '../chats/MessageRow';
import { ROW_CIRCLE } from '../friends/parts';
import { Block, Line, Outline, Round } from './parts';

/** All chats: the rows, and the switch under them, which waits for its answer too. */
export const ChatsOutline = () => (
  <Outline name="your messages">
    {(['34%', '52%', '40%'] as const).map((width, i) => (
      <View key={width} style={[list.row, i > 0 ? list.divider : null]}>
        <View style={list.side}>
          <Round size={ROW_CIRCLE} />
        </View>
        <View style={list.words}>
          <Line width={width} />
          <Line variant="small" width="80%" />
        </View>
      </View>
    ))}
    <View style={list.showRead} />
  </Outline>
);

const BUBBLES = [
  { mine: false, width: '64%', lines: 1 },
  { mine: false, width: '78%', lines: 2 },
  { mine: true, width: '56%', lines: 1 },
  { mine: false, width: '70%', lines: 1 },
  { mine: true, width: '74%', lines: 2 },
  { mine: false, width: '48%', lines: 1 },
] as const;

/** One chat: messages on both sides, the newest at the foot. */
export const ChatOutline = () => (
  <Outline name="the chat" fill style={{ justifyContent: 'flex-end', paddingBottom: space[4] }}>
    {BUBBLES.map(({ mine, width, lines }) => (
      <View key={width} style={[row.row, mine ? row.mine : null]}>
        <View style={[row.bubble, mine ? row.own : null, { width }]}>
          <Line lines={lines} on={mine ? 'inner' : 'surface'} />
        </View>
        <Line variant="label" width={56} />
      </View>
    ))}
    <Block height={56} />
  </Outline>
);
