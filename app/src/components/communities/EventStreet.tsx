// An event drawn on the night street, as on the Explore map: the host café in its light with the
// community's mark over it (12.1, 12.23, 13.16, 13.17). Somebody who may not know the café gets the street
// alone with the mark on it (12.22, 12.26): it is the same street for every café, so it gives nothing away.
// Decorative: the words beside it say it all.
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { cafeIconHeight, type CafeTone } from '../../lib/cafeIcon';
import { colors, communityMarkSize, opacity } from '../../theme';
import { CafeOnGround } from '../cafe/CafeHero';
import { Appears, type SceneCafe } from '../home/HomeScene';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { fadedAtTop } from '../map/streets/fade';
import { sheetMap } from '../map/streets/sheetMap';
import type { StreetScene } from '../map/streets/types';
import { CommunityMark, type CommunityMarkSize } from '../ui';

/** `tab` is the top of the Communities tab, `screen` stands behind a whole screen, `card` tops a card. */
export type EventStreetSize = 'tab' | 'screen' | 'card';

type Drawn = {
  /** How wide the board draws it, and how tall it is there. */
  width: number;
  height: number;
  /** How far down the words begin at the earliest. */
  words: number;
  /** How much larger than on the map, and how far down the café stands, or would stand. */
  zoom: number;
  ground: number;
  /** How strong the street is, there and at its very top, and over how many of its units it comes up. */
  street: number;
  top: number;
  over: number;
  /** Left out: the café stands in its light. */
  light?: false;
  /** From where the café stands to the top of the mark, and to the foot of its pole. */
  mark: { size: CommunityMarkSize; top: number; pole?: number };
};

const STREETS: Record<EventStreetSize, { withCafe: Drawn; alone: Drawn }> = {
  tab: {
    withCafe: {
      width: 390,
      height: 392,
      words: 264,
      zoom: 1.5,
      ground: 196,
      street: 0.6,
      top: 0.42,
      over: 62,
      mark: { size: 'street', top: -174, pole: -102 },
    },
    alone: {
      width: 390,
      height: 424,
      words: 236,
      zoom: 1.5,
      ground: 220,
      street: 0.55,
      top: 0.42,
      over: 62,
      mark: { size: 'scene', top: -102 },
    },
  },
  screen: {
    withCafe: {
      width: 390,
      height: 844,
      words: 522,
      zoom: 1.9,
      ground: 372,
      street: 0.6,
      top: 0.2,
      over: 96,
      mark: { size: 'scene', top: -218, pole: -134 },
    },
    alone: {
      width: 390,
      height: 844,
      words: 522,
      zoom: 1.9,
      ground: 372,
      street: 0.55,
      top: 0.2,
      over: 96,
      mark: { size: 'scene', top: -102 },
    },
  },
  card: {
    withCafe: {
      width: 350,
      height: 170,
      words: 170,
      zoom: 1.05,
      ground: 130,
      // As on the map, and no light under the café (12.6): the facts under it are what is read.
      street: 1,
      top: 1,
      over: 64,
      light: false,
      mark: { size: 'near', top: -118, pole: -70 },
    },
    alone: {
      width: 350,
      height: 170,
      words: 170,
      zoom: 1.2,
      ground: 90,
      street: 0.6,
      top: 0.4,
      over: 64,
      mark: { size: 'card', top: -32 },
    },
  },
};

/** The street of board 3.11, where the café in focus stands. */
const GROUND = { x: 147, y: 242 };
const ICON = 96;
const POLE = 2;
/** What stays free over the mark where the café had to move up: the phone's own bar is there. */
const OVER = 40;

const drawnAs = (size: EventStreetSize, cafe: boolean) =>
  STREETS[size][cafe ? 'withCafe' : 'alone'];

/** On a screen this wide: how tall it is, and how far down the words begin, for a scene and its outline. */
export function eventStreetAt(width: number, size: EventStreetSize, cafe: boolean) {
  const board = drawnAs(size, cafe);
  const scale = width / board.width;
  return { height: Math.round(board.height * scale), words: Math.round(board.words * scale) };
}

/** Each piece of street is made once: it is the same on every phone. */
const streets = new Map<Drawn, StreetScene>();
const topOf = ({ size, ground, zoom }: Drawn & { size: EventStreetSize }) =>
  // Behind a whole screen it may stand lower than on the board, so there it begins at the map's own top.
  size === 'screen' ? 12 : GROUND.y - ground / zoom;
function streetOf(size: EventStreetSize, board: Drawn): StreetScene {
  const made = streets.get(board);
  if (made) return made;
  const across = board.width / board.zoom;
  const top = topOf({ ...board, size });
  const street = fadedAtTop(
    {
      view: [GROUND.x - across / 2, top, across, sheetMap.view[3] - top],
      shapes: sheetMap.shapes,
    },
    { from: board.top, over: board.over, below: 60 },
  );
  streets.set(board, street);
  return street;
}

export type EventStreetProps = {
  /** Null for somebody who may not know the café, and where it is not known (a saved copy). */
  cafe: SceneCafe | null;
  tone?: CafeTone;
  closed?: boolean;
  /** Null while it loads: the street and nothing on it. */
  community: { id: string; name: string } | null;
  size?: EventStreetSize;
  /** Whoever is at the door (11.2), from where the café stands and drawn at this scale. */
  atDoor?: (scale: number) => ReactNode;
  /** Sent, and not answered yet (13.17): the mark is faint and the light is low. */
  dim?: boolean;
  /** Defaults to the screen's width. */
  width?: number;
  /** How far down the café stands, where the screen has to move it. The board's, when left out. */
  ground?: number;
  testID?: string;
};

/** It fills what it is put in, from the top. Give that `eventStreetAt(...).height`, or the whole screen. */
export function EventStreet({
  cafe,
  tone = 'white',
  closed = false,
  community,
  size = 'tab',
  atDoor,
  dim = false,
  width: given,
  ground: moved,
  testID = 'event-street',
}: EventStreetProps) {
  const window = useWindowDimensions();
  const width = given ?? window.width;
  const board = drawnAs(size, cafe !== null);
  const whole = width / board.width;
  const zoom = board.zoom * whole;
  const ground = moved ?? Math.round(board.ground * whole);
  // Moved up, with less room over it than on the board, the café is drawn smaller.
  const scale =
    moved === undefined ? whole : Math.min(whole, Math.max(0.5, (ground - OVER) / -board.mark.top));
  const icon = ICON * board.zoom * scale;
  const mark = communityMarkSize[board.mark.size];
  const markTop = ground + board.mark.top * scale;
  const top = topOf({ ...board, size });
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.scene}
      testID={testID}
    >
      <View
        style={[
          styles.at,
          { left: 0, top: ground - (GROUND.y - top) * zoom, opacity: board.street },
        ]}
      >
        <StreetCanvasLoader
          scene={streetOf(size, board)}
          width={width}
          height={(sheetMap.view[3] - top) * zoom}
        />
      </View>
      <Appears key={cafe?.id ?? 'street'}>
        {cafe ? (
          <CafeOnGround
            cafe={cafe}
            tone={tone}
            closed={closed}
            light={!closed && board.light !== false}
            low={dim}
            icon={{
              width: icon,
              left: (width - icon) / 2,
              top: ground - (88 / 118) * cafeIconHeight(icon),
            }}
          />
        ) : null}
        {community ? (
          <View style={[styles.fill, dim && styles.dim]} testID={`${testID}-mark`}>
            {board.mark.pole === undefined ? null : (
              <View
                style={[
                  styles.pole,
                  {
                    left: (width - POLE) / 2,
                    top: markTop + mark,
                    height: Math.max(0, ground + board.mark.pole * scale - markTop - mark),
                  },
                ]}
              />
            )}
            <View style={[styles.at, { left: (width - mark) / 2, top: markTop }]}>
              <CommunityMark id={community.id} name={community.name} size={board.mark.size} />
            </View>
          </View>
        ) : null}
        {atDoor ? (
          <View style={[styles.at, { left: width / 2, top: ground }]}>{atDoor(scale)}</View>
        ) : null}
      </Appears>
    </View>
  );
}

/**
 * The picture for a screen that is one scene (13.16, 13.17): give it to `SceneFrame` (components/hangouts)
 * as `scene`, and the frame moves it up where the words and the buttons need more room.
 */
export const eventScene = (event: Omit<EventStreetProps, 'size' | 'width' | 'ground'>) => ({
  draw: (ground: number) => <EventStreet {...event} size="screen" ground={ground} />,
  under: STREETS.screen.withCafe.words - STREETS.screen.withCafe.ground,
});

const styles = StyleSheet.create({
  scene: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  fill: {
    ...StyleSheet.absoluteFill,
  },
  at: {
    position: 'absolute',
  },
  pole: {
    position: 'absolute',
    width: POLE,
    backgroundColor: colors.text,
  },
  dim: {
    opacity: opacity.later,
  },
});
