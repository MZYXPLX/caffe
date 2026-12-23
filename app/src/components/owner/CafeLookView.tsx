// Icon and colour (14.8) and saved (14.9): the café on its street, changing as the owner picks,
// eight buildings and six paints, and what stays the same. Nothing changes for others until Save;
// then the new look shows everywhere, the map included, and the next change is 30 days away.
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { LookView } from '../../data';
import { BUILDING_NAME, BUILDINGS, type CafeLook } from '../../lib/cafeIcon';
import { dayMonth } from '../../lib/dates';
import { hutTone } from '../../lib/map/cafes';
import {
  borderWidth,
  colors,
  PAINT_NAME,
  paints,
  PAINTS,
  radii,
  screenGutter,
  space,
} from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { lookStreet } from '../map/streets/lookStreet';
import { Button, CafeIcon, Heading, Icon, InnerBox, PressableScale, Text } from '../ui';
import { OwnerBar, OwnerPage } from './parts';

/**
 * Board 14.8 draws its own street 350 by 220, the café 144 wide with its top 47 down, in the
 * middle, and the name label ending 42 down. A taller label (large text) grows upwards while it
 * fits, then pushes the café down, so it never touches the cup sign.
 */
const LOOK_PREVIEW = { width: 350, height: 220 };
const HUT = { top: 46.9, width: 144 };
const LABEL_BOTTOM = 42;

/** The street and where the café stands on it, for the page and its outline: under the name. */
export function lookAt(width: number) {
  const scale = width / LOOK_PREVIEW.width;
  const iconWidth = HUT.width * scale;
  return {
    scale,
    height: Math.round(LOOK_PREVIEW.height * scale),
    icon: { width: iconWidth, left: width / 2 - iconWidth / 2, top: HUT.top * scale },
  };
}

/** Four buildings to a row, six paints. */
export function useLookTiles() {
  const { width } = useWindowDimensions();
  const inner = width - 2 * screenGutter(width);
  return {
    tile: Math.floor((inner - 3 * space[3]) / 4),
    swatch: Math.floor((inner - 5 * space[2]) / 6),
  };
}

function Preview({ cafe, look }: { cafe: LookView['cafe']; look: CafeLook }) {
  const { width: screen } = useWindowDimensions();
  const width = screen - 2 * screenGutter(screen);
  const { scale, height, icon } = lookAt(width);
  const [labelHeight, setLabelHeight] = useState(0);
  const labelTop = Math.max(space[2], LABEL_BOTTOM * scale - labelHeight);
  const iconTop = Math.max(icon.top, labelTop + labelHeight + space[1]);
  return (
    <View
      style={[styles.preview, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${cafe.name} as a ${BUILDING_NAME[look.building].toLowerCase()} in ${PAINT_NAME[look.paint].toLowerCase()}`}
      testID="look-preview"
    >
      <StreetCanvasLoader scene={lookStreet} width={width} height={height} />
      <CafeIcon
        cafe={{ ...cafe, look }}
        tone={hutTone(cafe)}
        width={icon.width}
        style={{ position: 'absolute', left: icon.left, top: iconTop }}
      />
      <View
        style={[styles.label, { top: labelTop }]}
        onLayout={(e) => setLabelHeight(e.nativeEvent.layout.height)}
      >
        <Text variant="label" color="white" numberOfLines={1}>
          {cafe.name}
        </Text>
      </View>
    </View>
  );
}

export type CafeLookViewProps = {
  view: LookView;
  /** What is picked now: the saved look until the owner picks another. */
  look: CafeLook;
  /** Just saved (14.9): the line that it is live. */
  saved: boolean;
  busy: boolean;
  error: string | null;
  onPick: (look: CafeLook) => void;
  onSave: () => void;
  onBack: () => void;
};

export function CafeLookView({
  view,
  look,
  saved,
  busy,
  error,
  onPick,
  onSave,
  onBack,
}: CafeLookViewProps) {
  const { cafe } = view;
  const next = view.nextChangeAt ? new Date(view.nextChangeAt) : null;
  const locked = next !== null;
  const same = look.building === view.look.building && look.paint === view.look.paint;
  const { tile, swatch } = useLookTiles();

  const action = saved ? (
    <Button label="Back to Manage café" variant="secondary" onPress={onBack} testID="look-back" />
  ) : (
    <>
      {error ? (
        <Text variant="small" color="danger">
          {error}
        </Text>
      ) : null}
      <Button
        label="Save the new look"
        disabled={busy || locked || same}
        onPress={onSave}
        testID="look-save"
      />
    </>
  );

  return (
    <OwnerPage
      top={<OwnerBar label="Manage café" onBack={onBack} />}
      action={action}
      testID={saved ? 'look-saved' : 'cafe-look'}
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Icon and colour</Heading>
        <Text variant="small" color="textMuted">
          {`How ${cafe.name} looks on the map`}
        </Text>
      </View>

      {saved && next ? (
        <InnerBox style={styles.saved} accessibilityRole="alert" testID="look-saved-line">
          <Icon icon={Check} />
          <Text variant="small" style={styles.flex}>
            <Text variant="small" weight="semibold">
              Saved.
            </Text>
            {` Everyone sees the new look on the map now. You can change it again on ${dayMonth(next)}.`}
          </Text>
        </InnerBox>
      ) : null}

      <Preview cafe={cafe} look={look} />

      <View style={styles.group}>
        <View style={styles.groupHead}>
          <Heading level="section">Building</Heading>
          <Text variant="small" color="textMuted">
            {BUILDING_NAME[look.building]}
          </Text>
        </View>
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Building">
          {BUILDINGS.map((building) => {
            const on = building === look.building;
            return (
              <PressableScale
                key={building}
                accessibilityRole="radio"
                accessibilityLabel={BUILDING_NAME[building]}
                accessibilityState={{ checked: on, disabled: locked || saved }}
                disabled={locked || saved}
                onPress={() => onPick({ ...look, building })}
                style={[styles.tile, { width: tile, height: tile }, on ? styles.tileOn : null]}
                testID={`building-${building}`}
              >
                <CafeIcon
                  cafe={{ ...cafe, look: { ...look, building } }}
                  tone={hutTone(cafe)}
                  width={tile * 0.86}
                />
              </PressableScale>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <View style={styles.groupHead}>
          <Heading level="section">Colour</Heading>
          <Text variant="small" color="textMuted">
            {PAINT_NAME[look.paint]}
          </Text>
        </View>
        <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Colour">
          {PAINTS.map((paint) => {
            const on = paint === look.paint;
            return (
              <PressableScale
                key={paint}
                accessibilityRole="radio"
                accessibilityLabel={PAINT_NAME[paint]}
                accessibilityState={{ checked: on, disabled: locked || saved }}
                disabled={locked || saved}
                onPress={() => onPick({ ...look, paint })}
                style={[styles.swatchTap, { width: swatch }, on ? styles.swatchOn : null]}
                testID={`paint-${paint}`}
              >
                <View style={[styles.swatch, { backgroundColor: paints[paint] }]} />
              </PressableScale>
            );
          })}
        </View>
      </View>

      <View style={styles.notes}>
        <Text variant="small" color="textMuted">
          The cup sign, name label and ring keep their own colours. They show each customer where
          they hold a card.
        </Text>
        {saved ? null : (
          <Text variant="small" color="textMuted" testID="look-rule">
            {next
              ? `You changed the look recently. You can change it again on ${dayMonth(next)}.`
              : 'You can change the look once every 30 days.'}
          </Text>
        )}
      </View>
    </OwnerPage>
  );
}

export const styles = StyleSheet.create({
  head: {
    gap: space[1],
  },
  flex: {
    flex: 1,
  },
  saved: {
    padding: space[4],
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  preview: {
    overflow: 'hidden',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  label: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.white,
    backgroundColor: colors.bg,
  },
  group: {
    gap: space[4],
  },
  groupHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  tileOn: {
    borderWidth: 2,
    borderColor: colors.text,
  },
  swatches: {
    flexDirection: 'row',
    gap: space[2],
  },
  // As drawn: a thin outer line with a small gap inside, white when chosen.
  swatchTap: {
    height: 52,
    padding: space[1],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  swatch: {
    flex: 1,
    borderRadius: radii.chip,
  },
  swatchOn: {
    borderWidth: 2,
    borderColor: colors.text,
  },
  notes: {
    gap: space[4],
  },
});
