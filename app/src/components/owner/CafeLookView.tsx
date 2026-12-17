// Icon and colour (14.8) and saved (14.9): the café on its street, changing as the owner picks,
// eight buildings and six paints, and what stays the same. Nothing changes for others until Save;
// then the new look shows everywhere, the map included, and the next change is 30 days away.
import { Check } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { LookView } from '../../data';
import { BUILDING_NAME, BUILDINGS, cafeIconHeight, type CafeLook } from '../../lib/cafeIcon';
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
import { sheetMap } from '../map/streets/sheetMap';
import { Button, CafeIcon, Heading, Icon, InnerBox, PressableScale, Text } from '../ui';
import { OwnerBar, OwnerPage } from './parts';

/** Board 14.8 draws the picture 350 by 210, the café standing a little below the middle. */
const LOOK_PREVIEW = { width: 350, height: 210, ground: 150 };
/** The street scene of board 3.11, where the café in focus stands. */
const SCENE = { width: 390, height: 576, ground: { x: 147, y: 242 } };

function Preview({ cafe, look }: { cafe: LookView['cafe']; look: CafeLook }) {
  const { width: screen } = useWindowDimensions();
  const width = screen - 2 * screenGutter(screen);
  const scale = width / LOOK_PREVIEW.width;
  const height = LOOK_PREVIEW.height * scale;
  const groundX = width / 2;
  const groundY = LOOK_PREVIEW.ground * scale;
  const iconWidth = 112 * scale;
  const iconHeight = cafeIconHeight(iconWidth);
  const sceneWidth = SCENE.width * scale * 1.15;
  const sceneScale = sceneWidth / SCENE.width;
  return (
    <View
      style={[styles.preview, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${cafe.name} as a ${BUILDING_NAME[look.building].toLowerCase()} in ${PAINT_NAME[look.paint].toLowerCase()}`}
      testID="look-preview"
    >
      <View
        style={{
          position: 'absolute',
          left: groundX - SCENE.ground.x * sceneScale,
          top: groundY - SCENE.ground.y * sceneScale,
        }}
      >
        <StreetCanvasLoader
          scene={sheetMap}
          width={sceneWidth}
          height={(SCENE.height * sceneWidth) / SCENE.width}
        />
      </View>
      <CafeIcon
        cafe={{ ...cafe, look }}
        tone={hutTone(cafe)}
        width={iconWidth}
        style={{
          position: 'absolute',
          left: groundX - (56 / 112) * iconWidth,
          top: groundY - (88 / 118) * iconHeight,
        }}
      />
      <View style={[styles.label, { top: groundY - iconHeight * 0.95 }]}>
        <Text variant="label" weight="semibold" numberOfLines={1}>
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
  const { width: screen } = useWindowDimensions();
  const inner = screen - 2 * screenGutter(screen);
  const tile = Math.floor((inner - 3 * space[3]) / 4);
  const swatch = Math.floor((inner - 5 * space[3]) / 6);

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
                style={[styles.swatchTap, { width: swatch, height: Math.max(48, swatch) }]}
                testID={`paint-${paint}`}
              >
                <View
                  style={[
                    styles.swatch,
                    { width: swatch, height: swatch, backgroundColor: paints[paint] },
                    on ? styles.swatchOn : null,
                  ]}
                />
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

const styles = StyleSheet.create({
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
    borderColor: colors.text,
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
    gap: space[3],
  },
  swatchTap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    borderRadius: 12,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  swatchOn: {
    borderWidth: 2,
    borderColor: colors.text,
  },
  notes: {
    gap: space[4],
  },
});
