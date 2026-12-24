// The small night scene at the top of an event's card (12.6): the host café in focus, with the
// community's mark floating over it as on the map. Decorative: the rows under it say everything.
import { StyleSheet, View } from 'react-native';

import type { CafeLook, CafeTone } from '../../lib/cafeIcon';
import { cafeIconHeight } from '../../lib/cafeIcon';
import { colors, communityMarkSize } from '../../theme';
import { sheetMap } from '../map/streets/sheetMap';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { CafeIcon, CommunityMark } from '../ui';

const ICON = 96;
export const HEIGHT = 172;
const STEM = 14;
/** Board 3.11's streets are drawn 390 wide with the café in focus standing here. */
const BOARD = { width: 390, height: 576, ground: { x: 147, y: 242 } };

/** Where the café stands in it, for the drawing and for its outline. */
export const eventIconAt = (width: number) => ({
  width: ICON,
  left: (width - ICON) / 2,
  top: HEIGHT - cafeIconHeight(ICON) - 6,
});

export function EventScene({
  cafe,
  community,
  communityId,
  tone,
  closed = false,
  width,
}: {
  cafe: { id: string; name: string; look?: CafeLook | null };
  community: string;
  communityId: string;
  tone: CafeTone;
  closed?: boolean;
  width: number;
}) {
  // Drawn wider than the card so the streets reach both edges around the café.
  const drawn = width * 1.5;
  const scale = drawn / BOARD.width;
  const iconHeight = cafeIconHeight(ICON);
  const { left: iconLeft, top: iconTop } = eventIconAt(width);
  const mark = communityMarkSize.map;
  const markTop = Math.max(8, iconTop - mark - STEM + 12);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.scene, { width, height: HEIGHT }]}
      testID="event-scene"
    >
      <View
        style={{
          position: 'absolute',
          // Put the board's focus spot under the café.
          left: width / 2 - BOARD.ground.x * scale,
          top: iconTop + iconHeight * 0.75 - BOARD.ground.y * scale,
        }}
      >
        <StreetCanvasLoader scene={sheetMap} width={drawn} height={BOARD.height * scale} />
      </View>
      <CafeIcon
        cafe={cafe}
        tone={tone}
        closed={closed}
        focused
        width={ICON}
        style={{ position: 'absolute', left: iconLeft, top: iconTop }}
      />
      <View style={[styles.stem, { left: width / 2, top: markTop + mark, height: STEM }]} />
      <View style={{ position: 'absolute', left: (width - mark) / 2, top: markTop }}>
        <CommunityMark id={communityId} name={community} size="map" event="today" />
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  scene: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  stem: {
    position: 'absolute',
    width: 1,
    backgroundColor: colors.text,
  },
});
